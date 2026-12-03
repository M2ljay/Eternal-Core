using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Playhub.Shared;

// Eternal Core: plugin folders that hold one of the user's own forks. The Plugin Store must never
// treat such a folder as an upstream install: no update offer, no "Update all", no install into it.
// The list is data (ProtectedPluginForks.json, embedded as a resource); the Big Picture store reads
// the same file. See docs/eternal/ARCHITECTURE-NOTES.md, section 5.
public sealed record ProtectedPluginFork(
    string Id,
    string DisplayName,
    string Repository,
    IReadOnlyList<string> RepositoryAliases,
    IReadOnlyList<string> Supersedes,
    IReadOnlyList<string> Folders,
    IReadOnlyList<string> PluginNames,
    IReadOnlyList<string> VersionMarkers)
{
    public IEnumerable<string> Repositories => RepositoryAliases.Prepend(Repository);

    // 3.4.2 (Mark IV, docs/eternal/PLUGIN-UPDATES.md): what Core installs from the fork's own releases. Folder: the
    // release ZIP's single top folder ("eternal-collector"); PluginName: plugin.json's name in it ("The Collector");
    // ReleaseAsset: the asset's stem ("Eternal-Collector" -> Eternal-Collector-1.2.0.zip and its .sha256). A folder named
    // Folder, or a plugin named PluginName, is the fork whatever its version says (the version markers tell an old
    // install from the upstream plugin; the new names are the fork's own). Empty: the fork has no release channel.
    public string Folder { get; init; } = "";
    public string PluginName { get; init; } = "";
    public string ReleaseAsset { get; init; } = "";
    // Folders the fork used before its rename ("romm-dock"). Once Folder is installed and the fork's own migration
    // marker says done, Core Health offers to put them away (ForkRenameCleanup in the agent).
    public IReadOnlyList<string> LegacyFolders { get; init; } = Array.Empty<string>();
    public bool HasReleaseChannel => Folder.Length > 0 && PluginName.Length > 0 && ReleaseAsset.Length > 0;
    // settings\<Folder>\.<Folder>-migration.json, written by the fork when its copy-only migration ran.
    public string MigrationMarker => Folder.Length == 0 ? "" : "." + Folder + "-migration.json";
}

public sealed record ProtectedForkInstall(ProtectedPluginFork Fork, string Folder, string Name, string Version);

public static class PluginForkProtection
{
    public const string ResourceName = "Playhub.ProtectedPluginForks.json";
    private const int MaxManifestBytes = 256 * 1024;
    private static readonly Regex Slug = new(@"^[A-Za-z0-9_.-]{1,100}/[A-Za-z0-9_.-]{1,100}$", RegexOptions.CultureInvariant);
    private static readonly Regex GithubSlug = new(
        @"github\.com[/:](?<owner>[A-Za-z0-9_.-]{1,100})/(?<repo>[A-Za-z0-9_.-]{1,100}?)(?:\.git)?(?:[/#?].*)?$",
        RegexOptions.CultureInvariant | RegexOptions.IgnoreCase);
    private static readonly Regex AssetStem = new(@"^[A-Za-z0-9][A-Za-z0-9_.-]{0,79}$", RegexOptions.CultureInvariant);
    private static readonly Lazy<IReadOnlyList<ProtectedPluginFork>> Bundled = new(LoadBundled);

    private static bool SafeFolder(string folder) =>
        folder.IndexOfAny(Path.GetInvalidFileNameChars().Append('/').Append('\\').Append(':').ToArray()) < 0 &&
        folder is not ("." or "..") && folder.Trim() == folder && !folder.EndsWith('.');

    // A missing or malformed resource is a build error, never "no forks": the caller must not
    // silently fall back to offering upstream updates.
    public static IReadOnlyList<ProtectedPluginFork> Forks => Bundled.Value;

    private static IReadOnlyList<ProtectedPluginFork> LoadBundled()
    {
        using var stream = typeof(PluginForkProtection).Assembly.GetManifestResourceStream(ResourceName)
            ?? throw new InvalidOperationException($"Embedded resource {ResourceName} is missing.");
        using var buffer = new MemoryStream();
        stream.CopyTo(buffer);
        return Parse(buffer.ToArray());
    }

    public static IReadOnlyList<ProtectedPluginFork> Parse(byte[] json)
    {
        try
        {
            using var document = JsonDocument.Parse(json, new JsonDocumentOptions
            {
                AllowTrailingCommas = true, CommentHandling = JsonCommentHandling.Skip
            });
            var root = document.RootElement;
            if (!root.TryGetProperty("schemaVersion", out var schema) || schema.ValueKind != JsonValueKind.Number ||
                schema.GetInt32() != 1 || !root.TryGetProperty("forks", out var forks) || forks.ValueKind != JsonValueKind.Array)
                throw new InvalidDataException("Unsupported protected fork list.");
            var result = new List<ProtectedPluginFork>();
            foreach (var item in forks.EnumerateArray())
            {
                var fork = new ProtectedPluginFork(
                    Field(item, "id"), Field(item, "displayName"), Field(item, "repository"),
                    Strings(item, "repositoryAliases"), Strings(item, "supersedes"), Strings(item, "folders"),
                    Strings(item, "pluginNames"), Strings(item, "versionMarkers"))
                {
                    Folder = Field(item, "folder"), PluginName = Field(item, "pluginName"),
                    ReleaseAsset = Field(item, "releaseAsset"), LegacyFolders = Strings(item, "legacyFolders"),
                };
                if (fork.Id.Length == 0 || !fork.Repositories.Concat(fork.Supersedes).All(Slug.IsMatch) ||
                    fork.Folders.Count + fork.PluginNames.Count == 0 ||
                    fork.Folders.Concat(fork.LegacyFolders).Append(fork.Folder).Where(folder => folder.Length > 0).Any(folder => !SafeFolder(folder)) ||
                    (fork.ReleaseAsset.Length > 0 && !AssetStem.IsMatch(fork.ReleaseAsset)) ||
                    // A release channel needs all three, and its folder and name must be the fork's own.
                    ((fork.Folder.Length > 0 || fork.PluginName.Length > 0 || fork.ReleaseAsset.Length > 0) && !fork.HasReleaseChannel) ||
                    (fork.Folder.Length > 0 && !fork.Folders.Contains(fork.Folder, StringComparer.OrdinalIgnoreCase)) ||
                    (fork.PluginName.Length > 0 && !fork.PluginNames.Contains(fork.PluginName, StringComparer.OrdinalIgnoreCase)) ||
                    fork.LegacyFolders.Any(folder => folder.Equals(fork.Folder, StringComparison.OrdinalIgnoreCase) ||
                        !fork.Folders.Contains(folder, StringComparer.OrdinalIgnoreCase)))
                    throw new InvalidDataException($"Invalid protected fork entry '{fork.Id}'.");
                if (result.Any(existing => existing.Id.Equals(fork.Id, StringComparison.OrdinalIgnoreCase)))
                    throw new InvalidDataException($"Duplicate protected fork '{fork.Id}'.");
                result.Add(fork);
            }
            return result;
        }
        catch (Exception error) when (error is JsonException or InvalidOperationException or FormatException)
        {
            throw new InvalidDataException("Malformed protected fork list.", error);
        }
    }

    // Repositories whose store entries must not be listed while the given forks are installed:
    // the upstream they replace and the fork's own repositories (the fork is shown as installed).
    public static ISet<string> ShieldedRepositories(IEnumerable<ProtectedForkInstall> installs) =>
        installs.SelectMany(install => install.Fork.Supersedes.Concat(install.Fork.Repositories))
            .ToHashSet(StringComparer.OrdinalIgnoreCase);

    public static IReadOnlyList<ProtectedForkInstall> FindInstalled(string pluginsPath, IReadOnlyList<ProtectedPluginFork>? forks = null)
    {
        try
        {
            if (string.IsNullOrWhiteSpace(pluginsPath) || !Directory.Exists(pluginsPath)) return Array.Empty<ProtectedForkInstall>();
            return Directory.GetDirectories(pluginsPath)
                .Select(folder => Identify(folder, forks)).OfType<ProtectedForkInstall>().ToArray();
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException or ArgumentException)
        {
            return Array.Empty<ProtectedForkInstall>();
        }
    }

    // Reads the plugin's own manifests only. Playhub's .playhub-release.json marker is ignored on
    // purpose: a fork deployed over an earlier store install can inherit the upstream marker.
    public static ProtectedForkInstall? Identify(string folder, IReadOnlyList<ProtectedPluginFork>? forks = null)
    {
        forks ??= Forks;
        try
        {
            if (string.IsNullOrWhiteSpace(folder) || !Directory.Exists(folder)) return null;
            var folderName = Path.GetFileName(Path.TrimEndingDirectorySeparator(folder));
            using var plugin = ReadManifest(Path.Combine(folder, "plugin.json"));
            using var package = ReadManifest(Path.Combine(folder, "package.json"));
            var name = Text(plugin, "name");
            var version = FirstNonEmpty(Text(plugin, "version"), Text(package, "version"));
            var declared = new[]
                {
                    Text(plugin, "repository"), Text(plugin, "repository_url"), Text(plugin, "homepage"),
                    Text(Child(plugin, "publish"), "repository"), Text(package, "repository"),
                    Text(Child(package, "repository"), "url"), Text(package, "homepage")
                }
                .Select(RepositorySlug).Where(slug => slug.Length > 0).ToHashSet(StringComparer.OrdinalIgnoreCase);

            foreach (var fork in forks)
            {
                var byRepository = fork.Repositories.Any(declared.Contains);
                // 3.4.2: the fork's own folder or plugin name (what its releases install) needs no version marker.
                var byOwnName = (fork.Folder.Length > 0 && folderName.Equals(fork.Folder, StringComparison.OrdinalIgnoreCase)) ||
                    (fork.PluginName.Length > 0 && name.Equals(fork.PluginName, StringComparison.OrdinalIgnoreCase) &&
                        !fork.LegacyFolders.Contains(folderName, StringComparer.OrdinalIgnoreCase) && IsOwnNameOnly(fork, forks));
                var byIdentity = (fork.Folders.Contains(folderName, StringComparer.OrdinalIgnoreCase) ||
                        name.Length > 0 && fork.PluginNames.Contains(name, StringComparer.OrdinalIgnoreCase)) &&
                    (fork.VersionMarkers.Count == 0 ||
                        fork.VersionMarkers.Any(marker => version.Contains(marker, StringComparison.OrdinalIgnoreCase)));
                if (byRepository || byOwnName || byIdentity)
                    return new ProtectedForkInstall(fork, folder, name.Length > 0 ? name : folderName, version);
            }
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException or ArgumentException)
        {
        }
        return null;
    }

    // A plugin name is a fork's own only when no upstream plugin could carry it: it is not one of the names the
    // fork's version markers guard (those are the upstream plugin's names too) and no other fork lists it.
    private static bool IsOwnNameOnly(ProtectedPluginFork fork, IReadOnlyList<ProtectedPluginFork> forks) =>
        !forks.Any(other => !ReferenceEquals(other, fork) && other.PluginNames.Contains(fork.PluginName, StringComparer.OrdinalIgnoreCase));

    // The fork whose release channel installs into `folder` (its Folder), or null.
    public static ProtectedPluginFork? ForReleaseFolder(string folder, IReadOnlyList<ProtectedPluginFork>? forks = null) =>
        (forks ?? Forks).FirstOrDefault(fork => fork.HasReleaseChannel && fork.Folder.Equals(folder, StringComparison.OrdinalIgnoreCase));

    public static string RepositorySlug(string value)
    {
        value = value.Trim();
        if (Slug.IsMatch(value)) return value;
        var match = GithubSlug.Match(value);
        return match.Success ? $"{match.Groups["owner"].Value}/{match.Groups["repo"].Value}" : "";
    }

    private static JsonDocument? ReadManifest(string path)
    {
        try
        {
            var info = new FileInfo(path);
            if (!info.Exists || info.Length > MaxManifestBytes) return null;
            return JsonDocument.Parse(File.ReadAllBytes(path));
        }
        catch (JsonException) { return null; }
    }

    private static JsonElement? Child(JsonDocument? document, string property) =>
        document is not null && document.RootElement.ValueKind == JsonValueKind.Object &&
        document.RootElement.TryGetProperty(property, out var value) && value.ValueKind == JsonValueKind.Object ? value : null;

    private static string Text(JsonDocument? document, string property) =>
        document is null ? "" : Text(document.RootElement, property);

    private static string Text(JsonElement? element, string property) =>
        element is { ValueKind: JsonValueKind.Object } value && value.TryGetProperty(property, out var text) &&
        text.ValueKind == JsonValueKind.String ? text.GetString()?.Trim() ?? "" : "";

    private static string Field(JsonElement item, string property) =>
        item.TryGetProperty(property, out var value) && value.ValueKind == JsonValueKind.String ? value.GetString()?.Trim() ?? "" : "";

    private static IReadOnlyList<string> Strings(JsonElement item, string property) =>
        !item.TryGetProperty(property, out var value) ? Array.Empty<string>() :
        value.ValueKind != JsonValueKind.Array ? throw new InvalidDataException($"'{property}' must be an array.") :
        value.EnumerateArray().Select(entry => entry.ValueKind == JsonValueKind.String && !string.IsNullOrWhiteSpace(entry.GetString())
                ? entry.GetString()!.Trim() : throw new InvalidDataException($"'{property}' holds an empty or non-string value."))
            .ToArray();

    private static string FirstNonEmpty(params string[] values) => values.FirstOrDefault(value => value.Length > 0) ?? "";
}
