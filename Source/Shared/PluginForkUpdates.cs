using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;

namespace Playhub.Shared;

// Eternal Core 3.4.2 (Mark IV, "everything updates from inside Core"; docs/eternal/PLUGIN-UPDATES.md): Core updates the
// user's own plugin forks from their own repositories' GitHub releases.
//
// The contract every fork's release follows (and nothing else is accepted):
// - a published release (not a draft, not a prerelease) that GitHub answers as releases/latest; tag vX.Y.Z (numeric);
// - asset <ReleaseAsset>-<X.Y.Z>.zip holding exactly one top folder, the fork's Folder, with plugin.json naming the
//   fork's PluginName (and Decky's own required fields: author, flags);
// - asset <zip>.sha256 next to it: the zip's SHA-256 in hex (optionally followed by the zip's name).
// A repository without such a release is "no release yet", never an error.
//
// The check follows PlayhubUpdateService: no token, GitHub's API without authentication, a cache shared by the desktop
// app and the agent (one request per fork every CheckInterval at most, an ETag so an unchanged answer costs nothing, and
// no request at all while GitHub says the rate limit is used up). The download is checked against the .sha256 file
// (and GitHub's own digest of the asset when it gives one), its size and its layout before anything installs it.
// 3.4.5: Notes is the release's body as plain text (ReleaseNotes), for "What's new" on the Updates page; older caches
// without it read as null.
public sealed record ForkRelease(string Version, string Tag, string ZipName, string ZipUrl, long ZipSize, string ShaUrl, string? Digest,
    string PageUrl, string PublishedAt, string? Notes = null);

// One fork as Core shows it. State: "not-installed", "no-release" (none published yet, or none that follows the
// contract), "unknown" (not checked yet, or GitHub could not be reached: shown as not checked, never as an error),
// "up-to-date", "update".
public sealed record ForkUpdateStatus(ProtectedPluginFork Fork, ProtectedForkInstall? Installed, string State, ForkRelease? Release,
    string? CheckedAt)
{
    // The installed copy lives in one of the fork's old folders (romm-dock): the release installs the renamed one.
    public bool Moves => Installed is not null && !Path.GetFileName(Installed.Folder).Equals(Fork.Folder, StringComparison.OrdinalIgnoreCase);
}

public sealed record ForkDownload(string Path, string Sha256, ForkRelease Release);

public sealed class ForkUpdateException(string code, string message) : Exception(message)
{
    // "no-release", "offline", "sha256-missing", "sha256-mismatch", "digest-mismatch", "too-large", "layout", "not-installed".
    public string Code { get; } = code;
}

public static class ForkVersion
{
    private static readonly Regex Tag = new(@"^v(?<version>(?:0|[1-9]\d{0,8})\.(?:0|[1-9]\d{0,8})\.(?:0|[1-9]\d{0,8}))$", RegexOptions.CultureInvariant);

    // "v1.2.0" -> "1.2.0"; anything else (no v, a prerelease, four parts) -> null.
    public static string? FromTag(string? tag)
    {
        var match = Tag.Match(tag ?? "");
        return match.Success ? match.Groups["version"].Value : null;
    }

    // SemVer precedence over what installed forks carry: "0.33.0-win.17" < "0.33.0" < "0.33.1"; "1.21.32-anygame.57" <
    // "1.21.32". Numeric parts compare as numbers (missing ones are 0); a prerelease is lower than its release;
    // prerelease identifiers compare numerically when both are numbers, else ordinally. A text that is not a version
    // compares lowest.
    public static int Compare(string? left, string? right)
    {
        var a = Parse(left);
        var b = Parse(right);
        if (a is null || b is null) return a is null ? (b is null ? 0 : -1) : 1;
        for (var i = 0; i < 4; i++)
        {
            var x = i < a.Value.Core.Length ? a.Value.Core[i] : 0;
            var y = i < b.Value.Core.Length ? b.Value.Core[i] : 0;
            if (x != y) return x.CompareTo(y);
        }
        if (a.Value.Pre.Length == 0 || b.Value.Pre.Length == 0) return b.Value.Pre.Length.CompareTo(a.Value.Pre.Length) switch { 0 => 0, var c => c > 0 ? 1 : -1 };
        for (var i = 0; i < Math.Min(a.Value.Pre.Length, b.Value.Pre.Length); i++)
        {
            var p = a.Value.Pre[i];
            var q = b.Value.Pre[i];
            var numeric = long.TryParse(p, NumberStyles.None, CultureInfo.InvariantCulture, out var pn);
            var otherNumeric = long.TryParse(q, NumberStyles.None, CultureInfo.InvariantCulture, out var qn);
            var result = numeric && otherNumeric ? pn.CompareTo(qn) : numeric ? -1 : otherNumeric ? 1 : string.CompareOrdinal(p, q);
            if (result != 0) return Math.Sign(result);
        }
        return a.Value.Pre.Length.CompareTo(b.Value.Pre.Length);
    }

    // The numeric part only ("0.33.0-win.17" and "0.33.0" are the same base).
    public static int CompareCore(string? left, string? right) => Compare(CoreOf(left), CoreOf(right));

    private static string? CoreOf(string? value)
    {
        var parsed = Parse(value);
        return parsed is null ? null : string.Join('.', parsed.Value.Core);
    }

    private static (long[] Core, string[] Pre)? Parse(string? value)
    {
        var text = (value ?? "").Trim();
        if (text.StartsWith('v') || text.StartsWith('V')) text = text[1..];
        var plus = text.IndexOf('+');
        if (plus >= 0) text = text[..plus];
        var dash = text.IndexOf('-');
        var core = dash >= 0 ? text[..dash] : text;
        var pre = dash >= 0 ? text[(dash + 1)..] : "";
        var parts = core.Split('.');
        if (parts.Length is < 1 or > 4 || parts.Any(part => part.Length is 0 or > 9 || !part.All(char.IsAsciiDigit))) return null;
        return (parts.Select(part => long.Parse(part, CultureInfo.InvariantCulture)).ToArray(),
            pre.Length == 0 ? Array.Empty<string>() : pre.Split('.', StringSplitOptions.RemoveEmptyEntries));
    }
}

public static class PluginForkUpdates
{
    public const string CacheFileName = "plugin-fork-updates.json";
    public const string DownloadFolderName = "plugin-updates";
    public const long MaxZipBytes = 512L * 1024 * 1024;
    public const long MaxUnpackedBytes = 2L * 1024 * 1024 * 1024;
    public const int MaxEntries = 50_000;
    // 3.4.4 (3.4.3 tour): six hours left releases published that afternoon unseen until night; a 304 costs no quota.
    // 3.4.17 (tour 3.4.16 U6: The Collector 0.34.4, published 20 minutes before the tour, read "Up to date"): an hour was
    // still too long; five forks every 15 minutes stay far inside GitHub's 60 requests an hour, and the Updates page asks
    // again (ForcedInterval) when it opens.
    public static readonly TimeSpan CheckInterval = TimeSpan.FromMinutes(15);
    // "Check now" asks again at most this often per fork.
    public static readonly TimeSpan ForcedInterval = TimeSpan.FromMinutes(2);
    public static readonly TimeSpan RateLimitFallback = TimeSpan.FromHours(1);

    public static string DefaultCachePath() =>
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "GamingMode", CacheFileName);

    public static string DefaultDownloadFolder() =>
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "GamingMode", DownloadFolderName);

    public static string DefaultPluginsFolder() =>
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), "homebrew", "plugins");

    // ---------- the release ----------

    // Parses GitHub's releases/latest answer for `fork`. Null (with the reason) when it does not follow the contract.
    public static ForkRelease? ParseRelease(string json, ProtectedPluginFork fork, out string reason)
    {
        reason = "";
        try
        {
            using var document = JsonDocument.Parse(json);
            var root = document.RootElement;
            if (root.ValueKind != JsonValueKind.Object) { reason = "not a release"; return null; }
            if (Bool(root, "draft") || Bool(root, "prerelease")) { reason = "draft or prerelease"; return null; }
            var tag = Text(root, "tag_name");
            var version = ForkVersion.FromTag(tag);
            if (version is null) { reason = $"tag {tag} is not vX.Y.Z"; return null; }
            var zipName = $"{fork.ReleaseAsset}-{version}.zip";
            var shaName = zipName + ".sha256";
            JsonElement? zip = null, sha = null;
            if (root.TryGetProperty("assets", out var assets) && assets.ValueKind == JsonValueKind.Array)
                foreach (var asset in assets.EnumerateArray())
                {
                    var name = Text(asset, "name");
                    if (string.Equals(name, zipName, StringComparison.Ordinal)) zip = asset;
                    else if (string.Equals(name, shaName, StringComparison.Ordinal)) sha = asset;
                }
            if (zip is null) { reason = $"no asset {zipName}"; return null; }
            if (sha is null) { reason = $"no asset {shaName}"; return null; }
            var zipUrl = Text(zip.Value, "browser_download_url");
            var shaUrl = Text(sha.Value, "browser_download_url");
            if (!IsReleaseDownload(zipUrl, fork, tag!, zipName) || !IsReleaseDownload(shaUrl, fork, tag!, shaName))
            {
                reason = "asset URL is not this repository's release download"; return null;
            }
            var size = zip.Value.TryGetProperty("size", out var bytes) && bytes.TryGetInt64(out var value) ? value : 0;
            if (size > MaxZipBytes) { reason = "zip too large"; return null; }
            var digest = NormalizeDigest(Text(zip.Value, "digest"));
            var page = Text(root, "html_url");
            return new ForkRelease(version, tag!, zipName, zipUrl, size, shaUrl, digest,
                IsGithubUrl(page) ? page : $"https://github.com/{fork.Repository}/releases/tag/{tag}", Text(root, "published_at"), ReleaseNotes(Text(root, "body")));
        }
        catch (JsonException) { reason = "not JSON"; return null; }
    }

    public const int MaxNotes = 4000;

    // 3.4.5: a release body for the TV: plain text (Markdown headings, emphasis, links and HTML tags reduced to their
    // words), no control characters but line breaks, at most three blank lines in a row, at most MaxNotes characters.
    public static string? ReleaseNotes(string? body)
    {
        if (string.IsNullOrWhiteSpace(body)) return null;
        string text = body.Replace("\r\n", "\n").Replace('\r', '\n');
        text = System.Text.RegularExpressions.Regex.Replace(text, @"<!--.*?-->", "", System.Text.RegularExpressions.RegexOptions.Singleline);
        text = System.Text.RegularExpressions.Regex.Replace(text, @"<[^>\n]{1,200}>", "");
        text = System.Text.RegularExpressions.Regex.Replace(text, @"!\[([^\]]*)\]\([^)]*\)", "$1");
        text = System.Text.RegularExpressions.Regex.Replace(text, @"\[([^\]]+)\]\([^)]*\)", "$1");
        text = System.Text.RegularExpressions.Regex.Replace(text, @"(?m)^\s{0,3}#{1,6}\s*", "");
        text = System.Text.RegularExpressions.Regex.Replace(text, @"(\*\*|__|`)", "");
        text = System.Text.RegularExpressions.Regex.Replace(text, @"[\u0000-\u0008\u000b-\u001f\u007f]", "");
        text = System.Text.RegularExpressions.Regex.Replace(text, @"\n{4,}", "\n\n\n").Trim();
        if (text.Length == 0) return null;
        return text.Length <= MaxNotes ? text : text[..(MaxNotes - 1)].TrimEnd() + "…";
    }

    // https://github.com/<repo or alias>/releases/download/<tag>/<name>, nothing else.
    public static bool IsReleaseDownload(string url, ProtectedPluginFork fork, string tag, string name)
    {
        if (!Uri.TryCreate(url, UriKind.Absolute, out var uri) || uri.Scheme != Uri.UriSchemeHttps ||
            !string.Equals(uri.Host, "github.com", StringComparison.OrdinalIgnoreCase) || !uri.IsDefaultPort ||
            uri.UserInfo.Length > 0 || uri.Query.Length > 0 || uri.Fragment.Length > 0) return false;
        var path = Uri.UnescapeDataString(uri.AbsolutePath);
        return fork.Repositories.Any(repository =>
            string.Equals(path, $"/{repository}/releases/download/{tag}/{name}", StringComparison.OrdinalIgnoreCase));
    }

    private static bool IsGithubUrl(string url) =>
        Uri.TryCreate(url, UriKind.Absolute, out var uri) && uri.Scheme == Uri.UriSchemeHttps &&
        string.Equals(uri.Host, "github.com", StringComparison.OrdinalIgnoreCase);

    // The .sha256 file: the first token must be 64 hex digits; a second token, when present, must be the zip's name
    // (sha256sum's "<hash>  <name>" or "<hash> *<name>"). Null when it is not.
    public static string? ParseSha256File(string? text, string zipName)
    {
        var tokens = (text ?? "").Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries);
        if (tokens.Length is 0 or > 2) return null;
        var hash = tokens[0].ToLowerInvariant();
        if (hash.Length != 64 || !hash.All(Uri.IsHexDigit)) return null;
        if (tokens.Length == 2 && !string.Equals(tokens[1].TrimStart('*'), zipName, StringComparison.Ordinal)) return null;
        return hash;
    }

    public static string? NormalizeDigest(string? digest)
    {
        if (string.IsNullOrWhiteSpace(digest)) return null;
        var value = digest.Trim();
        if (!value.StartsWith("sha256:", StringComparison.OrdinalIgnoreCase)) return null;
        value = value[7..].ToLowerInvariant();
        return value.Length == 64 && value.All(Uri.IsHexDigit) ? value : null;
    }

    // ---------- the zip ----------

    // Null when `zip` is a plugin ZIP of `fork` as the contract says; otherwise what is wrong. Read only, nothing extracted.
    public static string? CheckLayout(Stream zip, ProtectedPluginFork fork)
    {
        try
        {
            using var archive = new ZipArchive(zip, ZipArchiveMode.Read, leaveOpen: true);
            if (archive.Entries.Count == 0) return "empty zip";
            if (archive.Entries.Count > MaxEntries) return "too many entries";
            long unpacked = 0;
            ZipArchiveEntry? manifest = null;
            var tops = new HashSet<string>(StringComparer.Ordinal);
            foreach (var entry in archive.Entries)
            {
                var name = entry.FullName.Replace('\\', '/');
                if (name.StartsWith('/') || (name.Length > 1 && name[1] == ':')) return $"absolute path {entry.FullName}";
                var parts = name.Split('/', StringSplitOptions.RemoveEmptyEntries);
                if (parts.Any(part => part is "." or "..")) return $"path escapes the folder: {entry.FullName}";
                if (parts.Length == 0) continue;
                if (parts.Length == 1 && !name.EndsWith('/')) return $"file outside the plugin folder: {entry.FullName}";
                tops.Add(parts[0]);
                unpacked += Math.Max(0, entry.Length);
                if (unpacked > MaxUnpackedBytes) return "too large when unpacked";
                if (parts.Length == 2 && parts[1] == "plugin.json" && !name.EndsWith('/')) manifest = entry;
            }
            if (tops.Count != 1) return $"expected one top folder {fork.Folder}, found {string.Join(", ", tops.OrderBy(top => top, StringComparer.Ordinal))}";
            if (!string.Equals(tops.Single(), fork.Folder, StringComparison.Ordinal)) return $"top folder is {tops.Single()}, expected {fork.Folder}";
            if (manifest is null) return "no plugin.json in the plugin folder";
            if (manifest.Length > 256 * 1024) return "plugin.json too large";
            using var stream = manifest.Open();
            using var buffer = new MemoryStream();
            stream.CopyTo(buffer);
            var bytes = buffer.ToArray();
            var json = bytes.Length >= 3 && bytes[0] == 0xEF && bytes[1] == 0xBB && bytes[2] == 0xBF ? bytes.AsMemory(3) : bytes;
            using var document = JsonDocument.Parse(json);
            var root = document.RootElement;
            if (root.ValueKind != JsonValueKind.Object) return "plugin.json is not an object";
            if (!string.Equals(Text(root, "name"), fork.PluginName, StringComparison.Ordinal)) return $"plugin.json names {Text(root, "name")}, expected {fork.PluginName}";
            if (!root.TryGetProperty("author", out var author) || author.ValueKind != JsonValueKind.String) return "plugin.json has no author";
            if (!root.TryGetProperty("flags", out var flags) || flags.ValueKind != JsonValueKind.Array) return "plugin.json has no flags list";
            return null;
        }
        catch (InvalidDataException error) { return "not a zip: " + error.Message; }
        catch (JsonException) { return "plugin.json is not JSON"; }
    }

    // ---------- the decision ----------

    // The copy Core updates: the one in the fork's own folder when there is one, else its only (old) install.
    public static ProtectedForkInstall? CurrentInstall(ProtectedPluginFork fork, IEnumerable<ProtectedForkInstall> installs)
    {
        var mine = installs.Where(install => install.Fork.Id == fork.Id).ToList();
        return mine.FirstOrDefault(install => Path.GetFileName(install.Folder).Equals(fork.Folder, StringComparison.OrdinalIgnoreCase))
            ?? mine.OrderBy(install => Array.FindIndex(fork.LegacyFolders.ToArray(), folder => folder.Equals(Path.GetFileName(install.Folder), StringComparison.OrdinalIgnoreCase)) switch { -1 => int.MaxValue, var i => i })
                .ThenBy(install => install.Folder, StringComparer.OrdinalIgnoreCase).FirstOrDefault();
    }

    public static string Decide(ProtectedPluginFork fork, ProtectedForkInstall? installed, ForkCheck? check)
    {
        if (installed is null) return "not-installed";
        if (check is null || check.State == "unknown") return "unknown";
        if (check.State == "no-release" || check.Release is null) return "no-release";
        var moves = !Path.GetFileName(installed.Folder).Equals(fork.Folder, StringComparison.OrdinalIgnoreCase);
        // An old install (romm-dock) moves to the fork's own folder with any release at least as new as its base.
        if (moves) return ForkVersion.CompareCore(check.Release.Version, installed.Version) >= 0 ? "update" : "up-to-date";
        return ForkVersion.Compare(check.Release.Version, installed.Version) > 0 ? "update" : "up-to-date";
    }

    public static IReadOnlyList<ForkUpdateStatus> Statuses(IReadOnlyList<ProtectedPluginFork> forks, IReadOnlyList<ProtectedForkInstall> installs, ForkCheckCache cache) =>
        forks.Where(fork => fork.HasReleaseChannel).Select(fork =>
        {
            var installed = CurrentInstall(fork, installs);
            var check = cache.Entries.GetValueOrDefault(fork.Id);
            if (check is not null && !string.Equals(check.Repository, fork.Repository, StringComparison.OrdinalIgnoreCase)) check = null;
            return new ForkUpdateStatus(fork, installed, Decide(fork, installed, check), check?.Release, check?.CheckedAt);
        }).ToList();

    // ---------- the cache ----------

    public static ForkCheckCache LoadCache(string path)
    {
        try
        {
            var info = new FileInfo(path);
            if (!info.Exists || info.Length > 1024 * 1024) return new ForkCheckCache();
            using var stream = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
            return JsonSerializer.Deserialize<ForkCheckCache>(stream, Json) ?? new ForkCheckCache();
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException or JsonException or NotSupportedException)
        {
            return new ForkCheckCache();
        }
    }

    public static void SaveCache(string path, ForkCheckCache cache)
    {
        try
        {
            Directory.CreateDirectory(Path.GetDirectoryName(path)!);
            var temporary = path + "." + Guid.NewGuid().ToString("N") + ".tmp";
            File.WriteAllText(temporary, JsonSerializer.Serialize(cache, Json), new UTF8Encoding(false));
            File.Move(temporary, path, overwrite: true);
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException) { }
    }

    internal static readonly JsonSerializerOptions Json = new() { WriteIndented = true, PropertyNamingPolicy = JsonNamingPolicy.CamelCase };

    // Whether `fork` is due for a request now.
    public static bool Due(ForkCheckCache cache, ProtectedPluginFork fork, DateTimeOffset now, bool force)
    {
        if (ParseTime(cache.RateLimitedUntil) is { } until && until > now) return false;
        var check = cache.Entries.GetValueOrDefault(fork.Id);
        if (check is null || !string.Equals(check.Repository, fork.Repository, StringComparison.OrdinalIgnoreCase)) return true;
        if (ParseTime(check.CheckedAt) is not { } at || at > now) return true;
        return now - at >= (force ? ForcedInterval : CheckInterval);
    }

    internal static DateTimeOffset? ParseTime(string? value) =>
        DateTimeOffset.TryParse(value, CultureInfo.InvariantCulture, DateTimeStyles.RoundtripKind, out var time) ? time : null;

    internal static string Stamp(DateTimeOffset time) => time.ToUniversalTime().ToString("o", CultureInfo.InvariantCulture);

    private static string Text(JsonElement element, string property) =>
        element.ValueKind == JsonValueKind.Object && element.TryGetProperty(property, out var value) && value.ValueKind == JsonValueKind.String
            ? value.GetString() ?? "" : "";

    private static bool Bool(JsonElement element, string property) =>
        element.TryGetProperty(property, out var value) && value.ValueKind == JsonValueKind.True;
}

public sealed class ForkCheckCache
{
    public int Format { get; set; } = 1;
    // Set from GitHub's rate-limit answer: no request to the API before this time.
    public string? RateLimitedUntil { get; set; }
    public Dictionary<string, ForkCheck> Entries { get; set; } = new(StringComparer.OrdinalIgnoreCase);
}

// State: "available" (Release set), "no-release", "unknown" (never answered). Reason: why no release counts (logs).
public sealed record ForkCheck(string Repository, string State, string CheckedAt, ForkRelease? Release, string? ETag, string? Reason);

// The network half: one instance per process (the app's catalogue, the agent's endpoints).
public sealed class PluginForkUpdateChecker
{
    private readonly HttpClient _http;
    private readonly string _cachePath;
    private readonly Func<DateTimeOffset> _now;
    private readonly Action<string>? _log;
    private readonly SemaphoreSlim _gate = new(1, 1);

    public PluginForkUpdateChecker(HttpMessageHandler? handler = null, string? cachePath = null, Func<DateTimeOffset>? now = null, Action<string>? log = null)
    {
        _http = handler is null ? new HttpClient() : new HttpClient(handler, disposeHandler: false);
        _http.Timeout = Timeout.InfiniteTimeSpan;
        _http.DefaultRequestHeaders.UserAgent.ParseAdd("Core-PluginUpdates/1.0");
        _cachePath = cachePath ?? PluginForkUpdates.DefaultCachePath();
        _now = now ?? (() => DateTimeOffset.UtcNow);
        _log = log;
    }

    public string CachePath => _cachePath;

    // What is known now, without any request.
    public IReadOnlyList<ForkUpdateStatus> Status(string pluginsPath, IReadOnlyList<ProtectedPluginFork>? forks = null)
    {
        forks ??= PluginForkProtection.Forks;
        return PluginForkUpdates.Statuses(forks, PluginForkProtection.FindInstalled(pluginsPath, forks), PluginForkUpdates.LoadCache(_cachePath));
    }

    // Asks GitHub about every installed fork that is due (CheckInterval; `force`: ForcedInterval), then answers Status.
    public async Task<IReadOnlyList<ForkUpdateStatus>> RefreshAsync(string pluginsPath, bool force = false,
        IReadOnlyList<ProtectedPluginFork>? forks = null, CancellationToken cancellationToken = default)
    {
        forks ??= PluginForkProtection.Forks;
        await _gate.WaitAsync(cancellationToken).ConfigureAwait(false);
        try
        {
            var installs = PluginForkProtection.FindInstalled(pluginsPath, forks);
            var cache = PluginForkUpdates.LoadCache(_cachePath);
            var changed = false;
            foreach (var fork in forks.Where(fork => fork.HasReleaseChannel && PluginForkUpdates.CurrentInstall(fork, installs) is not null))
            {
                if (!PluginForkUpdates.Due(cache, fork, _now(), force)) continue;
                var previous = cache.Entries.GetValueOrDefault(fork.Id);
                if (previous is not null && !string.Equals(previous.Repository, fork.Repository, StringComparison.OrdinalIgnoreCase)) previous = null;
                var answer = await AskAsync(fork, previous, cache, cancellationToken).ConfigureAwait(false);
                changed = true;
                if (answer is not null) cache.Entries[fork.Id] = answer;
                if (PluginForkUpdates.ParseTime(cache.RateLimitedUntil) is { } until && until > _now()) break;
            }
            if (changed) PluginForkUpdates.SaveCache(_cachePath, cache);
            return PluginForkUpdates.Statuses(forks, installs, cache);
        }
        finally { _gate.Release(); }
    }

    // One request. Null keeps what was known (the network failed); a rate limit is written into `cache`.
    private async Task<ForkCheck?> AskAsync(ProtectedPluginFork fork, ForkCheck? previous, ForkCheckCache cache, CancellationToken cancellationToken)
    {
        var now = PluginForkUpdates.Stamp(_now());
        try
        {
            using var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
            timeout.CancelAfter(TimeSpan.FromSeconds(10));
            using var request = new HttpRequestMessage(HttpMethod.Get, $"https://api.github.com/repos/{fork.Repository}/releases/latest");
            request.Headers.Accept.ParseAdd("application/vnd.github+json");
            if (previous?.ETag is { Length: > 0 } etag && previous.State != "unknown")
                request.Headers.TryAddWithoutValidation("If-None-Match", etag);
            using var response = await _http.SendAsync(request, HttpCompletionOption.ResponseContentRead, timeout.Token).ConfigureAwait(false);
            if (response.StatusCode == HttpStatusCode.NotModified && previous is not null)
                return previous with { CheckedAt = now };
            if (response.StatusCode == HttpStatusCode.NotFound)
            {
                _log?.Invoke($"Plugin updates: {fork.DisplayName} ({fork.Repository}) has no published release yet.");
                return new ForkCheck(fork.Repository, "no-release", now, null, null, "no published release");
            }
            if (response.StatusCode is HttpStatusCode.Forbidden or HttpStatusCode.TooManyRequests)
            {
                var until = RateLimitReset(response) ?? _now().Add(PluginForkUpdates.RateLimitFallback);
                cache.RateLimitedUntil = PluginForkUpdates.Stamp(until);
                _log?.Invoke($"Plugin updates: GitHub's rate limit is used up; no request before {cache.RateLimitedUntil}.");
                return null;
            }
            if (!response.IsSuccessStatusCode)
            {
                _log?.Invoke($"Plugin updates: {fork.Repository} answered {(int)response.StatusCode}; kept what was known.");
                return null;
            }
            var body = await response.Content.ReadAsStringAsync(timeout.Token).ConfigureAwait(false);
            var release = PluginForkUpdates.ParseRelease(body, fork, out var reason);
            var tag = response.Headers.ETag?.ToString();
            if (release is null)
            {
                _log?.Invoke($"Plugin updates: {fork.DisplayName}'s latest release does not follow the contract ({reason}); shown as no release yet.");
                return new ForkCheck(fork.Repository, "no-release", now, null, tag, reason);
            }
            return new ForkCheck(fork.Repository, "available", now, release, tag, null);
        }
        catch (Exception error) when (error is HttpRequestException or TaskCanceledException or OperationCanceledException or IOException)
        {
            if (cancellationToken.IsCancellationRequested) throw;
            _log?.Invoke($"Plugin updates: GitHub could not be reached for {fork.Repository} ({error.GetType().Name}); kept what was known.");
            return null;
        }
    }

    private DateTimeOffset? RateLimitReset(HttpResponseMessage response)
    {
        if (response.Headers.RetryAfter?.Delta is { } delta) return _now().Add(delta);
        if (response.Headers.RetryAfter?.Date is { } date) return date;
        var remaining = response.Headers.TryGetValues("X-RateLimit-Remaining", out var values) ? values.FirstOrDefault() : null;
        var reset = response.Headers.TryGetValues("X-RateLimit-Reset", out var resets) ? resets.FirstOrDefault() : null;
        if (remaining == "0" && long.TryParse(reset, NumberStyles.None, CultureInfo.InvariantCulture, out var epoch))
            return DateTimeOffset.FromUnixTimeSeconds(epoch);
        return response.StatusCode == HttpStatusCode.TooManyRequests || remaining == "0" ? null : _now().AddMinutes(10);
    }

    // Downloads the release's zip into `folder`, checked against its .sha256 (and GitHub's digest when present), size
    // and layout. A file already there with the right hash is used as it is. Throws ForkUpdateException.
    public async Task<ForkDownload> DownloadAsync(ProtectedPluginFork fork, ForkRelease release, string? folder = null,
        CancellationToken cancellationToken = default)
    {
        folder ??= PluginForkUpdates.DefaultDownloadFolder();
        if (!fork.HasReleaseChannel) throw new ForkUpdateException("no-release", $"{fork.DisplayName} has no release channel.");
        if (!PluginForkUpdates.IsReleaseDownload(release.ZipUrl, fork, release.Tag, release.ZipName) ||
            !PluginForkUpdates.IsReleaseDownload(release.ShaUrl, fork, release.Tag, release.ZipName + ".sha256"))
            throw new ForkUpdateException("no-release", "The release's assets are not this repository's.");
        string expected;
        try
        {
            using var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
            timeout.CancelAfter(TimeSpan.FromSeconds(20));
            using var response = await _http.GetAsync(release.ShaUrl, HttpCompletionOption.ResponseHeadersRead, timeout.Token).ConfigureAwait(false);
            if (!response.IsSuccessStatusCode) throw new ForkUpdateException("sha256-missing", $"The .sha256 file answered {(int)response.StatusCode}.");
            var bytes = await ReadAtMostAsync(response.Content, 4096, timeout.Token).ConfigureAwait(false);
            expected = PluginForkUpdates.ParseSha256File(Encoding.UTF8.GetString(bytes), release.ZipName)
                ?? throw new ForkUpdateException("sha256-missing", "The .sha256 file does not hold the zip's SHA-256.");
        }
        catch (Exception error) when (error is HttpRequestException or TaskCanceledException or IOException)
        {
            throw new ForkUpdateException("offline", "The .sha256 file could not be downloaded: " + error.GetType().Name);
        }
        if (release.Digest is { } digest && !string.Equals(digest, expected, StringComparison.OrdinalIgnoreCase))
            throw new ForkUpdateException("digest-mismatch", "GitHub's digest of the zip and its .sha256 file disagree.");

        Directory.CreateDirectory(folder);
        var destination = Path.Combine(folder, release.ZipName);
        if (File.Exists(destination) && string.Equals(HashFile(destination), expected, StringComparison.OrdinalIgnoreCase))
        {
            await using var existing = File.OpenRead(destination);
            if (PluginForkUpdates.CheckLayout(existing, fork) is null) return new ForkDownload(destination, expected, release);
        }
        var temporary = destination + "." + Guid.NewGuid().ToString("N") + ".part";
        try
        {
            using var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
            timeout.CancelAfter(TimeSpan.FromMinutes(10));
            using var response = await _http.GetAsync(release.ZipUrl, HttpCompletionOption.ResponseHeadersRead, timeout.Token).ConfigureAwait(false);
            if (!response.IsSuccessStatusCode) throw new ForkUpdateException("offline", $"The zip answered {(int)response.StatusCode}.");
            if (response.Content.Headers.ContentLength is > PluginForkUpdates.MaxZipBytes) throw new ForkUpdateException("too-large", "The zip is too large.");
            using var hash = IncrementalHash.CreateHash(HashAlgorithmName.SHA256);
            long received = 0;
            await using (var source = await response.Content.ReadAsStreamAsync(timeout.Token).ConfigureAwait(false))
            await using (var output = new FileStream(temporary, FileMode.CreateNew, FileAccess.Write, FileShare.None, 81920, FileOptions.Asynchronous))
            {
                var buffer = new byte[81920];
                int read;
                while ((read = await source.ReadAsync(buffer, timeout.Token).ConfigureAwait(false)) > 0)
                {
                    received += read;
                    if (received > PluginForkUpdates.MaxZipBytes) throw new ForkUpdateException("too-large", "The zip is too large.");
                    hash.AppendData(buffer, 0, read);
                    await output.WriteAsync(buffer.AsMemory(0, read), timeout.Token).ConfigureAwait(false);
                }
            }
            if (release.ZipSize > 0 && received != release.ZipSize) throw new ForkUpdateException("sha256-mismatch", "The zip download is incomplete.");
            var actual = Convert.ToHexString(hash.GetHashAndReset()).ToLowerInvariant();
            if (!string.Equals(actual, expected, StringComparison.Ordinal))
                throw new ForkUpdateException("sha256-mismatch", "The zip's SHA-256 does not match its .sha256 file.");
            await using (var check = File.OpenRead(temporary))
                if (PluginForkUpdates.CheckLayout(check, fork) is { } problem) throw new ForkUpdateException("layout", "The zip is not laid out as the contract says: " + problem);
            File.Move(temporary, destination, overwrite: true);
            // Older downloads of this fork go.
            foreach (var old in Directory.EnumerateFiles(folder, fork.ReleaseAsset + "-*.zip"))
                if (!string.Equals(old, destination, StringComparison.OrdinalIgnoreCase)) { try { File.Delete(old); } catch (Exception error) when (error is IOException or UnauthorizedAccessException) { } }
            return new ForkDownload(destination, expected, release);
        }
        catch (Exception error) when (error is HttpRequestException or TaskCanceledException or IOException)
        {
            if (cancellationToken.IsCancellationRequested) throw;
            throw new ForkUpdateException("offline", "The zip could not be downloaded: " + error.GetType().Name);
        }
        finally
        {
            try { if (File.Exists(temporary)) File.Delete(temporary); } catch (Exception error) when (error is IOException or UnauthorizedAccessException) { }
        }
    }

    private static async Task<byte[]> ReadAtMostAsync(HttpContent content, int maximum, CancellationToken cancellationToken)
    {
        await using var stream = await content.ReadAsStreamAsync(cancellationToken).ConfigureAwait(false);
        var buffer = new byte[maximum + 1];
        var total = 0;
        int read;
        while (total <= maximum && (read = await stream.ReadAsync(buffer.AsMemory(total, buffer.Length - total), cancellationToken).ConfigureAwait(false)) > 0) total += read;
        if (total > maximum) throw new ForkUpdateException("sha256-missing", "The .sha256 file is too large.");
        return buffer.AsSpan(0, total).ToArray();
    }

    public static string HashFile(string path)
    {
        using var stream = File.OpenRead(path);
        return Convert.ToHexString(SHA256.HashData(stream)).ToLowerInvariant();
    }
}
