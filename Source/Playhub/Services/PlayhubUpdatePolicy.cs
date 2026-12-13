using Playhub.Shared;

namespace Playhub.Services;

internal static class PlayhubUpdatePolicy
{
#if PLAYHUB_UPDATE_PREVIEW
    internal const bool IsPreview = true;
#else
    internal const bool IsPreview = false;
#endif

    internal static string Repository(string configured) =>
        IsPreview ? "LoZazaMastro/Playhub" : ResolveConfigured(configured);

    // Eternal Core: every Playhub 3.0 install persisted upstream's repository in
    // settings.json, so that value (or none) means the fork's releases. Any other
    // repository was configured deliberately and is kept.
    // Mark IV rewrites the persisted upstream value once (MigratePersisted). The upstream half of
    // this mapping can go in the release after the first Mark IV release: by then that release has
    // run on the one install and rewritten the value. Empty keeps meaning the fork.
    // Mark V: a persisted repository of Core's own under either owner (3.4.x saved M2ljay/Eternal-Core) also means the
    // current one, so the move to M2Eternity (docs/eternal/M2ETERNITY-MOVE.md) follows UpdateRepository.
    private static string ResolveConfigured(string? configured) =>
        string.IsNullOrWhiteSpace(configured) || IsUpstream(configured) || EternalRelease.IsOwnRepository(configured)
            ? EternalRelease.UpdateRepository
            : configured.Trim();

    private static bool IsUpstream(string configured) =>
        string.Equals(configured.Trim().Trim('/'), EternalRelease.UpstreamUpdateRepository, StringComparison.OrdinalIgnoreCase);

    // Mark IV one-time rewrite (MainWindow, on load): the value to save in place of upstream's
    // persisted repository, or null when the setting stays as it is (empty, the fork, or a
    // repository someone chose).
    internal static string? MigratePersisted(string? configured) =>
        !string.IsNullOrWhiteSpace(configured) && (IsUpstream(configured)
            || (EternalRelease.IsOwnRepository(configured) && !string.Equals(configured.Trim().Trim('/'), EternalRelease.UpdateRepository, StringComparison.Ordinal)))
            ? EternalRelease.UpdateRepository : null;

    internal static string? ReleaseTag => IsPreview ? "v1.2.1" : null;

    internal static bool ShouldOffer(PlayhubUpdateService.UpdateInfo? info) =>
        info is not null && (IsPreview
            ? info.LatestVersion == "1.2.1" && !string.IsNullOrWhiteSpace(info.DownloadUrl)
            : info.IsNewer);
}
