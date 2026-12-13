namespace Playhub.Shared;

// Eternal Core release identity: the single source of truth for the fork's version.
// Source/EternalRelease.props reads `Version` out of this file to set <Version> in the
// app and setup projects, so keep the declaration on one line in this exact form.
// Mark N is 3.N.x: the minor number sorts every fork release above upstream Playhub
// 3.0.0, and patch releases of a Mark keep its name (3.1.1 is still Mark I).
internal static class EternalRelease
{
    internal const string Version = "3.4.28";
    internal const string MarkName = "Mark IV";

    internal const string AssemblyVersion = Version + ".0";
    internal const string DisplayVersion = MarkName + " (" + Version + ")";

    // GitHub repository whose releases/latest feeds the self-updater. Tags must stay
    // numeric (v3.1.0): PlayhubUpdateService.ParseVersion ignores anything else.
    internal const string UpdateRepository = "M2ljay/Eternal-Core";

    // Mark V moves every Eternal repository to the M2Eternity organization, names kept (docs/eternal/M2ETERNITY-MOVE.md).
    // A transfer redirects requests, but the API then answers with download URLs under the new owner, and every check
    // below compares the owner literally: so Core accepts both owners of its own repository before anything moves.
    internal static readonly string[] UpdateRepositories = { "M2ljay/Eternal-Core", "M2Eternity/Eternal-Core" };

    // Whether a repository is Core's own, under either owner.
    internal static bool IsOwnRepository(string? repository) =>
        repository is not null && System.Array.Exists(UpdateRepositories, own => string.Equals(own, repository.Trim().Trim('/'), System.StringComparison.OrdinalIgnoreCase));

    // The repositories whose release assets count as this repository's: both owners for Core's own, else just itself.
    internal static string[] ReleaseOwners(string repository) =>
        IsOwnRepository(repository) ? UpdateRepositories : new[] { repository.Trim().Trim('/') };

    // Value that every Playhub 3.0 install persisted in settings.json.
    internal const string UpstreamUpdateRepository = "LoZazaMastro/Playhub";

    // Name the user sees (window title, installer, shortcuts, Installed apps, taskbar).
    // Internal identifiers keep "Playhub" until their Phase 2 layer: data folders, AppUserModelID,
    // the app's executable and assembly names, plugin IDs, pipes. The install folder and uninstall
    // key are Core's since Mark IV (CoreInstallLocation.cs). See docs/eternal/REBRAND.md first.
    internal const string DisplayName = "Core";

    // Maker brand (Sony to Core's PlayStation): shown where a publisher is named to the user,
    // as in "Core by Eternal" (About card, Installed apps "Publisher"). Not an identifier.
    internal const string MakerName = "Eternal";
}
