using Microsoft.UI.Dispatching;
using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Controls;

namespace Stage;

internal sealed partial class App : Application
{
    private Window? window;

    [STAThread]
    private static void Main()
    {
        WinRT.ComWrappersSupport.InitializeComWrappers();
        Start(initialization =>
        {
            SynchronizationContext.SetSynchronizationContext(
                new DispatcherQueueSynchronizationContext(DispatcherQueue.GetForCurrentThread()));
            _ = new App();
        });
    }

    private App()
    {
        Resources.MergedDictionaries.Add(new XamlControlsResources());
        UnhandledException += (_, e) => Log(e.Exception);
    }

    public static void Log(Exception error)
    {
        Console.Error.WriteLine(error);
        try
        {
            var dir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Stage");
            Directory.CreateDirectory(dir);
            File.WriteAllText(Path.Combine(dir, "last-error.txt"), error.ToString());
        }
        catch (IOException) { }
    }

    protected override void OnLaunched(LaunchActivatedEventArgs args)
    {
        window = new Presenter(Environment.GetCommandLineArgs()[1..]);
        window.Activate();
    }
}
