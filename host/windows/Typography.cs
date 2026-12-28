using Microsoft.Graphics.Canvas;
using Microsoft.Graphics.Canvas.Geometry;
using Microsoft.Graphics.Canvas.Text;
using System.Numerics;
using Windows.UI;
using Windows.UI.Text;

namespace Stage;

internal sealed class Typography(CanvasDevice device)
{
    private readonly Dictionary<(string, string, float, float, float), (int Id, Mesh Shape)> solids = [];
    private int nextId = -1_000_000;

    private static string Family(string font) => font switch
    {
        "" or "system" => "Segoe UI Variable",
        "rounded" => "Segoe UI",
        "serif" => "Georgia",
        "mono" => "Cascadia Mono",
        _ => font
    };

    private CanvasTextLayout Layout(string text, string font, float size, float weight, float width,
                                    float leading, float tracking, int align = 0)
    {
        using var format = new CanvasTextFormat
        {
            FontFamily = Family(font),
            FontSize = Math.Max(0.1f, size),
            FontWeight = new FontWeight { Weight = (ushort)Math.Clamp(weight, 1, 999) },
            WordWrapping = width > 0 ? CanvasWordWrapping.Wrap : CanvasWordWrapping.NoWrap,
            LineSpacing = size * leading,
            LineSpacingBaseline = size * 0.81f,
            LineSpacingMode = CanvasLineSpacingMode.Uniform,
            HorizontalAlignment = align switch
            {
                1 => CanvasHorizontalAlignment.Center,
                2 => CanvasHorizontalAlignment.Right,
                _ => CanvasHorizontalAlignment.Left
            }
        };
        var layout = new CanvasTextLayout(device, text, format, Math.Max(0, width), 0);
        if (tracking != 0 && text.Length > 0) layout.SetCharacterSpacing(0, text.Length, 0, tracking * size, 0);
        return layout;
    }

    public (float, float) Measure(ReadOnlySpan<float> a, ReadOnlySpan<byte> text)
    {
        using var layout = Layout(Frame.Read(text, a, 6), Frame.Read(text, a, 8), a[1], a[2], a[3], a[4], a[5]);
        return ((float)layout.LayoutBounds.Width, layout.LineCount * a[1] * a[4]);
    }

    public void Text(CanvasDrawingSession ds, Frame frame, ReadOnlySpan<float> a, Color color)
    {
        using var layout = Layout(frame.Read(a, 16), frame.Read(a, 18), a[6], a[7], a[9], a[10], a[11], (int)a[8]);
        float anchor = (int)a[20] switch
        {
            1 => -0.465f * a[6] - (layout.LineCount - 1) * a[6] * a[10] * 0.5f,
            2 => -0.81f * a[6],
            _ => 0
        };
        ds.DrawTextLayout(layout, -a[9] * a[8] * .5f, anchor, color);
    }

    // Map the deck's symbol names to Windows' bundled Fluent glyphs.
    public static string Symbol(string name) => name switch
    {
        "play.fill" => "\uE768", "pause.fill" => "\uE769", "stop.fill" => "\uE71A",
        "arrow.right" => "\uE72A", "arrow.left" => "\uE72B", "arrow.up" => "\uE74A", "arrow.down" => "\uE74B",
        "arrow.clockwise" or "arrow.trianglehead.clockwise" => "\uE72C",
        "arrow.counterclockwise" or "arrow.trianglehead.counterclockwise" => "\uE7A7",
        "xmark" => "\uE711", "plus" => "\uE710", "minus" => "\uE738",
        "checkmark" => "\uE73E", "eye" => "\uE7B3", "heart" => "\uEB51", "heart.fill" => "\uEB52",
        "paperplane.fill" => "\uE724", "clock" => "\uE917", "scissors" => "\uE8C6",
        "exclamationmark.octagon.fill" => "\uE7BA", "hand.point.right.fill" => "\uE7C9",
        "scope" => "\uE707", "paintbrush.pointed.fill" => "\uE790", "wind" => "\uE753",
        _ => ""
    };

    public void Icon(CanvasDrawingSession ds, string name, float size, Color color)
    {
        string glyph = Symbol(name);
        if (glyph == "") glyph = name == "equal" ? "=" : "●";
        using var layout = Layout(glyph, "Segoe Fluent Icons", size, 400, 0, 1, 0);
        var b = layout.DrawBounds;
        ds.DrawTextLayout(layout, -(float)(b.X + b.Width / 2), -(float)(b.Y + b.Height / 2), color);
    }

    public int Letter(Scene scene, Frame frame, ReadOnlySpan<float> a)
    {
        var key = (frame.Read(a, 23), frame.Read(a, 25), a[20], a[21], a[22]);
        if (!solids.TryGetValue(key, out var item))
        {
            if (solids.Count >= 64) solids.Clear();
            using var layout = Layout(key.Item1, key.Item2, 100, a[21], 0, 1, 0);
            item = (--nextId, Extrude(layout, a[20] * .5f, a[22]));
            solids.Add(key, item);
        }
        if (item.Shape.Indices.Length == 0) return 0;
        scene.Geometry(item.Id, item.Shape.Vertices, item.Shape.Indices);
        return item.Id;
    }

    private static Mesh Extrude(CanvasTextLayout layout, float depth, float align)
    {
        using var path = CanvasGeometry.CreateText(layout);
        float offset = (float)layout.LayoutBounds.Width * align / 2;
        Vector2 Point(Vector2 p) => new((p.X - offset) / 100, (81 - p.Y) / 100);
        List<float> vertices = [];
        List<uint> indices = [];
        HashSet<(Vector2, Vector2)> boundary = [];
        void Edge(Vector2 p, Vector2 q)
        {
            if (!boundary.Remove((q, p))) boundary.Add((p, q));
        }
        void Vertex(Vector2 p, float z, Vector3 normal)
        {
            indices.Add((uint)vertices.Count / 6);
            vertices.AddRange(new[] { p.X, p.Y, z, normal.X, normal.Y, normal.Z });
        }
        foreach (var t in path.Tessellate())
        {
            var p = Point(t.Vertex1);
            var q = Point(t.Vertex2);
            var r = Point(t.Vertex3);
            if ((q.X - p.X) * (r.Y - p.Y) < (q.Y - p.Y) * (r.X - p.X)) (q, r) = (r, q);
            Vertex(p, depth, Vector3.UnitZ); Vertex(q, depth, Vector3.UnitZ); Vertex(r, depth, Vector3.UnitZ);
            Vertex(r, -depth, -Vector3.UnitZ); Vertex(q, -depth, -Vector3.UnitZ); Vertex(p, -depth, -Vector3.UnitZ);
            Edge(p, q); Edge(q, r); Edge(r, p);
        }
        foreach (var (p, q) in boundary)
        {
            if (p == q) continue;
            var normal = Vector3.Normalize(new(q.Y - p.Y, p.X - q.X, 0));
            Vertex(p, -depth, normal); Vertex(q, -depth, normal); Vertex(q, depth, normal);
            Vertex(p, -depth, normal); Vertex(q, depth, normal); Vertex(p, depth, normal);
        }
        return new Mesh(vertices.ToArray(), indices.ToArray());
    }
}
