using Microsoft.UI;
using Microsoft.UI.Composition;
using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Automation;
using Microsoft.UI.Xaml.Controls;
using Microsoft.UI.Xaml.Controls.Primitives;
using Microsoft.UI.Xaml.Hosting;
using Microsoft.UI.Xaml.Media;
using Windows.Foundation;
using static Stage.Wire;

namespace Stage;

// Retain the WinUI instances while a deck redraws, especially during
// a thumb drag. Event handlers only enqueue input for the next frame.
internal sealed class Widgets(Canvas overlay, Canvas panels)
{
    private sealed record Widget(int Kind, string Label, Viewbox Box, FrameworkElement Child, bool Tabs);
    private readonly Dictionary<int, Widget> items = [];
    private readonly HashSet<int> shown = [];
    private readonly HashSet<int> changed = [];
    private readonly Windows.UI.ViewManagement.UISettings settings = new();
    private Frame? current;
    private bool updating;
    public int Count => items.Count;
    public T Find<T>(string key) where T : FrameworkElement => (T)items[Frame.Id(key)].Child;

    // Only animate entering and leaving the tree. Updating a value or dragging
    // a control must still follow the pointer without an animation delay.
    public void Fade(UIElement element, bool entering = true)
    {
        if (!settings.AnimationsEnabled) return;
        var compositor = ElementCompositionPreview.GetElementVisual(element).Compositor;
        ScalarKeyFrameAnimation Opacity(float from, float to)
        {
            var fade = compositor.CreateScalarKeyFrameAnimation();
            fade.Target = "Opacity";
            fade.Duration = TimeSpan.FromMilliseconds(150);
            fade.InsertKeyFrame(0, from);
            fade.InsertKeyFrame(1, to);
            return fade;
        }
        if (entering) ElementCompositionPreview.SetImplicitShowAnimation(element, Opacity(0, 1));
        ElementCompositionPreview.SetImplicitHideAnimation(element, Opacity(1, 0));
    }

    public void Clear()
    {
        current = null;
        overlay.Children.Clear();
        panels.Children.Clear();
        changed.Clear();
        items.Clear();
    }

    internal static CornerRadius PanelRadius => (CornerRadius)Application.Current.Resources["OverlayCornerRadius"];

    private void Glass(Frame frame, double scale)
    {
        int slot = 0;
        foreach (var start in frame.Panels)
        {
            var a = frame.Words.AsSpan(start, 12);
            bool dark = a[11] > 0;
            var bounds = new Rect(a[1], a[2], Math.Max(0, a[3]), Math.Max(0, a[4]));
            if (slot == panels.Children.Count)
            {
                var glass = new Border
                {
                    CornerRadius = PanelRadius, Background = new AcrylicBrush(), BorderThickness = new Thickness(1),
                    BorderBrush = new SolidColorBrush(Windows.UI.Color.FromArgb(55, 255, 255, 255))
                };
                Fade(glass);
                panels.Children.Add(glass);
            }
            var panel = (Border)panels.Children[slot++];
            var brush = (AcrylicBrush)panel.Background;
            var baseColor = dark ? Windows.UI.Color.FromArgb(255, 28, 28, 32) : Windows.UI.Color.FromArgb(255, 249, 249, 249);
            var tint = a[9] > 0 ? Painter.Ink(a, 6) : baseColor;
            tint.A = 255;
            double opacity = a[10] > 0 ? .25 : .64;
            if (brush.TintColor != tint) brush.TintColor = tint;
            if (brush.TintOpacity != opacity) brush.TintOpacity = opacity;
            if (brush.FallbackColor != baseColor) brush.FallbackColor = baseColor;
            panel.Width = bounds.Width * scale;
            panel.Height = bounds.Height * scale;
            Canvas.SetLeft(panel, bounds.X * scale);
            Canvas.SetTop(panel, bounds.Y * scale);
        }
        while (panels.Children.Count > slot) panels.Children.RemoveAt(panels.Children.Count - 1);
    }

    public void Sync(Frame frame, double scale)
    {
        current = frame;
        Glass(frame, scale);
        shown.Clear();
        updating = true;
        try
        {
            for (int i = 0; i < frame.Count; i += 2 + (int)frame.Words[i + 1])
            {
                int op = (int)frame.Words[i];
                var a = frame.Words.AsSpan(i + 2, (int)frame.Words[i + 1]);
                if (op != OP.CONTROL || a.Length < 18 || a[4] <= 0 || a[5] <= 0) continue;
                int id = (int)a[0], kind = (int)a[1];
                int owner = (int)frame.Canvas[i];
                var theme = owner == 0 ? ElementTheme.Default :
                    frame.Words[i + owner + 2 + 11] > .5f ? ElementTheme.Dark : ElementTheme.Light;
                bool tabs = kind == 3 && a[7] == 1;
                string label = frame.Read(a, 9);
                string name = a.Length >= 20 ? frame.Read(a, 18) : label;
                string glyph = Typography.Symbol(frame.Read(a, 11));
                var key = label + "\0" + glyph;
                shown.Add(id);
                if (!items.TryGetValue(id, out var widget) || widget.Kind != kind || widget.Label != key || widget.Tabs != tabs)
                {
                    if (widget != null)
                    {
                        ElementCompositionPreview.SetImplicitHideAnimation(widget.Box, null);
                        overlay.Children.Remove(widget.Box);
                    }
                    var child = Create(id, kind, label, glyph, tabs);
                    AutomationProperties.SetName(child, string.IsNullOrEmpty(label) ? name : label);
                    var box = new Viewbox { Stretch = Stretch.Uniform, Child = child };
                    Fade(box, widget == null);
                    overlay.Children.Add(box);
                    items[id] = widget = new Widget(kind, key, box, child, tabs);
                }
                var view = widget.Child;
                widget.Box.Width = a[4] * scale;
                widget.Box.Height = a[5] * scale;
                Canvas.SetLeft(widget.Box, a[2] * scale);
                Canvas.SetTop(widget.Box, a[3] * scale);
                if (view.RequestedTheme != theme) view.RequestedTheme = theme;
                if (view is Control ctl) ctl.IsEnabled = a[17] == 0;
                // The deck emits its previous value on the frame that consumes
                // the event. Keep the native thumb or switch in place until
                // the following frame reflects that input.
                if (changed.Remove(id)) continue;
                if (view is Button or Slider)
                {
                    view.Width = Math.Max(48, a[4] * 36 / a[5]);
                    view.Height = 36;
                }
                switch (view)
                {
                    case Button button when kind == 1:
                        if (a[16] > 0 && (button.Background is not SolidColorBrush b || b.Color != Painter.Ink(a, 13)))
                        {
                            var tint = Painter.Ink(a, 13);
                            button.Background = new SolidColorBrush(tint);
                            button.Foreground = new SolidColorBrush(.2126 * tint.R + .7152 * tint.G + .0722 * tint.B > 155 ? Colors.Black : Colors.White);
                        }
                        break;
                    case Slider slider:
                        slider.Minimum = a[7];
                        slider.Maximum = Math.Max(a[7], a[8]);
                        slider.StepFrequency = Math.Max(0.000001, (slider.Maximum - slider.Minimum) / 1000);
                        if (slider.PointerCaptures is not { Count: > 0 }) slider.Value = a[6];
                        break;
                    case ToggleSwitch toggle: toggle.IsOn = a[6] > .5f; break;
                    case SelectorBar selector:
                        if ((uint)a[6] < selector.Items.Count) selector.SelectedItem = selector.Items[(int)a[6]];
                        break;
                    case StackPanel choices:
                        for (int j = 0; j < choices.Children.Count; j++)
                        {
                            var choice = (ToggleButton)choices.Children[j];
                            choice.IsChecked = j == (int)a[6];
                            choice.IsEnabled = a[17] == 0;
                        }
                        break;
                }
            }
            foreach (int id in items.Keys.Where(id => !shown.Contains(id)).ToArray())
            {
                overlay.Children.Remove(items[id].Box);
                changed.Remove(id);
                items.Remove(id);
            }
        }
        finally { updating = false; }
    }

    private FrameworkElement Create(int id, int kind, string label, string glyph, bool tabs)
    {
        void Send(float value)
        {
            if (!updating && current?.Control(id, value) == true) changed.Add(id);
        }
        switch (kind)
        {
            case 2:
                var slider = new Slider { SnapsTo = SliderSnapsTo.StepValues, IsThumbToolTipEnabled = false };
                slider.ValueChanged += (_, e) => Send((float)e.NewValue);
                return slider;
            case 3 when tabs:
                var bar = new SelectorBar();
                foreach (string title in label.Split('\n')) bar.Items.Add(new SelectorBarItem { Text = title });
                bar.SelectionChanged += (_, _) => { if (bar.SelectedItem != null) Send(bar.Items.IndexOf(bar.SelectedItem)); };
                return bar;
            case 3:
                var panel = new StackPanel { Orientation = Orientation.Horizontal, Spacing = 3 };
                foreach (string title in label.Split('\n'))
                {
                    int index = panel.Children.Count;
                    var choice = new ToggleButton { Content = title };
                    choice.Click += (_, _) => Send(index);
                    panel.Children.Add(choice);
                }
                return panel;
            case 4:
                var toggle = new ToggleSwitch { OnContent = "", OffContent = "", MinWidth = 0 };
                toggle.Toggled += (_, _) => Send(toggle.IsOn ? 1 : 0);
                return toggle;
            default:
                var button = new Button { Padding = new Thickness(8, 0, 8, 0) };
                if (kind == 1) button.Style = (Style)Application.Current.Resources["AccentButtonStyle"];
                if (kind == 5) button.Style = (Style)Application.Current.Resources["SubtleButtonStyle"];
                var row = new StackPanel { Orientation = Orientation.Horizontal, Spacing = 7 };
                if (glyph != "") row.Children.Add(new FontIcon { Glyph = glyph, FontSize = 13, VerticalAlignment = VerticalAlignment.Center });
                if (label.Length > 0) row.Children.Add(new TextBlock { Text = label, VerticalAlignment = VerticalAlignment.Center });
                button.Content = new Viewbox { StretchDirection = StretchDirection.DownOnly, Child = row };
                button.Click += (_, _) => Send(1);
                return button;
        }
    }
}
