using Microsoft.Graphics.Canvas;
using Microsoft.Graphics.Canvas.UI.Xaml;
using Microsoft.UI;
using Microsoft.UI.Input;
using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Automation;
using Microsoft.UI.Xaml.Controls;
using Microsoft.UI.Xaml.Input;
using Microsoft.UI.Xaml.Media;
using Windows.Graphics;
using Windows.Storage.Pickers;
using Windows.System;
using WinRT.Interop;

namespace Stage;

internal sealed partial class Presenter : Window
{
    private readonly TitleBar titleBar = new();
    private readonly Grid content = new() { Padding = new Thickness(28, 16, 28, 24), RowSpacing = 16 };
    private readonly TextBlock heading = new() { FontSize = 30, TextWrapping = TextWrapping.Wrap,
        FontWeight = Microsoft.UI.Text.FontWeights.SemiBold };
    private readonly TextBlock notes = new() { FontSize = 20, TextWrapping = TextWrapping.Wrap,
        IsTextSelectionEnabled = true, LineHeight = 30 };
    private readonly TextBlock upcoming = new() { Text = "Next", FontSize = 15,
        TextTrimming = TextTrimming.CharacterEllipsis, FontWeight = Microsoft.UI.Text.FontWeights.SemiBold };
    private readonly TextBlock number = new() { VerticalAlignment = VerticalAlignment.Center, Opacity = .75 };
    private readonly CanvasControl preview = new() { ClearColor = Colors.Black, IsHitTestVisible = false };
    private readonly StackPanel examples = new() { Spacing = 10 };
    private readonly InfoBar message = new() { IsClosable = true };
    private readonly ProgressRing pending = new() { IsActive = false, Height = 20, Width = 20 };
    private readonly Button save, present, previous, next;
    private readonly DispatcherTimer edits = new() { Interval = TimeSpan.FromMilliseconds(380) };
    private readonly string? smoke;
    private FileSystemWatcher? watcher;
    private Audience? audience;
    private Painter? painter;
    private CanvasDevice? activeDevice;
    private Slide last;
    private int frames;
    private bool busy, closing;
    public Document? Document { get; private set; }
    public Frame? Live => Document?.Player.Live;

    public Presenter(string[] args)
    {
        titleBar.Title = Title = "Stage";
        SystemBackdrop = new MicaBackdrop();
        AppWindow.Resize(new SizeInt32(990, 700));
        for (int i = 0; i < 5; i++)
            content.RowDefinitions.Add(new RowDefinition { Height = i == 3 ? new GridLength(1, GridUnitType.Star) : GridLength.Auto });
        var toolbar = new StackPanel { Orientation = Orientation.Horizontal, Spacing = 8 };
        var open = Action("Open", "\uE8E5", async () =>
        {
            if (await Folder("Open") is { } folder) await Open(folder);
        }, VirtualKey.O);
        var create = Action("New", "\uE710", () => Create(true), VirtualKey.N);
        toolbar.Children.Add(open);
        toolbar.Children.Add(create);
        save = Action("Save presentation", "\uE74E", () => Create(false), VirtualKey.S);
        toolbar.Children.Add(save);
        toolbar.Children.Add(pending);
        var top = new Grid();
        top.Children.Add(toolbar);
        present = Action("Full screen", "\uE740", () => { audience?.FullScreen(); return Task.CompletedTask; });
        present.HorizontalAlignment = HorizontalAlignment.Right;
        present.Style = (Style)Application.Current.Resources["AccentButtonStyle"];
        top.Children.Add(present);
        top.SizeChanged += (_, _) =>
        {
            // The same window can move from a laptop to a projector with a
            // different DPI. Retain the icons and the automation names.
            var visible = top.ActualWidth >= 570 ? Visibility.Visible : Visibility.Collapsed;
            foreach (var command in new[] { open, create, save, present })
                ((StackPanel)command.Content).Children[1].Visibility = visible;
        };
        Row(top, 0);
        Row(message, 1);
        Row(heading, 2);
        var body = new Grid { ColumnSpacing = 32 };
        body.ColumnDefinitions.Add(new() { Width = new GridLength(3, GridUnitType.Star) });
        body.ColumnDefinitions.Add(new() { Width = new GridLength(2, GridUnitType.Star) });
        var text = new ScrollViewer { Content = notes, HorizontalScrollMode = ScrollMode.Disabled };
        body.Children.Add(text);
        var card = new StackPanel { Spacing = 10 };
        card.Children.Add(upcoming);
        string bundled = Path.Combine(AppContext.BaseDirectory, "Examples");
        foreach (string name in new[] { "Inertia", "Controls" })
        {
            string folder = Path.Combine(bundled, name + ".stage");
            if (Directory.Exists(folder))
                examples.Children.Add(Action(name, "\uE768", () => Open(folder)));
        }
        card.Children.Add(examples);
        card.Children.Add(new Border { CornerRadius = Widgets.PanelRadius, Child = preview });
        card.SizeChanged += (_, _) => preview.Height = card.ActualWidth * 9 / 16;
        Grid.SetColumn(card, 1);
        body.Children.Add(card);
        Row(body, 3);
        var bottom = new Grid();
        bottom.Children.Add(number);
        var navigation = new StackPanel { Orientation = Orientation.Horizontal, Spacing = 8, HorizontalAlignment = HorizontalAlignment.Right };
        previous = Action("Previous", "\uE72B", () => Navigate(1));
        next = Action("Next", "\uE72A", () => Navigate(2));
        navigation.Children.Add(previous);
        navigation.Children.Add(next);
        bottom.Children.Add(navigation);
        Row(bottom, 4);
        ExtendsContentIntoTitleBar = true;
        var root = new Grid();
        root.RowDefinitions.Add(new() { Height = GridLength.Auto });
        root.RowDefinitions.Add(new() { Height = new GridLength(1, GridUnitType.Star) });
        root.Children.Add(titleBar);
        Grid.SetRow(content, 1);
        root.Children.Add(content);
        Content = root;
        SetTitleBar(titleBar);
        content.KeyDown += (_, e) =>
        {
            if (e.Key != VirtualKey.Tab && !InputKeyboardSource.GetKeyStateForCurrentThread(VirtualKey.Control)
                    .HasFlag(Windows.UI.Core.CoreVirtualKeyStates.Down))
                audience?.Keyboard(e, true);
        };
        content.KeyUp += (_, e) => audience?.Keyboard(e, false);
        preview.Draw += DrawPreview;
        edits.Tick += async (_, _) =>
        {
            if (busy) return;
            edits.Stop();
            if (Document?.Editable == true) await Open(Document.PathName, true);
        };
        Closed += (_, _) =>
        {
            closing = true;
            audience?.Close();
            Reset();
            preview.RemoveFromVisualTree();
        };
        Reset();
        smoke = args.Length >= 2 && args[0] == "--smoke" ? args[1] : null;
        string? input = args.Length > 0 && args[0] == "--smoke" ? args.ElementAtOrDefault(2)
                        : args.Length > 0 && args[0] == "present" ? args.ElementAtOrDefault(1)
                        : args.FirstOrDefault();
        if (input != null) DispatcherQueue.TryEnqueue(async () => await Open(input));
    }

    private void Row(FrameworkElement item, int row)
    {
        Grid.SetRow(item, row);
        content.Children.Add(item);
    }

    private Button Action(string label, string glyph, Func<Task> action, VirtualKey shortcut = VirtualKey.None)
    {
        var row = new StackPanel { Orientation = Orientation.Horizontal, Spacing = 8 };
        row.Children.Add(new FontIcon { Glyph = glyph, FontSize = 14 });
        row.Children.Add(new TextBlock { Text = label });
        var button = new Button { Content = row };
        AutomationProperties.SetName(button, label);
        ToolTipService.SetToolTip(button, shortcut == VirtualKey.None ? label : $"{label} (Ctrl+{shortcut})");
        if (shortcut != VirtualKey.None)
            button.KeyboardAccelerators.Add(new KeyboardAccelerator { Key = shortcut, Modifiers = VirtualKeyModifiers.Control });
        button.Click += async (_, _) =>
        {
            try { await action(); }
            catch (Exception error) { Report(error); }
        };
        return button;
    }

    private Task Navigate(int bit)
    {
        if (Live is { } frame) frame.Fields[Wire.Input.hits] |= bit;
        return Task.CompletedTask;
    }

    private async Task<string?> Folder(string prompt)
    {
        var picker = new FolderPicker { SuggestedStartLocation = PickerLocationId.DocumentsLibrary, CommitButtonText = prompt };
        InitializeWithWindow.Initialize(picker, WindowNative.GetWindowHandle(this));
        picker.FileTypeFilter.Add("*");
        return (await picker.PickSingleFolderAsync())?.Path;
    }

    private async Task Create(bool starter)
    {
        if (busy || !starter && Document?.Editable != true) return;
        string? parent = await Folder("Choose destination");
        if (parent == null) return;
        var name = new TextBox { Text = starter ? "Untitled" : Path.GetFileName(Document!.PathName) + ".stage", MaxLength = 120 };
        var dialog = new ContentDialog
        {
            XamlRoot = content.XamlRoot, Content = name, Title = starter ? "New deck" : "Save presentation",
            PrimaryButtonText = starter ? "Create" : "Save", CloseButtonText = "Cancel", DefaultButton = ContentDialogButton.Primary
        };
        if (await dialog.ShowAsync() != ContentDialogResult.Primary) return;
        string leaf = name.Text.Trim();
        if (leaf.Length == 0 || leaf[0] == '.' || leaf.IndexOfAny(Path.GetInvalidFileNameChars()) != -1)
            throw new ArgumentException("Choose a valid folder name.");
        if (!starter && !leaf.EndsWith(".stage", StringComparison.OrdinalIgnoreCase)) leaf += ".stage";
        string target = Path.Combine(parent, leaf);
        if (starter)
        {
            await Stage.Document.Worker("new", target);
            await Open(target);
        }
        else
        {
            if (Document?.Editable != true) return;
            await Stage.Document.Worker("build", Document.PathName, "--out", target);
            message.Severity = InfoBarSeverity.Success;
            message.Title = "Presentation saved";
            message.Message = target;
            message.IsOpen = true;
        }
    }

    private void Watch(string path)
    {
        var fs = new FileSystemWatcher(path) { IncludeSubdirectories = true };
        void Changed(object sender, FileSystemEventArgs e)
        {
            if (e.Name == null || e.Name.Split(Path.DirectorySeparatorChar).Any(s => s.StartsWith('.') || s == "proposals")) return;
            DispatcherQueue.TryEnqueue(() =>
            {
                if (watcher != fs || closing) return;
                edits.Stop();
                edits.Start();
            });
        }
        fs.Changed += Changed; fs.Created += Changed; fs.Deleted += Changed; fs.Renamed += Changed;
        watcher = fs;
        fs.EnableRaisingEvents = true;
    }

    private async Task Open(string path, bool reload = false)
    {
        if (busy || closing) return;
        pending.IsActive = busy = true;
        Document? candidate = null;
        try
        {
            var previousDocument = Document;
            candidate = await Stage.Document.Open(path);
            if (closing || reload && previousDocument != Document) return;
            if (reload && previousDocument != null) candidate.Player.Adopt(previousDocument.Player);
            var device = CanvasDevice.GetSharedDevice();
            var drawing = new Painter(candidate.Player.Package, device);
            try
            {
                // Check the new layout and its assets before retiring the live
                // view. Broken images, scene data or shaders keep the old view.
                var first = candidate.Player.Live;
                float width = Live?.Floats[Wire.Input.w] ?? 1920;
                candidate.Player.Step(first, 0, width, 1, drawing.Type.Measure);
                if (reload)
                {
                    const float scale = .25f;
                    using var trial = new CanvasRenderTarget(device, width * scale, 1080 * scale, 96);
                    using var session = trial.CreateDrawingSession();
                    drawing.Draw(session, first, scale, false);
                    drawing.Captions(session, first, scale);
                }
            }
            catch { drawing.Dispose(); throw; }
            if (!reload)
            {
                watcher?.Dispose();
                watcher = null;
                edits.Stop();
                if (candidate.Editable) Watch(candidate.PathName);
            }
            painter?.Dispose();
            previousDocument?.Dispose();
            Document = candidate;
            candidate = null;
            painter = drawing;
            activeDevice = device;
            examples.Visibility = Visibility.Collapsed;
            message.IsOpen = false;
            last = default;
            frames = 0;
            present.IsEnabled = true;
            save.IsEnabled = Document.Editable;
            string title = Path.GetFileNameWithoutExtension(Document.PathName);
            titleBar.Title = Title = $"{title} — Stage";
            audience ??= new Audience(this);
            audience.Resume(title);
            if (!reload) audience.Activate();
        }
        catch (Exception error) { Report(error); }
        finally
        {
            candidate?.Dispose();
            pending.IsActive = busy = false;
        }
    }

    public Painter GetPainter(CanvasDevice device)
    {
        if (painter == null || activeDevice != device)
        {
            painter?.Dispose();
            activeDevice = device;
            painter = new Painter(Document!.Player.Package, device);
            Document.Player.Live.Fields[Wire.Input.n_mesh] = Document.Player.Preview.Fields[Wire.Input.n_mesh] = 0;
        }
        return painter;
    }

    private void DrawPreview(CanvasControl sender, CanvasDrawEventArgs args)
    {
        if (Document == null || !next.IsEnabled || sender.ActualWidth < 1 || sender.ActualHeight < 1) return;
        try
        {
            var draw = GetPainter(sender.Device);
            // Lay out the thumbnail for its own canvas, independent of the projector's aspect ratio.
            float scale = (float)sender.ActualHeight / 1080;
            var frame = Document.Player.Next(draw.Type.Measure, (float)sender.ActualWidth / scale);
            draw.Draw(args.DrawingSession, frame, scale, true);
        }
        catch (Exception e) { Report(e); }
    }

    public void Update(Frame frame, Widgets widgets)
    {
        frames++;
        if (last != frame.Slide || frames == 1)
        {
            last = frame.Slide;
            heading.Text = last.Title;
            notes.Text = last.Notes;
            upcoming.Text = string.IsNullOrEmpty(last.Next) ? "End of presentation" : $"Next   {last.Next}";
            number.Text = $"{last.Index + 1} of {last.Count}";
            previous.IsEnabled = last.Index > 0;
            next.IsEnabled = last.Index + 1 < last.Count;
            preview.Visibility = next.IsEnabled ? Visibility.Visible : Visibility.Collapsed;
            preview.Invalidate();
        }
        if (smoke == null) return;
        if (last.Key == "controls")
        {
            // Exercise real WinUI event dispatch and confirm that a different
            // row reflects the same state after a complete Wasm frame.
            if (frames == 2)
            {
                widgets.Find<Slider>("dark-slider").Value = .71;
                widgets.Find<ToggleSwitch>("dark-toggle").IsOn = false;
            }
            if (frames == 4 && (Math.Abs(widgets.Find<Slider>("light-slider").Value - .71) > .001 ||
                widgets.Find<ToggleSwitch>("light-toggle").IsOn || frame.Panels.Count != 2))
                throw new InvalidDataException("WinUI control changes did not reach the deck.");
        }
        if (frames == 4)
        {
            File.WriteAllText(smoke, System.Text.Json.JsonSerializer.Serialize(new { key = last.Key, controls = widgets.Count, frames }));
            DispatcherQueue.TryEnqueue(Close);
        }
    }

    public void Report(Exception error)
    {
        App.Log(error);
        message.Severity = InfoBarSeverity.Error;
        message.Title = "Stage couldn't finish this operation";
        message.Message = error.Message.Length <= 800 ? error.Message : error.Message[..800];
        message.IsOpen = true;
        if (smoke != null)
        {
            File.WriteAllText(smoke + ".error", error.ToString());
            // A window that failed during construction may still own a
            // dispatcher reference, even after the presenter closes.
            Environment.ExitCode = 1;
            DispatcherQueue.TryEnqueue(() => Application.Current.Exit());
        }
    }

    public void Stopped()
    {
        audience = null;
        if (closing) return;
        Reset();
        Activate();
    }

    private void Reset()
    {
        watcher?.Dispose();
        watcher = null;
        edits.Stop();
        painter?.Dispose();
        painter = null;
        Document?.Dispose();
        Document = null;
        titleBar.Title = Title = "Stage";
        heading.Text = "Open a presentation";
        notes.Text = "Choose a .stage folder to play a presentation, or open an editable deck to see changes as you work.";
        number.Text = "";
        upcoming.Text = examples.Children.Count > 0 ? "Try an example" : "";
        examples.Visibility = Visibility.Visible;
        preview.Visibility = Visibility.Collapsed;
        save.IsEnabled = present.IsEnabled = previous.IsEnabled = next.IsEnabled = false;
    }
}
