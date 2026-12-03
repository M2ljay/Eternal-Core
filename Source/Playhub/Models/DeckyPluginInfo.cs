using System.Collections.Generic;

namespace Playhub.Models;

public sealed class DeckyPluginInfo
{
    public string Name { get; set; } = "";
    public string FolderName { get; set; } = "";
    public string Author { get; set; } = "";
    public string Version { get; set; } = "";
    public string InstalledVersion { get; set; } = "";
    public bool HasUpdate { get; set; }
    public string ShortDescription { get; set; } = "";
    public string LongDescription { get; set; } = "";
    public string Readme { get; set; } = "";
    public string IconGlyph { get; set; } = "";
    public List<PluginMediaInfo> Media { get; set; } = new();
    public string SourceFolder { get; set; } = "";
    public string? InstallerZip { get; set; }
    public string? Image { get; set; }
    public string? CoverImage { get; set; }
    public string RepositoryUrl { get; set; } = "";
    public string RepositoryName { get; set; } = "";
    public string RepositorySlug { get; set; } = "";
    public string ReleaseAssetName { get; set; } = "";
    public string? CatalogReleaseZipUrl { get; set; }
    public List<string> InstallAliases { get; set; } = new();
    public string Category { get; set; } = "Playhub";
    public string Keywords { get; set; } = "";
    public bool IsPlayhubPlugin { get; set; } = true;
    public string CatalogStatus { get; set; } = "playhub";
    public string CatalogSource { get; set; } = "playhub";
    public int CatalogPluginId { get; set; }
    public string Compatibility { get; set; } = "";
    public string? ReleaseZipUrl { get; set; }
    public string? ReleasePageUrl { get; set; }
    public string ReleaseNotes { get; set; } = "";
    public string ReleaseNotesVersion { get; set; } = "";
    public string ReleaseNotesPublishedAt { get; set; } = "";
    public string ReleasePublishedAt { get; set; } = "";
    public string FirstPublishedAt { get; set; } = "";
    public string UpdatedAt { get; set; } = "";
    public bool IsInstalled { get; set; }
    public string InstalledFolder { get; set; } = "";
    // Eternal Core: id of the user's fork in this folder (Shared/ProtectedPluginForks.json); never updated by the store.
    public string ProtectedForkId { get; set; } = "";
    public bool IsProtectedFork => !string.IsNullOrEmpty(ProtectedForkId);
    // 3.4.2 (docs/eternal/PLUGIN-UPDATES.md): what the fork's own releases offer ("update", "up-to-date", "no-release",
    // "unknown"; empty for every other plugin). With "update", HasUpdate is set and Version is the release's.
    public string ForkUpdateState { get; set; } = "";
}

public sealed class PluginMediaInfo
{
    public string Url { get; set; } = "";
    public string Kind { get; set; } = "image";
    public string Alt { get; set; } = "";
}
