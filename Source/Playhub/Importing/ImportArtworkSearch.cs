using System.Text.Json.Nodes;

namespace Playhub.Importing;

public sealed record ImportArtworkResult(string Url, string Preview, int Width, int Height,
    string? Provider = null, string? AuthorName = null, string? AuthorSteamId = null);

/// <summary>Calls the installed Artworks provider contract; contains no provider scraping implementation.</summary>
internal static class ImportArtworkSearch
{
    // Mark IV (3.4.2): the artwork plugin is Armory (Vonn's fork, folder eternal-armory, Decky name "Armory"); the old
    // Playhub Artworks still answers the same contract where Armory is not installed. The installed one is asked first
    // (ProviderPlugins), then the other.
    internal const string ArmoryPlugin = "Armory";
    internal const string ArmoryFolder = "eternal-armory";
    internal const string LegacyPlugin = "Playhub Artworks";

    // The plugin names to ask, in order: Armory first unless only the old plugin is installed in `pluginsPath`.
    internal static IReadOnlyList<string> ProviderPlugins(string? pluginsPath = null)
    {
        static string? Name(string folder)
        {
            try
            {
                var manifest = Path.Combine(folder, "plugin.json");
                if (!File.Exists(manifest) || new FileInfo(manifest).Length > 256 * 1024) return null;
                return JsonNode.Parse(File.ReadAllText(manifest))?["name"]?.GetValue<string>();
            }
            catch (Exception error) when (error is IOException or UnauthorizedAccessException or System.Text.Json.JsonException or InvalidOperationException) { return null; }
        }
        try
        {
            if (string.IsNullOrWhiteSpace(pluginsPath) || !Directory.Exists(pluginsPath)) return new[] { ArmoryPlugin, LegacyPlugin };
            var names = Directory.EnumerateDirectories(pluginsPath).Select(folder => (Folder: Path.GetFileName(folder), Name: Name(folder))).ToList();
            var armory = names.Any(item => item.Name == ArmoryPlugin || (item.Folder.Equals(ArmoryFolder, StringComparison.OrdinalIgnoreCase) && item.Name is null));
            var legacy = names.Any(item => item.Name == LegacyPlugin);
            return !armory && legacy ? new[] { LegacyPlugin, ArmoryPlugin } : new[] { ArmoryPlugin, LegacyPlugin };
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException) { return new[] { ArmoryPlugin, LegacyPlugin }; }
    }

    internal static string AssetType(string category) => category switch
    {
        "cover" => "grid_p", "banner" => "grid_l", "hero" => "hero", "logo" => "logo", "icon" => "icon",
        _ => throw new ArgumentException("Unknown artwork category.", nameof(category))
    };
    public static async Task<IReadOnlyList<ImportArtworkResult>> SearchAsync(
        Func<string, string, JsonArray, CancellationToken, Task<JsonNode?>> call,
        string provider, string title, string category, bool squareCover, CancellationToken ct, IReadOnlyList<string>? plugins = null)
    {
        if (!new[] { "playstation", "nintendo", "xbox", "igdb", "alphacoders", "iidb", "ign" }.Contains(provider)) throw new ArgumentException("Unknown provider.");
        ct.ThrowIfCancellationRequested();
        plugins ??= ProviderPlugins();
        JsonNode? response = null;
        for (var i = 0; i < plugins.Count; i++)
        {
            try
            {
                response = await call(plugins[i], "search_provider_assets",
                    new JsonArray(provider, title, AssetType(category), category == "cover" && squareCover, 24, "standard", new JsonArray(), "all", "", ""), ct);
                break;
            }
            // That plugin is not installed or did not answer: the next one is asked; the last one's failure stands.
            catch (Exception) when (!ct.IsCancellationRequested && i < plugins.Count - 1) { }
        }
        ct.ThrowIfCancellationRequested();
        var results = new List<ImportArtworkResult>();
        foreach (var item in (response as JsonArray ?? new()).OfType<JsonObject>())
        {
            var url = item["url"]?.GetValue<string>();
            if (!Uri.TryCreate(url, UriKind.Absolute, out var uri) || uri.Scheme != "https") continue;
            var thumb = item["thumb"]?.GetValue<string>();
            if (!Uri.TryCreate(thumb, UriKind.Absolute, out var preview) || preview.Scheme != "https") thumb = url;
            results.Add(new(url!, thumb!, item["width"]?.GetValue<int>() ?? 0, item["height"]?.GetValue<int>() ?? 0));
        }
        return results;
    }
}
