using Stage;
using static Stage.Wire;

if (args.Length is < 1 or > 4)
    throw new ArgumentException("PlayerProbe Inertia.stage [Starter.stage [Controls.stage [stage.wgsl]]]");
static void Require(bool fact, string message)
{
    if (!fact) throw new InvalidDataException(message);
}

static (float, float) Measure(ReadOnlySpan<float> a, ReadOnlySpan<byte> text)
    => (Frame.Read(text, a, 6).Length * a[1] * 0.55f, a[1] * a[4]);

using var player = new Playback(new Presentation(args[0]));
Frame live = player.Live;
void Step() => player.Step(live, 1f / 60, 1920, 1, Measure);
Step();
Require(live.Slide.Key == "hook" && live.Slide.Count == 8 && live.HasScene, "Initial slide metadata or scene missing.");
if (args.Length > 3)
{
    using var renderer = new Scene(player.Package, args[3], _ => throw new InvalidDataException("Unexpected image in probe."));
    bool rendered = false;
    for (int i = 0; i < live.Count; i += 2 + (int)live.Words[i + 1])
    {
        if (live.Words[i] != OP.SCENE) continue;
        int end = i + (int)live.Canvas[i];
        Require(end > i && live.Words[end] == OP.SCENE_END, "Missing scene boundary.");
        foreach (float scale in new[] { .333f, .2f, .42f, .333f })
        {
            var image = renderer.Render(live, 0, live.Words.AsSpan(i + 2, end - i - 2), scale, false,
                _ => throw new InvalidDataException("Unexpected panel in probe."), (_,_,_) => 0);
            Require(image.Data.Distinct().Count() > 64, "3D scene returned a blank picture.");
            Console.WriteLine($"Native readback passed. {image.Width} by {image.Height} BGRA.");
        }
        rendered = true;
        break;
    }
    Require(rendered, "No native scene was rendered.");
}
byte[] initial = live.State.ToArray();
Require(player.Next(Measure).Slide.Key == "stop" && live.State.SequenceEqual(initial), "Preview mutated the live view.");
live.Go("stop");
int tick = 1;
do
{
    Step();
    tick++;
    Require(tick <= 90, "The brake control never became interactive.");
} while (!live.Control(Frame.Id("brake"), 0));
Require(tick == 87, $"The brake appeared at tick {tick} instead of 87.");
Require(!live.Control(Frame.Id("no-such-control"), 1), "Invisible control accepted.");
// These two nested records are 4-byte aligned, with no tail padding on Stop.
// Find them in the same reflection metadata a reload uses.
var stop = player.Package.Layout.EnumerateArray().Single(row => row[1].GetString() == "stop;");
var stopFields = stop[3].EnumerateArray().ToArray();
int origin = stop[2].GetInt32() - stopFields[^1][2].GetInt32();
int duck = origin + stopFields[1][2].GetInt32();
int off = duck + stopFields[2][3].EnumerateArray().Single(row => row[1].GetString() == "off;")[2].GetInt32() - 1;
int airborne = 0, settled = 0, bodies = 0;
while (tick < 410)
{
    Step();
    tick++;
    bodies = Math.Max(bodies, live.Fields[Input.n_body]);
    if (live.State[off] != 0 && airborne == 0) airborne = tick;
    if (BitConverter.ToUInt32(live.State, origin) == 2 && settled == 0) settled = tick;
}
Require(live.Slide.Key == "stop" && bodies > 0 && airborne == 172 && settled == 404,
    $"Unexpected playback. {live.Slide.Key}, {bodies} bodies, airborne at {airborne}, settled at {settled}.");
using var reloaded = new Playback(new Presentation(args[0]));
Require(reloaded.Adopt(player) && live.State.SequenceEqual(reloaded.Live.State), "Reload changed the state.");
player.Live.Key(2, true);
Step();
Require(live.Slide.Key == "guess", "Keyboard navigation failed.");
if (args.Length > 1)
{
    using var starter = new Playback(new Presentation(args[1]));
    Require(!starter.Adopt(player), "An unrelated deck must reset.");
    starter.Step(starter.Live, 1f / 60, 1920, 1, Measure);
    Require(starter.Live.Slide.Key == "title" && !starter.Live.HasScene, "Default deck failed.");
}
if (args.Length > 2)
{
    using var gallery = new Playback(new Presentation(args[2]));
    var f = gallery.Live;
    void Draw() => gallery.Step(f, 1f / 60, 1920, 1, Measure);
    Dictionary<int, float> Values()
    {
        var values = new Dictionary<int, float>();
        for (int i = 0; i < f.Count; i += 2 + (int)f.Words[i + 1])
            if (f.Words[i] == OP.CONTROL) values.Add((int)f.Words[i + 2], f.Words[i + 8]);
        return values;
    }
    Draw();
    int light = 0, dark = 0, bare = 0;
    for (int i = 0; i < f.Count; i += 2 + (int)f.Words[i + 1])
    {
        if (f.Words[i] != OP.CONTROL) continue;
        int delta = (int)f.Canvas[i];
        if (delta == 0) bare++;
        else
        {
            int at = i + delta;
            Require(f.Words[at] == OP.GLASS && f.Words[at + (int)f.Canvas[at]] == OP.GLASS_END, "Missing panel.");
            if (f.Words[at + 2 + 11] > .5f) dark++;
            else light++;
        }
    }
    Require(light == 8 && dark == 8 && bare == 8, "Control themes disagree with the gallery.");
    Require(Values().Count == 24 && !f.Control(Frame.Id("dark-off"), 1), "Unexpected controls or enabled state.");
    Require(f.Control(Frame.Id("dark-slider"), .25f) && f.Control(Frame.Id("dark-slider"), .71f) &&
        f.Control(Frame.Id("dark-toggle"), 0) && f.Control(Frame.Id("dark-pick"), 2) &&
        f.Control(Frame.Id("dark-view"), 0) && f.Fields[Input.n_ctl] == 4, "Control input queue failed.");
    Draw();
    Draw();
    var updated = Values();
    Require(updated[Frame.Id("light-slider")] == .71f && updated[Frame.Id("light-toggle")] == 0 &&
        updated[Frame.Id("bare-pick")] == 2 && updated[Frame.Id("bare-view")] == 0, "Controls lost state.");
    f.Key(1 << ('H' - 'A'), true, true);
    Draw();
    Require(Values().Count == 8 && !f.Control(Frame.Id("dark-slider"), 1), "Hidden panel accepted input.");
    Console.WriteLine("Windows control input passed. Slider, switch, segments, tabs and hidden panels.");
}
Console.WriteLine("Windows playback core passed. Preview, braking, physics, reload and navigation.");
