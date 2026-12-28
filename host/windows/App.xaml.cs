using Microsoft.UI.Xaml;

namespace Stage;

public sealed partial class App : Application
{
    private Window? window;

    // Native startup failures can happen before WinUI raises UnhandledException.
    private static void LaunchStep(string phase)
    {
        if (Environment.GetCommandLineArgs() is [_, "--smoke", var report, ..])
            File.WriteAllText(report + ".status", phase);
    }

    public App()
    {
        UnhandledException += (_, e) => Log(e.Exception);
        try
        {
            LaunchStep("loading application resources");
            InitializeComponent();
            LaunchStep("waiting for window activation");
        }
        catch (Exception error)
        {
            Log(error);
            throw;
        }
    }

    public static void Log(Exception error)
    {
        try
        {
            var dir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Stage");
            Directory.CreateDirectory(dir);
            File.WriteAllText(Path.Combine(dir, "last-error.txt"), error.ToString());
            Console.Error.WriteLine(error);
        }
        catch (IOException) { }
        catch (UnauthorizedAccessException) { }
    }

    protected override void OnLaunched(LaunchActivatedEventArgs args)
    {
        try
        {
            LaunchStep("creating the presenter");
            window = new Presenter(Environment.GetCommandLineArgs()[1..]);
            LaunchStep("activating the presenter");
            window.Activate();
            LaunchStep("playing the presentation");
        }
        catch (Exception error)
        {
            Log(error);
            throw;
        }
    }
}
