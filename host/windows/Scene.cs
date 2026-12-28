using System.Diagnostics;
using System.Runtime.InteropServices;
using static Stage.Wire;

namespace Stage;

internal sealed record Pixels(int Width, int Height, byte[] Data);
internal sealed record Mesh(float[] Vertices, uint[] Indices);
internal delegate int LabelMesh(Scene scene, Frame frame, ReadOnlySpan<float> args);

// Native wgpu renders the same WGSL pass list used by the Mac and GTK.
// Win2D supplies decoded images and glyph geometry, then composites BGRA.
internal sealed unsafe class Scene : IDisposable
{
    [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
    [return: MarshalAs(UnmanagedType.I1)]
    private delegate bool Decoder(nint scene, int key, byte* data, nuint length, uint flags);

    [DllImport("renderer")] private static extern nint stage_gpu_create([MarshalAs(UnmanagedType.LPUTF8Str)] string shader);
    [DllImport("renderer")] private static extern void stage_gpu_free(nint gpu);
    [DllImport("renderer")] [return: MarshalAs(UnmanagedType.I1)]
    private static extern bool stage_gpu_load(nint gpu, byte* pack, nuint length);
    [DllImport("renderer")] private static extern void stage_gpu_budget(nint gpu, float load, int pixels, float cost, out float quality, out float scale);
    [DllImport("renderer")] private static extern float stage_gpu_fixed_scale(int w, int h, float quality);
    [DllImport("renderer")] private static extern nint stage_scene_create(nint gpu, byte* models, nuint length, Decoder decode);
    [DllImport("renderer")] private static extern void stage_scene_free(nint scene);
    [DllImport("renderer")] [return: MarshalAs(UnmanagedType.I1)]
    private static extern bool stage_scene_mesh(nint scene, int key, float* v, nuint nv, uint* ix, nuint ni);
    [DllImport("renderer")] private static extern nint stage_scene_image(nint scene, int key, int w, int h, byte* data, uint flags);
    [DllImport("renderer")] private static extern nint stage_scene_draw(nint scene, int slot, int w, int h, float quality, float density,
        float* words, nuint count, byte* text, nuint bytes, float* glyphs, nuint labels);
    [DllImport("renderer")] [return: MarshalAs(UnmanagedType.I1)]
    private static extern bool stage_gpu_readback(nint gpu, nint texture, int w, int h, byte* pixels, nuint bytes);

    private nint gpu, scene;
    private float quality = 1, density = 1;
    private int pixels;
    private float cost;
    private readonly Dictionary<int, Pixels> buffers = [];
    private readonly List<float> labels = [];

    public Scene(Presentation presentation, string shaderFile, Func<byte[], Pixels> decode)
    {
        var source = File.ReadAllText(shaderFile);
        foreach (var shader in presentation.Shaders) source += "\n" + File.ReadAllText(presentation.FilePath(shader));
        gpu = stage_gpu_create(source);
        if (gpu == 0) throw new InvalidOperationException("Could not initialize the native 3D renderer. Check your graphics driver.");
        try
        {
            if (presentation.Has("gpu/assets.stagepack"))
            {
                var pack = presentation.Read("gpu/assets.stagepack");
                fixed (byte* p = pack)
                    if (!stage_gpu_load(gpu, p, (nuint)pack.Length)) throw new InvalidDataException("Invalid GPU asset pack.");
            }
            Exception? failure = null;
            bool Decode(nint s, int key, byte* data, nuint length, uint flags)
            {
                // Never let a decoder exception cross the native callback.
                try { return Image(s, key, decode(new ReadOnlySpan<byte>(data, checked((int)length)).ToArray()), flags); }
                catch (Exception ex) { failure = ex; return false; }
            }
            byte[] models = presentation.Has("models.sgm") ? presentation.Read("models.sgm") : [];
            fixed (byte* p = models) scene = stage_scene_create(gpu, p, (nuint)models.Length, Decode);
            if (scene == 0) throw new InvalidDataException("Could not open the baked scene models.", failure);
        }
        catch { Dispose(); throw; }
    }

    public void Dispose()
    {
        if (scene != 0) stage_scene_free(scene);
        if (gpu != 0) stage_gpu_free(gpu);
        scene = gpu = 0;
    }

    private static bool Image(nint scene, int key, Pixels pixels, uint flags)
    {
        if (pixels.Data.Length != checked(pixels.Width * pixels.Height * 4)) return false;
        fixed (byte* data = pixels.Data)
            return stage_scene_image(scene, key, pixels.Width, pixels.Height, data, flags) != 0;
    }

    public void Geometry(int key, ReadOnlySpan<float> vertices, ReadOnlySpan<uint> indices)
    {
        fixed (float* v = vertices)
        fixed (uint* ix = indices)
            if (!stage_scene_mesh(scene, key, v, (nuint)(vertices.Length / 6), ix, (nuint)indices.Length))
                throw new InvalidDataException($"Could not upload mesh {key}.");
    }

    public void Upload(Frame frame, ReadOnlySpan<float> a)
    {
        int key = (int)a[0], nv = (int)a[1], ni = (int)a[2];
        if (nv <= 0 || ni <= 0 || checked(3 + nv * 6 + ni) != a.Length) throw new InvalidDataException("Invalid mesh.");
        if (frame.Fields.AsSpan(Input.mesh, frame.Fields[Input.n_mesh]).Contains(key)) return;
        uint[] indices = new uint[ni];
        for (int i = 0; i < ni; i++) indices[i] = (uint)Math.Clamp((int)a[3 + nv * 6 + i], 0, nv - 1);
        Geometry(key, a.Slice(3, nv * 6), indices);
        frame.Mesh(key);
    }

    public Pixels Render(Frame frame, int slot, ReadOnlySpan<float> a, float scale, bool preview,
                         Func<int, Pixels> panel, LabelMesh letter, int samples = 1)
    {
        int w = Math.Clamp((int)MathF.Round(a[2] * scale), 1, 8192);
        int h = Math.Clamp((int)MathF.Round(a[3] * scale), 1, 8192);
        float hint = frame.Words[0] == OP.RENDER_COST ? frame.Words[2] : 1;
        int size = (int)(frame.Floats[Input.w] * 1080 * scale * scale);
        bool auto = !preview && samples == 1 && a[52] < 0;
        if (auto && (size != pixels || hint != cost))
            stage_gpu_budget(gpu, -1, pixels = size, cost = hint, out quality, out density);
        float level = a[52] >= 0 ? a[52] : preview ? 0 : samples > 1 ? 2 : quality;
        float requested = auto ? density : samples > 1 ? 1 : stage_gpu_fixed_scale(w, h, level);
        float resize = Math.Min(1, requested / 0.76f);
        w = Math.Max(1, (int)MathF.Round(w * resize));
        h = Math.Max(1, (int)MathF.Round(h * resize));
        var start = Stopwatch.GetTimestamp();
        labels.Clear();
        for (int i = SCENE_WORDS; i < a.Length;)
        {
            int op = (int)a[i], n = (int)a[i + 1];
            var b = a.Slice(i + 2, n);
            if (op == OP.MESHDATA) Upload(frame, b);
            if (op == OP.PANEL && !Image(scene, (int)b[12], panel((int)b[12]), 10))
                throw new InvalidDataException("Missing slide panel.");
            if (op == OP.TEXT3) labels.Add(letter(this, frame, b));
            i += n + 2;
        }
        if (!buffers.TryGetValue(slot, out var result) || result.Width != w || result.Height != h)
            buffers[slot] = result = new Pixels(w, h, new byte[w * h * 4]);
        fixed (float* data = a)
        fixed (byte* text = frame.Text)
        fixed (float* glyphs = CollectionsMarshal.AsSpan(labels))
        fixed (byte* output = result.Data)
        {
            nint texture = 0;
            for (int i = 0; i < samples; i++)
            {
                texture = stage_scene_draw(scene, slot, w, h, level, requested / resize, data, (nuint)a.Length,
                    text, (nuint)frame.Bytes, glyphs, (nuint)labels.Count);
                if (texture == 0) throw new InvalidOperationException("The Stage engine could not render this scene.");
            }
            if (!stage_gpu_readback(gpu, texture, w, h, output, (nuint)result.Data.Length))
                throw new InvalidOperationException("The Stage GPU did not return a picture.");
        }
        if (auto && slot == 0)
            stage_gpu_budget(gpu, Math.Min(4, (float)Stopwatch.GetElapsedTime(start).TotalSeconds * 60), pixels, cost, out quality, out density);
        return result;
    }
}
