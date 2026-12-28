using Microsoft.Graphics.Canvas;
using Microsoft.Graphics.Canvas.Brushes;
using Microsoft.Graphics.Canvas.Effects;
using Microsoft.Graphics.Canvas.Geometry;
using Microsoft.UI;
using System.Numerics;
using Windows.Foundation;
using Windows.Graphics.DirectX;
using Windows.Storage.Streams;
using Windows.UI;
using static Stage.Wire;

namespace Stage;

// All coordinates are in the deck's 1080-high space. Native controls live
// above the canvas. Draw glass contents only after the backdrop is complete.
internal sealed class Painter(Presentation package, CanvasDevice device) : IDisposable
{
    public readonly Typography Type = new(device);
    private readonly Effects effects = new();
    private readonly CanvasStrokeStyle round = new() { StartCap = CanvasCapStyle.Round, EndCap = CanvasCapStyle.Round };
    private readonly Dictionary<int, CanvasRenderTarget> layers = [];
    private readonly Dictionary<string, CanvasBitmap> images = [];
    private readonly Dictionary<int, CanvasBitmap> cameras = [];
    private Scene? scene;
    private int camera;
    private bool preview;
    private float scale;
    private Scene World => scene ??= new Scene(package, Path.Combine(AppContext.BaseDirectory, "runtime", "stage.wgsl"), Decode);

    public void Dispose()
    {
        round.Dispose();
        effects.Dispose();
        scene?.Dispose();
        foreach (var layer in layers.Values) layer.Dispose();
        foreach (var image in images.Values) image.Dispose();
        foreach (var bitmap in cameras.Values) bitmap.Dispose();
    }

    public static Color Ink(ReadOnlySpan<float> a, int at)
    {
        static byte Channel(float c) => (byte)Math.Clamp(MathF.Round(c * 255), 0, 255);
        return Color.FromArgb(Channel(a[at + 3]), Channel(a[at]), Channel(a[at + 1]), Channel(a[at + 2]));
    }

    // Win2D images are premultiplied BGRA. Model textures and panels are
    // straight RGBA. Never apply a color transform to a normal or roughness map.
    private static Pixels Rgba(CanvasBitmap bitmap)
    {
        var data = bitmap.GetPixelBytes();
        static byte Straight(int c, int alpha) => alpha == 0 ? (byte)0 : (byte)Math.Min(255, (c * 255 + alpha / 2) / alpha);
        for (int i = 0; i < data.Length; i += 4)
        {
            int alpha = data[i + 3];
            (data[i], data[i + 1], data[i + 2]) = (Straight(data[i + 2], alpha), Straight(data[i + 1], alpha), Straight(data[i], alpha));
        }
        return new Pixels((int)bitmap.SizeInPixels.Width, (int)bitmap.SizeInPixels.Height, data);
    }

    private Pixels Decode(byte[] data) => Task.Run(async () =>
    {
        using var stream = new InMemoryRandomAccessStream();
        using (var writer = new DataWriter(stream))
        {
            writer.WriteBytes(data);
            await writer.StoreAsync();
            writer.DetachStream();
        }
        stream.Seek(0);
        using var bitmap = await CanvasBitmap.LoadAsync(device, stream);
        return Rgba(bitmap);
    }).GetAwaiter().GetResult();

    private CanvasBitmap Asset(string key)
    {
        if (!images.TryGetValue(key, out var image))
        {
            string path = package.FilePath(key);
            image = Task.Run(async () => await CanvasBitmap.LoadAsync(device, path, 96)).GetAwaiter().GetResult();
            images.Add(key, image);
        }
        return image;
    }

    private CanvasBitmap Picture(Frame frame, ReadOnlySpan<float> args)
    {
        int slot = camera++ * 8 + (preview ? 1 : 0);
        var result = World.Render(frame, slot, args, scale, preview, id => Rgba(layers[id]), Type.Letter);
        if (cameras.TryGetValue(slot, out var bitmap))
        {
            if (bitmap.SizeInPixels.Width == result.Width && bitmap.SizeInPixels.Height == result.Height)
            {
                bitmap.SetPixelBytes(result.Data);
                return bitmap;
            }
            bitmap.Dispose();
        }
        return cameras[slot] = CanvasBitmap.CreateFromBytes(device, result.Data, result.Width, result.Height,
                                                            DirectXPixelFormat.B8G8R8A8UIntNormalized);
    }

    private void Box(CanvasDrawingSession ds, ReadOnlySpan<float> a, ReadOnlySpan<float> plan)
    {
        float w = a[6], h = a[7], radius = plan[0];
        if (w <= 0 || h <= 0) return;
        var rect = new Rect(-w / 2, -h / 2, w, h);
        var from = Ink(a, 9);
        var extent = new Vector2(plan[1], plan[2]);
        using var gradient = extent == Vector2.Zero ? null :
            new CanvasLinearGradientBrush(device, from, Ink(a, 13)) { StartPoint = -extent, EndPoint = extent };
        void Fill(CanvasDrawingSession target)
        {
            if (gradient == null) target.FillRoundedRectangle(rect, radius, radius, from);
            else target.FillRoundedRectangle(rect, radius, radius, gradient);
        }
        if (a[23] > 0)
        {
            using var image = new CanvasCommandList(device);
            using (var draw = image.CreateDrawingSession()) Fill(draw);
            using var blur = new GaussianBlurEffect { Source = image, BlurAmount = Math.Min(250, a[23] * .5f) };
            ds.DrawImage(blur);
        }
        else Fill(ds);
        if (plan[3] > 0)
        {
            var path = new Rect(-plan[4]/2, -plan[5]/2, plan[4], plan[5]);
            ds.DrawRoundedRectangle(path, plan[6], plan[6], Ink(a, 19), plan[3]);
        }
    }

    private void Arc(CanvasDrawingSession ds, ReadOnlySpan<float> a, ReadOnlySpan<float> plan)
    {
        float r = plan[0], start = plan[1], sweep = plan[2];
        if (sweep >= MathF.Tau - 0.0001f) { ds.DrawCircle(0, 0, r, Ink(a, 10), a[7]); return; }
        using var path = new CanvasPathBuilder(device);
        path.BeginFigure(plan[3], plan[4]);
        path.AddArc(Vector2.Zero, r, r, start, sweep);
        path.EndFigure(CanvasFigureLoop.Open);
        using var arc = CanvasGeometry.CreatePath(path);
        ds.DrawGeometry(arc, Ink(a, 10), a[7], round);
    }

    private static void Blit(CanvasDrawingSession ds, CanvasBitmap image, Rect area, float radius, float opacity)
    {
        using var shape = radius > 0 ? CanvasGeometry.CreateRoundedRectangle(ds, area, radius, radius) : null;
        using var clip = shape != null ? ds.CreateLayer(1, shape) : null;
        ds.DrawImage(image, area, image.Bounds, opacity);
    }

    private void DrawItem(CanvasDrawingSession ds, int code, Frame frame, ReadOnlySpan<float> a, ReadOnlySpan<float> plan)
    {
        if (code == OP.LINE) { ds.DrawLine(a[0], a[1], a[2], a[3], Ink(a, 5), a[4], round); return; }
        if (code == OP.TRI)
        {
            using var triangle = CanvasGeometry.CreatePolygon(device, [new(a[0], a[1]), new(a[2], a[3]), new(a[4], a[5])]);
            ds.FillGeometry(triangle, Ink(a, 6));
            return;
        }
        if (code < OP.RECT || code > OP.VIEW || Math.Abs(a[0] * a[3] - a[1] * a[2]) < 1e-12) return;
        var transform = ds.Transform;
        ds.Transform = new Matrix3x2(a[0], a[1], a[2], a[3], a[4], a[5]) * transform;
        try
        {
            float w = a[6], h = a[7];
            switch (code)
            {
                case OP.RECT: Box(ds, a, plan); break;
                case OP.ARC: Arc(ds, a, plan); break;
                case OP.TEXT: Type.Text(ds, frame, a, Ink(a, 12)); break;
                case OP.SYMBOL: Type.Icon(ds, frame.Read(a, 12), w, Ink(a, 8)); break;
                case OP.IMAGE:
                case OP.LAYER:
                    var image = code == OP.LAYER ? layers[(int)a[10]] : Asset(frame.Read(a, 11));
                    if (code == OP.IMAGE && a[10] != 0)
                    {
                        float factor = Math.Min(w / image.SizeInPixels.Width, h / image.SizeInPixels.Height);
                        w = image.SizeInPixels.Width * factor;
                        h = image.SizeInPixels.Height * factor;
                    }
                    Blit(ds, image, new Rect(-w / 2, -h / 2, w, h), plan[0], plan[1]);
                    break;
                case OP.MASK:
                    var alpha = Asset(frame.Read(a, 12));
                    using (var color = new ColorSourceEffect { Color = Ink(a, 8) })
                    using (var mask = new AlphaMaskEffect { Source = color, AlphaMask = alpha })
                    {
                        ds.Transform = Matrix3x2.CreateScale(w / (float)alpha.Size.Width, h / (float)alpha.Size.Height) *
                            Matrix3x2.CreateTranslation(-w / 2, -h / 2) * ds.Transform;
                        ds.DrawImage(mask, Vector2.Zero, alpha.Bounds);
                    }
                    break;
                case OP.SHADER: effects.Draw(ds, frame.Read(a, 8), a, layers); break;
            }
        }
        finally { ds.Transform = transform; }
    }

    private void Layer(Frame frame, ReadOnlySpan<float> a, ref int at)
    {
        int id = (int)a[0];
        float dpi = Math.Clamp(96 * scale, 24, 384);
        if (!layers.TryGetValue(id, out var target) || Math.Abs(target.Size.Width - a[1]) > 96 / dpi ||
            Math.Abs(target.Size.Height - a[2]) > 96 / dpi || target.Dpi != dpi)
        {
            target?.Dispose();
            layers[id] = target = new CanvasRenderTarget(device, a[1], a[2], dpi);
        }
        using var ds = target.CreateDrawingSession();
        ds.Clear(Colors.Transparent);
        Commands(ds, frame, ref at, null);
    }

    private void Commands(CanvasDrawingSession ds, Frame frame, ref int at, List<int>? glass)
    {
        while (at < frame.Count)
        {
            int code = (int)frame.Words[at], length = (int)frame.Words[at + 1];
            int start = at + 2;
            var a = frame.Words.AsSpan(start, length);
            var plan = frame.Canvas.AsSpan(at);
            at = start + length;
            switch (code)
            {
                case OP.UNCLIP: case OP.LAYER_END: case OP.GLASS_END: return;
                case OP.CLIP:
                    using (ds.CreateLayer(1, new Rect(a[0], a[1], a[2], a[3]))) Commands(ds, frame, ref at, glass);
                    break;
                case OP.LAYER_BEGIN: Layer(frame, a, ref at); break;
                case OP.GLASS:
                    if (glass != null)
                    {
                        glass.Add(start);
                        at = start + (int)plan[0];
                    }
                    else Commands(ds, frame, ref at, null);
                    break;
                case OP.MESHDATA: World.Upload(frame, a); break;
                case OP.SCENE:
                    at = start - 2 + (int)plan[0];
                    if (a[2] > 0 && a[3] > 0 && a[5] > 0)
                    {
                        var image = Picture(frame, frame.Words.AsSpan(start, at - start));
                        Blit(ds, image, new Rect(a[0], a[1], a[2], a[3]), plan[1], plan[2]);
                    }
                    at += 2;
                    break;
                default: DrawItem(ds, code, frame, a, plan); break;
            }
        }
    }

    public void Draw(CanvasDrawingSession ds, Frame frame, float canvasScale, bool thumbnail)
    {
        preview = thumbnail;
        scale = canvasScale * ds.Dpi / 96;
        camera = 0;
        var glass = frame.Panels;
        glass.Clear();
        int at = 0;
        ds.Transform = Matrix3x2.CreateScale(canvasScale);
        if (!thumbnail)
        {
            // The live window composites real WinUI materials between
            // the scene and the panel labels. A thumbnail has one surface.
            Commands(ds, frame, ref at, glass);
            return;
        }
        using var backdrop = new CanvasCommandList(device);
        using (var draw = backdrop.CreateDrawingSession()) Commands(draw, frame, ref at, glass);
        ds.DrawImage(backdrop);
        if (glass.Count == 0) return;
        using var frost = new GaussianBlurEffect { Source = backdrop, BlurAmount = 15, BorderMode = EffectBorderMode.Hard };
        foreach (int start in glass)
        {
            var a = frame.Words.AsSpan(start, (int)frame.Words[start - 1]);
            var bounds = new Rect(a[1], a[2], a[3], a[4]);
            float radius = (float)Widgets.PanelRadius.TopLeft / canvasScale;
            using var shape = CanvasGeometry.CreateRoundedRectangle(device, bounds, radius, radius);
            using (ds.CreateLayer(1, shape))
            {
                ds.DrawImage(frost);
                byte opacity = a[10] > 0 ? (byte)68 : (byte)155;
                ds.FillRectangle(bounds, a[11] > 0 ? Color.FromArgb(opacity, 28, 28, 32) : Color.FromArgb(opacity, 249, 249, 249));
                if (a[9] > 0) ds.FillRectangle(bounds, Ink(a, 6));
            }
            ds.DrawGeometry(shape, Color.FromArgb(62, 255, 255, 255), 1);
        }
        Captions(ds, frame, canvasScale);
    }

    public void Captions(CanvasDrawingSession ds, Frame frame, float canvasScale)
    {
        ds.Transform = Matrix3x2.CreateScale(canvasScale);
        scale = canvasScale * ds.Dpi / 96;
        preview = frame.Fields[Input.mode] != 0;
        foreach (int start in frame.Panels)
        {
            int body = start + (int)frame.Words[start - 1];
            Commands(ds, frame, ref body, null);
        }
    }
}
