using System;
using System.Collections.Generic;
using System.IO;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Playhub.Shared;

// Eternal Core: where the Plugin Store catalog and the "On this day" feed and photos are served from. The data is
// CoreContentSources.json (embedded as a resource); the Decky plugin's frontend imports the same file and its backend
// reads a byte-identical copy (quick_settings/content_sources.json). See docs/eternal/ARCHITECTURE-NOTES.md, section 2.
// The fork's copy is always asked first; upstream's copy only while the fork's is missing (HTTP 404).
public sealed record CoreContentUrls(
    string PluginCatalog,
    string UpstreamPluginCatalog,
    string OnThisDay,
    string UpstreamOnThisDay,
    string OnThisDayImageBase,
    string ForkOwner,
    string UpstreamOwner);

public static class CoreContentSources
{
    public const string ResourceName = "Playhub.CoreContentSources.json";
    private const string RawHost = "https://raw.githubusercontent.com/";
    private static readonly Regex Slug = new(@"^[A-Za-z0-9_.-]{1,100}/[A-Za-z0-9_.-]{1,100}\z", RegexOptions.CultureInvariant);
    private static readonly Regex Ref = new(@"^[A-Za-z0-9_.-]{1,100}\z", RegexOptions.CultureInvariant);
    private static readonly Regex Commit = new(@"^[0-9a-f]{40}\z", RegexOptions.CultureInvariant);
    private static readonly Regex FilePath = new(@"^[a-z0-9_-]+(?:/[a-z0-9_-][a-z0-9_.-]*)*\.json\z", RegexOptions.CultureInvariant);
    private static readonly Regex FolderPath = new(@"^[a-z0-9_-]+(?:/[a-z0-9_-][a-z0-9_.-]*)*/\z", RegexOptions.CultureInvariant);
    private static readonly Lazy<CoreContentUrls> Bundled = new(LoadBundled);

    // A missing or malformed resource is a build error, never a silent fall back to upstream.
    public static CoreContentUrls Urls => Bundled.Value;

    // Owners whose own plugins may carry catalogSource "playhub": the fork (Core's own catalog) and upstream.
    public static bool IsCatalogOwner(string owner) =>
        owner.Equals(Urls.ForkOwner, StringComparison.OrdinalIgnoreCase) ||
        owner.Equals(Urls.UpstreamOwner, StringComparison.OrdinalIgnoreCase);

    private static CoreContentUrls LoadBundled()
    {
        using var stream = typeof(CoreContentSources).Assembly.GetManifestResourceStream(ResourceName)
            ?? throw new InvalidOperationException($"Embedded resource {ResourceName} is missing.");
        using var buffer = new MemoryStream();
        stream.CopyTo(buffer);
        return Parse(buffer.ToArray());
    }

    public static CoreContentUrls Parse(byte[] json)
    {
        try
        {
            using var document = JsonDocument.Parse(json);
            var root = document.RootElement;
            if (root.GetProperty("schemaVersion").GetInt32() != 1 || root.GetProperty("host").GetString() != RawHost)
                throw new InvalidDataException("Unsupported content sources.");
            var (fork, forkRef) = Side(root.GetProperty("fork"));
            var (upstream, upstreamRef) = Side(root.GetProperty("upstream"));
            var catalog = Match(root.GetProperty("pluginCatalog").GetString(), FilePath);
            var onThisDay = Match(root.GetProperty("onThisDay").GetString(), FilePath);
            var images = root.GetProperty("onThisDayImages");
            var imagePath = Match(images.GetProperty("path").GetString(), FolderPath);
            var commit = Match(images.GetProperty("commit").GetString(), Commit);
            string Raw(string repository, string reference, string path) => $"{RawHost}{repository}/{reference}/{path}";
            return new CoreContentUrls(
                Raw(fork, forkRef, catalog), Raw(upstream, upstreamRef, catalog),
                Raw(fork, forkRef, onThisDay), Raw(upstream, upstreamRef, onThisDay),
                Raw(fork, commit, imagePath), fork.Split('/')[0], upstream.Split('/')[0]);
        }
        catch (Exception ex) when (ex is JsonException or KeyNotFoundException or InvalidOperationException or FormatException)
        {
            throw new InvalidDataException("Invalid content sources.", ex);
        }
    }

    private static (string Repository, string Ref) Side(JsonElement side) =>
        (Match(side.GetProperty("repository").GetString(), Slug), Match(side.GetProperty("ref").GetString(), Ref));

    private static string Match(string? value, Regex pattern) =>
        value is not null && pattern.IsMatch(value) ? value : throw new InvalidDataException("Invalid content sources.");
}
