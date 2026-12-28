using Microsoft.Graphics.Canvas.UI.Xaml;
using Microsoft.UI;
using Microsoft.UI.Windowing;
using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Controls;
using Microsoft.UI.Xaml.Input;
using Microsoft.UI.Xaml.Media;
using System.Diagnostics;
using Windows.Graphics;
using Windows.System;
using static Stage.Wire;

namespace Stage;

internal sealed partial class Audience : Window
{
    private readonly CanvasControl surface = new() { ClearColor = Colors.Black, IsTabStop = true };
    private readonly Canvas panels = new() { IsHitTestVisible = false };
    private readonly CanvasControl labels = new() { IsHitTestVisible = false, ClearColor = Colors.Transparent };
    private readonly Canvas controls = new();
    private readonly Widgets widgets;
    private readonly Presenter presenter;
    private long last;
    private bool paused;
    private bool fullscreen => AppWindow.Presenter.Kind == AppWindowPresenterKind.FullScreen;

    public Audience(Presenter owner, string title)
    {
        presenter = owner;
        Title = title;
        widgets = new(controls, panels);
        labels.Visibility = Visibility.Collapsed;
        widgets.Fade(labels);
        var root = new Grid { Children = { surface, panels, labels, controls } };
        Content = root;
        AppWindow.Resize(new SizeInt32(1280, 760));
        var current = DisplayArea.GetFromWindowId(owner.AppWindow.Id, DisplayAreaFallback.Primary);
        // FindAll returns a WinRT vector view. Some displays expose indexed
        // access but not the separate IIterable interface requested by LINQ.
        var displays = DisplayArea.FindAll();
        for (int i = 0; i < displays.Count; i++)
        {
            var display = displays[i];
            if (display.DisplayId.Value == current.DisplayId.Value) continue;
            AppWindow.MoveAndResize(display.WorkArea);
            break;
        }
        root.AddHandler(UIElement.KeyDownEvent, new KeyEventHandler((_, e) => Keyboard(e, true)), true);
        root.AddHandler(UIElement.KeyUpEvent, new KeyEventHandler((_, e) => Keyboard(e, false)), true);
        surface.Loaded += (_, _) => surface.Focus(FocusState.Programmatic);
        surface.PointerMoved += (_, e) => Pointer(e);
        surface.PointerPressed += (_, e) =>
        {
            if (Pointer(e) is not { } input) return;
            surface.Focus(FocusState.Pointer);
            input[Input.pressed] = input[Input.down] = 1;
            surface.CapturePointer(e.Pointer);
        };
        surface.PointerReleased += (_, e) =>
        {
            if (Pointer(e) is not { } input) return;
            input[Input.released] = 1;
            input[Input.down] = 0;
            surface.ReleasePointerCapture(e.Pointer);
        };
        surface.PointerCaptureLost += (_, _) => { if (presenter.Live is { } f) f.Fields[Input.down] = 0; };
        surface.PointerWheelChanged += (_, e) =>
        {
            if (Pointer(e) != null) presenter.Live!.Floats[Input.wheel] += e.GetCurrentPoint(surface).Properties.MouseWheelDelta / 10f;
        };
        Activated += (_, e) =>
        {
            if (e.WindowActivationState == WindowActivationState.Deactivated && presenter.Live is { } live)
                live.Fields[Input.keys] = live.Fields[Input.letters] = live.Fields[Input.down] = 0;
        };
        surface.Draw += Draw;
        labels.Draw += (_, args) =>
        {
            if (paused || presenter.Live is not { } frame || frame.Panels.Count == 0) return;
            try { presenter.GetPainter(labels.Device).Captions(args.DrawingSession, frame, (float)labels.ActualHeight / 1080); }
            catch (Exception error) { paused = true; presenter.Report(error); }
        };
        CompositionTarget.Rendering += Refresh;
        Closed += (_, _) =>
        {
            CompositionTarget.Rendering -= Refresh;
            widgets.Clear();
            surface.RemoveFromVisualTree();
            labels.RemoveFromVisualTree();
            owner.Stopped();
        };
    }

    private int[]? Pointer(PointerRoutedEventArgs e)
    {
        if (presenter.Live is not { } f || surface.ActualHeight <= 0) return null;
        var pos = e.GetCurrentPoint(surface).Position;
        f.Floats[Input.px] = (float)(pos.X * 1080 / surface.ActualHeight);
        f.Floats[Input.py] = (float)(pos.Y * 1080 / surface.ActualHeight);
        return f.Fields;
    }

    public void FullScreen() => AppWindow.SetPresenter(fullscreen ? AppWindowPresenterKind.Default : AppWindowPresenterKind.FullScreen);

    public void Keyboard(KeyRoutedEventArgs e, bool pressed)
    {
        if (pressed && !e.KeyStatus.WasKeyDown && (e.Key is VirtualKey.F11 or VirtualKey.F5 || e.Key == VirtualKey.Escape && fullscreen))
        {
            FullScreen();
            e.Handled = true;
            return;
        }
        if (presenter.Live is not { } f) return;
        // A focused native control already handled activation or a value change.
        if (e.Handled && pressed) return;
        bool letter = e.Key is >= VirtualKey.A and <= VirtualKey.Z;
        int bit = e.Key switch
        {
            VirtualKey.Left => 1, VirtualKey.Right => 2, VirtualKey.Up => 4, VirtualKey.Down => 8,
            VirtualKey.Space => 16, VirtualKey.Enter => 32, VirtualKey.Escape => 64,
            VirtualKey.PageUp => 128, VirtualKey.PageDown => 256, VirtualKey.Tab => 512,
            VirtualKey.Delete or VirtualKey.Back => 1024,
            >= VirtualKey.Number0 and <= VirtualKey.Number9 => 2048 << (e.Key - VirtualKey.Number0),
            >= VirtualKey.A and <= VirtualKey.Z => 1 << (e.Key - VirtualKey.A),
            _ => 0
        };
        if (bit == 0) return;
        f.Key(bit, pressed, letter);
        if (e.Key != VirtualKey.Tab) e.Handled = true;
    }

    public void Resume()
    {
        widgets.Clear();
        last = 0;
        paused = false;
        surface.Invalidate();
    }

    private void Refresh(object? sender, object args)
    {
        if (!paused && Visible) surface.Invalidate();
    }

    private void Draw(CanvasControl sender, CanvasDrawEventArgs args)
    {
        if (paused || sender.ActualHeight < 1 || sender.ActualWidth < 1) return;
        try
        {
            long now = Stopwatch.GetTimestamp();
            float dt = last == 0 ? 1f / 60 : Math.Clamp((float)Stopwatch.GetElapsedTime(last, now).TotalSeconds, 0, .1f);
            last = now;
            float scale = (float)sender.ActualHeight / 1080;
            if (presenter.Document is not { } doc) return;
            var painter = presenter.GetPainter(sender.Device);
            var frame = doc.Player.Live;
            doc.Player.Step(frame, dt, (float)sender.ActualWidth / scale, scale * sender.Dpi / 96, painter.Type.Measure);
            painter.Draw(args.DrawingSession, frame, scale, false);
            widgets.Sync(frame, scale);
            labels.Visibility = frame.Panels.Count == 0 ? Visibility.Collapsed : Visibility.Visible;
            if (frame.Panels.Count > 0) labels.Invalidate();
            presenter.Update(frame, widgets);
        }
        catch (Exception error)
        {
            paused = true;
            presenter.Report(error);
        }
    }
}
