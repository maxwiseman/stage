using Microsoft.UI.Xaml;

namespace Stage;

public sealed partial class App : Application
{
    private Window? window;

    public App()
    {
        UnhandledException += (_, e) => Log(e.Exception);
        try
        {
            InitializeComponent();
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
            window = new Presenter(Environment.GetCommandLineArgs()[1..]);
            window.Activate();
        }
        catch (Exception error)
        {
            Log(error);
            throw;
        }
    }
}
