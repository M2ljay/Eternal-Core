# The PC clock (3.4.10)

Vonn: "The time in the UI is 2 minutes off." Big Picture's clock is Steam's, drawn from Windows' clock, so Windows'
clock had drifted: common after sleep, or when the Windows Time service is set to start manually and never syncs. Core
now measures the clock against network time, keeps Windows Time running and resyncs it, and shows it in Health.

## What the user sees

Health > **PC clock**:

- green *On time* within 30 seconds;
- crimson *2 minutes behind* / *45 seconds ahead* (the TV language's own unit words) with **Sync now**; its details say
  what it was checked against (*Checked against time.windows.com 2 minutes ago*, or *the internet*), *Syncing…*, or
  *Windows didn't take the new time. Try Sync now again.*;
- without Core's helper task: the same value and a one-line step (Core's one-time permission, see the Windows updates
  row);
- amber *Couldn't reach a time server* when offline (never a problem, no notice).

12 languages (`CLOCK_WORDS` in `src/healthReport.ts`; amounts through `Intl.NumberFormat` units, so Russian says
*3 минуты*).

## How it works

| Step | Where | What |
| --- | --- | --- |
| Measure | `PcClockProbe` (`PcClock.Windows.cs`, no rights) | SNTP (RFC 4330) to `time.windows.com:123`: one 48-byte request carrying our send time, 3 s at most, the reply checked (server mode, stratum 1-15, not unsynchronized, our transmit time echoed), offset `((T2 - T1) + (T3 - T4)) / 2` (`Sntp.Offset`). If UDP 123 does not answer: a `HEAD https://api.github.com/` (Core already talks to GitHub for updates) and its `Date` header against the request's midpoint, plus half a second for the header's truncation (`HttpDateClock.Offset`), 8 s at most. Neither: *unknown* |
| Why SNTP first | | It is Windows Time's own default server, so Core measures against the source the fix syncs to, to milliseconds, with no new dependency. The `Date` header is good to about a second, plenty for a 30-second threshold, and works where UDP 123 is blocked |
| When | `MarkIIIHost.PcClock.cs` (`PcClockPolicy`) | 2 minutes after the agent starts (after sign-in: the network is up), a minute after every resume, every 30 minutes (every 5 while offline), 20 s after a resync |
| Resync | `PcClockPolicy.SyncWanted` | when the clock is more than 30 s off (at most every 30 minutes), after the agent's start and after every resume whatever it reads, and on **Sync now**. Never during a game (it waits) |
| Fix | helper job `clock-sync` (SYSTEM, version 7, signed-only like `controller-wake`) | Windows Time (`W32Time`) set to start **Automatic** (its existing trigger starts stay) and started if stopped; `NtpServer` set to `time.windows.com,0x9` **only when empty** (a server the user or a policy set is kept); `Type` set to `NTP` only when it is none of `NTP`, `NT5DS` (a domain) or `AllSync` (so `NoSync` becomes `NTP`); `w32tm /config /update` when it changed either; then `w32tm /resync /rediscover`. In session 0: no window, no console. Writes `%ProgramData%\Core\WindowsUpdates\clock-sync.json` (start mode before, server, type, what changed, w32tm's exit code), never `last-job.json`. A failure is `clock-sync` |

`w32tm` has no `/resync /force`; its documented options are `/computer`, `/nowait`, `/rediscover` (redetect the network
configuration and sources, then resync) and `/soft`, and running it needs administrator rights
([Microsoft: Windows Time service tools and settings](https://learn.microsoft.com/en-us/windows-server/networking/windows-time-service/windows-time-service-tools-and-settings)).
That is why the fix is in the SYSTEM helper. The same page gives `time.windows.com,0x9` as the default `NtpServer` and
`NTP` / `NT5DS` as the types for non-domain and domain PCs.

**At boot.** The task's own boot run happens before the network is up, so a resync there would fail. With the service set
to Automatic, Windows Time syncs by itself once it starts, and Core resyncs again two minutes after the agent starts
(auto sign-in), which on this PC is shortly after boot.

`agent.log`: *PC clock: 2 minutes behind (121.3 s, sntp); more than 30 seconds off.* (once per change) and
*PC clock: resync (the clock is off): done; Windows Time was Manual, server time.windows.com,0x9, type NTP, changed
start, w32tm exit 0.*

Helper runs share one gate with Windows updates and controller wake (`WuHelperRunner`), so they never overwrite each
other's request. The job is in helper script 7's signed copy only (see [WINDOWS-UPDATES.md](WINDOWS-UPDATES.md),
"3.4.10"); the task's embedded copy refuses it as `signed-only`, shown as a failed resync.

## Tests

`Source/ControllerWake.Tests` (Linux): the SNTP request, a reply 2 minutes behind and 45 s ahead, foreign/unsynchronized/
kiss-of-death/short/late replies refused, NTP era 1, the Date header (truncation, bad and slow), the plain words, the
threshold, the row states, when to measure and when to resync, the helper's record. `WindowsUpdates.Tests`: the job is
signed-only, Automatic start, the server kept unless empty, the domain type kept, the documented resync, its own record.
`CoreHealth.Tests`: the row's fixes. `tests/pcClock.test.mjs`: the words in 12 languages, Sync now translated, the
details, main.py.

## TV checks (Windows only)

1. With the clock set 2 minutes back (on the PC, for the test only): within 30 minutes (or 2 minutes after the agent
   starts) Health shows *PC clock: 2 minutes behind*, then the clock is right again by itself (the resync), and Big
   Picture's clock matches a phone. `agent.log` has both lines.
2. **Sync now** on the row: the row turns green within a minute.
3. `sc qc w32time` (for the check only) shows `AUTO_START`; `w32tm /query /status` shows a recent *Last Successful Sync
   Time* and source `time.windows.com`.
4. A custom server set before (`w32tm /query /configuration`, `NtpServer`) is unchanged after a resync.
5. Sleep for an hour, wake: about a minute later `agent.log` shows a measurement and a resync.
6. Unplug the network: the row says *Couldn't reach a time server*, amber, no notice.
7. No window or console appears at any point.
