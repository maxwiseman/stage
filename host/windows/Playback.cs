using System.Runtime.InteropServices;
using System.Text;
using Wasmtime;
using static Stage.Wire;

namespace Stage;

internal readonly record struct Slide(string Key, string Title, string Notes, string Next, int Index, int Count);
internal delegate (float Width, float Height) TextMeasure(ReadOnlySpan<float> args, ReadOnlySpan<byte> text);

// A view owns only committed state and the most recent drawing. The audience
// and preview can use one module without sharing a clock, input or simulation.
internal sealed class Frame(int size)
{
    public readonly byte[] State = new byte[size];
    public readonly int[] Fields = new int[INPUT / 4];
    public Span<float> Floats => MemoryMarshal.Cast<int, float>(Fields.AsSpan());
    public float[] Words = [], Canvas = [];
    public byte[] Text = [];
    public int Count, Bytes;
    public readonly List<int> Panels = [];
    public Slide Slide;
    public float Time;
    public bool HasScene;

    public static string Read(ReadOnlySpan<byte> text, ReadOnlySpan<float> a, int at)
        => Encoding.UTF8.GetString(text.Slice(checked((int)a[at]), checked((int)a[at + 1])));

    public string Read(ReadOnlySpan<float> a, int at) => Read(Text.AsSpan(0, Bytes), a, at);

    public void Go(string key) => Fields[Input.go] = Id(key);

    public static int Id(string key)
    {
        const ulong mask = 0xffff_ffff_ffff;
        ulong h = 1469598103934665603;
        foreach (byte b in Encoding.UTF8.GetBytes(key)) h = ((h ^ b) & mask) * 16777 & mask;
        return Math.Max(1, (int)(((h >> 20) ^ h) & 0xff_ffff));
    }

    public void Key(int bit, bool down, bool letter = false)
    {
        int held = letter ? Input.letters : Input.keys;
        if (!down) { Fields[held] &= ~bit; return; }
        Fields[letter ? Input.letter_hits : Input.hits] |= bit & ~Fields[held];
        Fields[held] |= bit;
    }

    public bool Control(int id, float value)
    {
        for (int i = 0; i < Count; i += 2 + (int)Words[i + 1])
        {
            if (Words[i] != OP.CONTROL || Words[i + 1] < 18 || Words[i + 2] != id || Words[i + 19] != 0) continue;
            int n = 0;
            while (n < Fields[Input.n_ctl] && Fields[Input.ctl + n * CTL_WORDS + Ctl.id] != id) n++;
            if (n == MAX_CTL) return false;
            if (n == Fields[Input.n_ctl]) Fields[Input.n_ctl]++;
            int j = Input.ctl + n * CTL_WORDS;
            Fields[j + Ctl.id] = id;
            Floats[j + Ctl.value] = value;
            Fields[j + Ctl.@event] = 1;
            return true;
        }
        return false;
    }

    public void Mesh(int key)
    {
        int n = Fields[Input.n_mesh];
        if (n < MAX_MESH && !Fields.AsSpan(Input.mesh, n).Contains(key))
        {
            Fields[Input.mesh + n] = key;
            Fields[Input.n_mesh]++;
        }
    }

    public void ClearEvents()
    {
        Fields[Input.pressed] = Fields[Input.released] = Fields[Input.go] = Fields[Input.hits] =
            Fields[Input.letter_hits] = Fields[Input.n_ctl] = Fields[Input.wheel] = 0;
    }

    public void MeasureText(ReadOnlySpan<float> a, ReadOnlySpan<byte> text, TextMeasure measure)
    {
        int id = (int)a[0], n = Fields[Input.n_measure];
        for (int i = 0; i < n; i++)
            if (Fields[Input.measure + i * MEASURE_WORDS + Wire.Measure.id] == id) return;
        if (n == MAX_MEASURE) n = 0;
        var (width, height) = measure(a, text);
        int at = Input.measure + n * MEASURE_WORDS;
        Fields[at + Wire.Measure.id] = id;
        Floats[at + Wire.Measure.w] = width;
        Floats[at + Wire.Measure.h] = height;
        Fields[Input.n_measure] = n + 1;
    }
}

internal sealed class Playback : IDisposable
{
    // Shared Blood canvas and solver, the same exports as the Mac and Linux players.
    [DllImport("engine", EntryPoint = "stage_canvas")]
    private static extern unsafe uint PlanCanvas(float* words, nuint count, float* canvas, nuint capacity);
    [DllImport("engine", EntryPoint = "stage_worlds_size")]
    private static extern int WorldsSize();
    [DllImport("engine", EntryPoint = "stage_simulate")]
    private static extern unsafe uint Simulate(byte* worlds, float dt, float* words, nuint count, float* poses, nuint capacity);
    [DllImport("engine", EntryPoint = "blood_cdylib_last_trap")]
    private static extern int LastTrap();

    private static readonly Engine Engine = new();
    private readonly Store store = new(Engine);
    private readonly Memory memory;
    private readonly Action<int, int, int, int, int, int, int> frame;
    private readonly int state, input, words, text, output;
    private byte[] worlds;
    public Presentation Package { get; }
    public Frame Live { get; }
    public Frame Preview { get; }

    public Playback(Presentation package)
    {
        Package = package;
        try
        {
            using var module = Module.FromBytes(Engine, "deck", package.Read("deck.wasm"));
            using var linker = new Linker(Engine);
            var instance = linker.Instantiate(store, module);
            Function Export(string name) => instance.GetFunction(name) ?? throw new InvalidDataException($"Missing deck export {name}");
            instance.GetAction("__wasm_call_ctors")?.Invoke();
            memory = instance.GetMemory("memory") ?? throw new InvalidDataException("Missing deck memory");
            var alloc = Export("blood_alloc").WrapFunc<int, int, int>()!;
            int Allocate(int bytes) => alloc(bytes, 16) is > 0 and var p ? p : throw new OutOfMemoryException();
            int size = checked((int)Export("deck_size").WrapFunc<long>()!());
            if (size <= 0 || size > MAX_STATE) throw new InvalidDataException("Invalid deck state size.");
            state = Allocate(size);
            input = Allocate(INPUT);
            words = Allocate(MAX_WORDS * 4);
            text = Allocate(MAX_TEXT);
            output = Allocate(OUTPUT);
            frame = Export("deck_frame").WrapAction<int, int, int, int, int, int, int>()
                ?? throw new InvalidDataException("Invalid deck_frame signature.");
            Export("deck_init").WrapAction<int>()!(state);
            Live = new(size);
            Preview = new(size);
            memory.GetSpan(state, size).CopyTo(Live.State);
            worlds = new byte[WorldsSize()];
        }
        catch { store.Dispose(); throw; }
    }

    public void Dispose() => store.Dispose();

    public bool Adopt(Playback old)
    {
        int count = Package.CompatibleBytes(old.Package);
        if (count <= 0 || count > Live.State.Length || count > old.Live.State.Length)
        {
            if (!string.IsNullOrEmpty(old.Live.Slide.Key)) Live.Go(old.Live.Slide.Key);
            return false;
        }
        old.Live.State.AsSpan(0, count).CopyTo(Live.State);
        Live.Time = old.Live.Time;
        old.worlds.CopyTo(worlds, 0);
        Live.Fields[Input.n_body] = old.Live.Fields[Input.n_body];
        old.Live.Fields.AsSpan(Input.bodies, MAX_BODIES * MOTION_WORDS).CopyTo(Live.Fields.AsSpan(Input.bodies));
        return true;
    }

    public Frame Next(TextMeasure measure, float? width = null)
    {
        Live.State.CopyTo(Preview.State, 0);
        Preview.Time = Live.Time;
        Preview.Fields[Input.hits] = 1 << 1;
        Step(Preview, 0, width ?? Live.Floats[Input.w], 1, measure);
        return Preview;
    }

    public unsafe void Step(Frame view, float dt, float width, float scale, TextMeasure measure)
    {
        bool live = view == Live;
        int[] fields = view.Fields;
        var f = view.Floats;
        f[Input.t] = view.Time + dt;
        f[Input.dt] = dt;
        f[Input.w] = width;
        f[Input.h] = 1080;
        f[Input.scale] = scale;
        fields[Input.mode] = live ? 0 : 1;
        fields[Input.physics] = live ? 1 : 0;
        for (int pass = 0; pass < LAYOUT_PASSES; pass++)
        {
            fields[Input.attempt] = pass;
            view.State.CopyTo(memory.GetSpan(state, view.State.Length));
            MemoryMarshal.AsBytes(fields.AsSpan()).CopyTo(memory.GetSpan(input, INPUT));
            memory.GetSpan(output, OUTPUT).Clear();
            frame(state, input, words, MAX_WORDS, text, MAX_TEXT, output);
            // The Wasm call may grow memory. Reacquire all spans after it.
            var plan = MemoryMarshal.Cast<byte, int>(memory.GetSpan(output, OUTPUT));
            int nw = plan[Out.words], nt = plan[Out.text];
            int start = plan[Out.physics_start], end = plan[Out.physics_end];
            if (nw <= 0 || nw > MAX_WORDS || nt < 0 || nt > MAX_TEXT || start < 0 || start > end || end > nw)
                throw new InvalidDataException("Invalid Stage frame.");
            var commands = MemoryMarshal.Cast<byte, float>(memory.GetSpan(words, nw * 4));
            var labels = memory.GetSpan(text, nt);
            if (view.Canvas.Length < nw) Array.Resize(ref view.Canvas, Math.Max(nw, view.Canvas.Length * 2));
            fixed (float* stream = commands)
            fixed (float* canvas = view.Canvas)
            {
                uint ok = PlanCanvas(stream, (nuint)nw, canvas, (nuint)nw);
                if (LastTrap() != 0 || ok != 1) throw new InvalidDataException("Invalid Stage canvas.");
            }
            Slide slide = new("", Package.Name, "", "", 0, 1);
            for (int i = 0; i < nw;)
            {
                int op = (int)commands[i], count = (int)commands[i + 1];
                var a = commands.Slice(i + 2, count);
                if (op == OP.MEASURE) view.MeasureText(a, labels, measure);
                if (op == OP.META)
                    slide = new(Frame.Read(labels, a, 9), Frame.Read(labels, a, 3), Frame.Read(labels, a, 5),
                        Frame.Read(labels, a, 7), (int)a[0], (int)a[1]);
                i += count + 2;
            }
            if (plan[Out.retry] != 0) continue;
            if (live && plan[Out.simulate] != 0)
            {
                fixed (byte* world = worlds)
                fixed (float* stream = commands)
                fixed (float* poses = f)
                {
                    uint n = Simulate(world, dt, stream + start, (nuint)(end - start), poses + Input.bodies, MAX_BODIES * MOTION_WORDS);
                    if (LastTrap() != 0 || n > MAX_BODIES) throw new InvalidDataException("Invalid physics result.");
                    fields[Input.n_body] = (int)n;
                }
            }
            if (view.Words.Length < nw) Array.Resize(ref view.Words, Math.Max(nw, view.Words.Length * 2));
            if (view.Text.Length < nt) Array.Resize(ref view.Text, Math.Max(nt, view.Text.Length * 2));
            commands.CopyTo(view.Words);
            labels.CopyTo(view.Text);
            memory.GetSpan(state, view.State.Length).CopyTo(view.State);
            view.Slide = slide;
            view.Count = nw;
            view.Bytes = nt;
            view.HasScene = plan[Out.scene] != 0;
            view.Time = f[Input.t];
            view.ClearEvents();
            return;
        }
        throw new InvalidDataException("Layout did not converge.");
    }
}
