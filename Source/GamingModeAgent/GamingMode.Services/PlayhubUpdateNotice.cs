using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Playhub.Services;
using Playhub.Shared;

namespace GamingMode.Services;

// One shared, bounded check serves every Big Picture window and entry.
//
// 3.4.6 (TV: Check again did not find Core 3.4.5 until the PC restarted): a forced check (Check again) always asks
// GitHub again, at most once every 15 seconds; the Dashboard's Updates page asks again when the last answer is older
// than 5 minutes; and the agent itself checks every 30 minutes in the background, so a new release shows soon after it
// is published. The app's checker (PlayhubUpdatePolicy, MainWindow) already checks every 5 minutes; both read the
// release through PlayhubUpdateService, which asks GitHub not to answer from a cache.
internal sealed class PlayhubUpdateNotice
{
    internal const long CacheMs = 30 * 60 * 1000;
    internal const long ForcedMinimumMs = 15 * 1000;
    internal const long DashboardFreshMs = 5 * 60 * 1000;
    internal const long BackgroundEveryMs = 30 * 60 * 1000;

    readonly object gate = new();
    readonly Func<Task<PlayhubUpdateService.UpdateInfo?>> check;
    readonly Func<long> now;
    Task<PlayhubUpdateService.UpdateInfo?>? pending;
    long checkedAt;
    long forcedAt = long.MinValue;
    // The last finished answer, shown while a newer check runs (so the page never falls back to "not known yet").
    (bool Known, PlayhubUpdateService.UpdateInfo? Info) last;
    internal PlayhubUpdateNotice(Func<Task<PlayhubUpdateService.UpdateInfo?>> check, Func<long> now)
    { this.check = check; this.now = now; }
    internal Task<PlayhubUpdateService.UpdateInfo?> Read()
    {
        lock (gate)
        {
            long tick = now();
            if (pending is null || (pending.IsCompleted && tick >= checkedAt && tick - checkedAt >= CacheMs))
            { checkedAt = tick; pending = ReadSafe(); }
            return pending;
        }
    }
    // 3.4.3 (the TV's update screen, "Check again"): the next Read asks GitHub again. The caller limits how often.
    internal void Invalidate()
    {
        lock (gate) { if (pending is null || pending.IsCompleted) pending = null; }
    }
    // 3.4.6: Check again. Asks GitHub again unless a check started less than 15 seconds ago (that one answers).
    // Answers whether a new check was started.
    internal bool Force()
    {
        lock (gate)
        {
            long tick = now();
            if (forcedAt != long.MinValue && tick >= forcedAt && tick - forcedAt < ForcedMinimumMs) return false;
            if (pending is not null && !pending.IsCompleted) return false;
            forcedAt = tick;
            pending = null;
            return true;
        }
    }
    // 3.4.6: the next Read asks again when the last finished check is older than maxAgeMs (the Dashboard opening).
    internal void Refresh(long maxAgeMs)
    {
        lock (gate)
        {
            long tick = now();
            if (pending is { IsCompleted: true } && (tick < checkedAt || tick - checkedAt >= maxAgeMs)) pending = null;
        }
    }
    // Core Health: the last finished check, without waiting. Starts a check only when Read would
    // (none yet, or the last one is over 30 minutes old), so opening Quick Access costs no request.
    // 3.4.6: while a newer check runs, the previous answer.
    internal (bool Known, PlayhubUpdateService.UpdateInfo? Info) Peek()
    {
        Task<PlayhubUpdateService.UpdateInfo?> current = Read();
        if (current.IsCompletedSuccessfully) return (true, current.Result);
        lock (gate) return last;
    }
    // The agent's one shared instance, set by Map (Core Health reads it).
    internal static PlayhubUpdateNotice? Shared { get; private set; }
    static System.Threading.Timer? background;
    async Task<PlayhubUpdateService.UpdateInfo?> ReadSafe()
    {
        PlayhubUpdateService.UpdateInfo? info;
        try { info = await check().ConfigureAwait(false); } catch { info = null; }
        lock (gate) { if (info is not null || !last.Known) last = (true, info); }
        return info;
    }
    internal static void Map(WebApplication app, XboxShellBroker auth)
    {
        string current = EternalRelease.Version;
        var service = new PlayhubUpdateService();
        var notice = new PlayhubUpdateNotice(() => service.CheckAsync(EternalRelease.UpdateRepository, current), () => Environment.TickCount64);
        Shared = notice;
        // 3.4.6: every 30 minutes, the first a minute after the agent starts (Read's own cache keeps it to one request).
        background ??= new System.Threading.Timer(_ => { try { _ = notice.Read(); } catch { } }, null, TimeSpan.FromMinutes(1), TimeSpan.FromMilliseconds(BackgroundEveryMs));
        app.MapPost("/playhub/update", (Func<HttpContext, Task<IResult>>)(async context =>
        {
            if (!auth.IsAuthorized(context.Connection.RemoteIpAddress, context.Request.Headers["X-Playhub-Shell-Token"].ToString()))
                return Results.StatusCode(401);
            var info = await notice.Read().ConfigureAwait(false);
            return Results.Json(new { available = info?.IsNewer == true && !string.IsNullOrWhiteSpace(info.DownloadUrl),
                version = info?.LatestVersion, currentVersion = current });
        }));
    }
}
