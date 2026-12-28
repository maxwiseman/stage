using System.Security.Cryptography;
using System.Text.Json;

namespace Stage;

// Both a source build and a portable .stage folder enter the player here.
// Only the worker can build source. The player never needs Blood on PATH.
internal sealed class Presentation
{
    private sealed record Asset(string Path, string Sha256);
    private sealed record Manifest(int Format, string Abi, string Name, JsonElement Layout, string[] Models, Asset[] Files);
    private readonly HashSet<string> files = new(StringComparer.Ordinal);
    private readonly Manifest manifest;
    public string Root { get; }
    public string Name => manifest.Name;
    public JsonElement Layout => manifest.Layout;

    public Presentation(string root)
    {
        Root = Path.GetFullPath(root);
        using var stream = File.OpenRead(CheckedPath("manifest.json"));
        manifest = JsonSerializer.Deserialize<Manifest>(stream, JsonSerializerOptions.Web)
            ?? throw new InvalidDataException("Missing presentation manifest.");
        if (manifest.Format != 1 || manifest.Abi != Wire.ABI)
            throw new InvalidDataException("Incompatible presentation. Rebuild it with this version of Stage.");
        if (manifest.Layout.ValueKind != JsonValueKind.Array || manifest.Files is null || manifest.Models is null)
            throw new InvalidDataException("Incomplete presentation manifest.");
        var inventory = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        Inventory(Root, inventory);
        inventory.Remove("manifest.json");
        foreach (var asset in manifest.Files)
        {
            if (!files.Add(asset.Path) || !inventory.Remove(asset.Path))
                throw new InvalidDataException($"Missing or duplicate presentation file {asset.Path}");
            using var data = File.OpenRead(CheckedPath(asset.Path));
            if (!string.Equals(Convert.ToHexString(SHA256.HashData(data)), asset.Sha256, StringComparison.OrdinalIgnoreCase))
                throw new InvalidDataException($"Damaged presentation file {asset.Path}");
        }
        if (inventory.Count != 0 || !Has("deck.wasm") || !Has("deck.layout") ||
            Has("models.sgm") != (manifest.Models.Length > 0))
            throw new InvalidDataException("Incomplete presentation package.");
    }

    private static void Inventory(string folder, HashSet<string> found, string prefix = "")
    {
        foreach (var path in Directory.EnumerateFileSystemEntries(folder))
        {
            var attrs = File.GetAttributes(path);
            if ((attrs & FileAttributes.ReparsePoint) != 0)
                throw new InvalidDataException($"Unexpected link in presentation {path}");
            string name = Path.GetFileName(path);
            if ((attrs & FileAttributes.Directory) != 0) Inventory(path, found, prefix + name + "/");
            else if (!name.StartsWith('.') && !found.Add(prefix + name))
                throw new InvalidDataException($"Duplicate presentation file {name}");
        }
    }

    private string CheckedPath(string relative)
    {
        string path = Root;
        foreach (var part in relative.Split('/'))
        {
            if (part.Length == 0 || part[0] == '.' || part.EndsWith(' ') || part.EndsWith('.') ||
                part.Contains('\\') || part.Contains(':') || part.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0)
                throw new InvalidDataException($"Invalid asset path {relative}");
            path = Path.Combine(path, part);
            if ((File.GetAttributes(path) & FileAttributes.ReparsePoint) != 0)
                throw new InvalidDataException($"Unexpected linked file {relative}");
        }
        return path;
    }

    public bool Has(string name) => files.Contains(name);
    public string FilePath(string name) => Has(name) ? CheckedPath(name) : throw new InvalidDataException($"Missing asset {name}");
    public byte[] Read(string name) => File.ReadAllBytes(FilePath(name));
    public IEnumerable<string> Shaders => files.Where(f => f.StartsWith("gpu/") && f.EndsWith(".wgsl")).Order(StringComparer.Ordinal);

    public int CompatibleBytes(Presentation previous)
    {
        var old = previous.Layout;
        int count = old.GetArrayLength();
        if (count == 0 || count > Layout.GetArrayLength()) return 0;
        for (var i = 0; i < count; i++)
            if (!JsonElement.DeepEquals(old[i], Layout[i])) return 0;
        return old[count - 1][2].GetInt32();
    }
}
