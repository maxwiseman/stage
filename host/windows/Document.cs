using System.Diagnostics;

namespace Stage;

// Editable decks are built outside their source tree, including on reload.
// Portable presentations bypass the worker and don't register a watcher.
internal sealed class Document : IDisposable
{
    public string PathName { get; }
    public bool Editable => scratch != null;
    public Playback Player { get; }
    private readonly string? scratch;
    private static string Cache => Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Stage");

    public static async Task Worker(params string[] args)
    {
        Directory.CreateDirectory(Cache);
        var start = new ProcessStartInfo(Path.Combine(AppContext.BaseDirectory, "stage.exe"))
        {
            UseShellExecute = false, CreateNoWindow = true, WorkingDirectory = Cache,
            RedirectStandardOutput = true, RedirectStandardError = true
        };
        foreach (string arg in args) start.ArgumentList.Add(arg);
        using var process = Process.Start(start) ?? throw new InvalidOperationException("Could not start the Stage compiler.");
        var errors = process.StandardError.ReadToEndAsync();
        var output = process.StandardOutput.ReadToEndAsync();
        await process.WaitForExitAsync();
        string report = (await errors + "\n" + await output).Trim();
        if (process.ExitCode != 0) throw new InvalidDataException(report);
    }

    private Document(string path, string? build)
    {
        PathName = path;
        scratch = build;
        Player = new Playback(new Presentation(build ?? path));
    }

    public static async Task<Document> Open(string input)
    {
        string path = Path.GetFullPath(input);
        if (File.Exists(path) && Path.GetFileName(path) is "package.blood" or "manifest.json" or "deck.blood")
            path = Path.GetDirectoryName(path)!;
        string? build = null;
        try
        {
            if (File.Exists(Path.Combine(path, "package.blood")))
            {
                build = Path.Combine(Cache, "Sessions", $"{Guid.NewGuid():N}.stage");
                await Worker("build", path, "--out", build);
            }
            return await Task.Run(() => new Document(path, build));
        }
        catch { Clean(build); throw; }
    }

    private static void Clean(string? dir)
    {
        if (dir == null || !Directory.Exists(dir)) return;
        try { Directory.Delete(dir, true); }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { App.Log(e); }
    }

    public void Dispose()
    {
        Player.Dispose();
        Clean(scratch);
    }
}
