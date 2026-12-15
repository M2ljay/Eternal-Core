# Living room (Core 3.5.3, Mark V milestone 5)

Three things that make the PC behave like a console in the living room: settings that follow each game, Sleep with a
game running and waking straight back into it, and starting in Core after Windows signs in. Plan: `MARK-V-PLAN.md`,
milestone 5. Vonn's setup: an RX 9070 XT on an LG C9 (4K, HDR), Steam Big Picture through Core.

## 1. Settings per game ("This game")

Where: the game's page (Game Info tab, under How long to beat) for any Steam game or shortcut, running or not, and Quick
Access > Core > the game row (the running game). Both draw `src/CoreThisGame.tsx` with Eternal's kit: Option B rows,
crimson switch, the `#4B545D` focus plate, no Steam blue. Each row steps to its next value when pressed; the last value
goes back to *As it is* (Core leaves that setting alone).

| Row | Values | How it is applied |
| --- | --- | --- |
| Use these settings | on / off | The profile's master switch (any change turns it on). |
| Display | As it is, 4K 120 Hz, 4K 60 Hz, 1440p 120 Hz, 1080p 120 Hz (only the ones the screen lists) | The agent: `WindowsDisplays.SetPrimaryMode` (ChangeDisplaySettingsEx, the call Quick Access > Display uses). |
| HDR | As it is, On, Off | The agent's per-game HDR (`QuickHdrPolicy`, 3.4.8), which now also turns HDR **off** for a game and back on after. |
| Frame cap | As it is, 30, 40, 45, 60, 90, 120 FPS (AMD only) | Quick settings' own per-game Radeon profile: Radeon Chill with min = max through AMD's ADLX helper the plugin already ships. Driver-level; nothing is injected into the game. |
| Sound output | As it is, then each output Windows lists | The agent: `PolicyConfigDefaultSpeaker` (the call Stream mode and the console guard use). |
| Volume | As it is, 10-100 % | The agent: Core Audio's endpoint volume of the game's output. |
| Controller layout | (a press picks Steam's next layout for the game) | Steam's own `SetSelectedConfigForApp` (the Control Map's preset call). Steam keeps the choice per game itself, so Core stores nothing. |

Apply and put back (`LivingRoomPolicy`, `Source/GamingModeAgent/GamingMode.Services/LivingRoom.cs`):

- When a game with a profile starts (the agent looks at Steam's `RunningAppID` every second), each setting that differs
  from what Windows has is set, and the value from before is remembered in `%APPDATA%\GamingMode\quick-settings.json`
  (field `living`). The sound output is set before the volume (the volume is that output's).
- When the game ends, each setting goes back, but only while it still holds Core's value: a display mode, output or
  volume the user changed by hand during the game stays as the user left it.
- After a crash of the game, the agent or the PC: the record is on disk, so the agent's next look puts things back. A
  value it cannot read yet (the display while the TV is off) waits up to five minutes, then is given up.
- Straight from one game to another: the first game's settings go back, then the second's apply.
- Changing the profile while the game runs: what the old profile set goes back, the new one applies at once. On the game
  page for a game that is not running, it takes effect the next time the game starts.
- The profiles live in Core's data folder (`%APPDATA%\GamingMode`), which the console backup copies (`BACKUP.md`,
  `core-appdata-gamingmode`).

## 2. Sleep with a game running

- Power > Sleep (Steam's power menu, or Quick Access' Sleep) while a game runs: the plugin asks the agent
  (`POST /core/sleep/game`), which notes the game and puts Windows to sleep (`SetSuspendState`, never hibernate, wake
  events kept). The game is not closed. Big Picture is not on screen during a game, so the sleep sequence is skipped. If
  the agent does not answer, Steam's own sleep runs as before. Without a game nothing changes.
- Any sleep with a game running (Steam's, Home Assistant's, Windows') is noted on Windows' suspend event too.
- On wake in Gaming Mode, after the TV wake (`TvWake`, 3.4.x), the agent looks for the game three times, 5 s apart:
  - still running: its settings are set again (Windows or the TV may have changed the mode, HDR or output), its window is
    brought to the front (raised and made foreground; no key is ever sent to it), and Steam shows *Welcome back*;
  - gone: Big Picture goes to Home and Steam shows *<game> closed while the PC was asleep. You're back on Home.*
- The toasts ride on the heartbeat answer; after Steam's resume event the plugin asks at once (3, 10, 20 and 35 s).

Limits (known, not fixable from Core):

- Some games do not survive sleep (online games drop their session; some engines lose the GPU device and crash).
- Kernel anti-cheat services (EAC, BattlEye, Vanguard, Ricochet and others) often close the game or kick the session on
  resume. Core does not try to work around them.
- Windows sleep must be available: a PC whose firmware offers only Modern Standby or has sleep disabled answers
  "refused" (logged) and the game keeps running.
- Steam's own "Suspend" path is not used while a game runs, so whether Steam itself would close a game on sleep is not
  relied on either way.

## 3. Boot into Core

Settings > Core > Power > **Boot into Core** (one switch, asked first both ways). It replaces 3.4.20's Startup mode
segments.

- **On:** after Windows signs in, Gaming Mode and Big Picture start by themselves. It uses what the agent already has:
  `DefaultMode = Gaming`, applied at sign-in by Core's startup entry (`Gaming Mode Agent.lnk`, `agent --boot`), whose
  splash curtain goes up as soon as the agent starts. The Windows shell is **not** written: Settings > Core sets
  `Gaming.BootKeepsWindowsShell`, and `ModeManager.ApplyBootModeAsync` then leaves the shell alone.
- **Off:** the desktop at sign-in. If an older setup made Core the per-user sign-in shell, that entry (Core's own,
  `HKCU\...\Winlogon\Shell`) is removed, which gives Windows its own shell back.
- **The default is today's behaviour:** the switch reads the current startup mode and changes nothing until pressed. A
  PC already set to start in Gaming Mode as the shell (older setups, the desktop app's choice) shows *on* with a line
  that says so and keeps working exactly as before.
- **Way out:** hold Shift while Windows signs in (the existing safe-desktop bypass), or turn the switch off.

What a no-flash start would take: with the shell kept, Windows draws its own desktop for a moment before the startup
entry runs and Core's curtain covers it. Removing that moment needs Core to be the sign-in shell (the per-user Winlogon
`Shell` value Core's older Startup mode wrote, `ShellTools.SetGamingShell`), or Windows' Shell Launcher / Assigned Access
(Enterprise/Education editions, administrator rights). This release does neither from Settings > Core, as asked.

## 3.5.7 Timings (the milestone 5 gate)

The ROADMAP's gate asks for a cold boot and a mid-game sleep and wake to reach a usable screen within the baseline
targets, with no Windows window seen. What already existed: the agent's boot lines in agent.log (splash first frame, Big
Picture ready) and the UI Tour's baseline (the agent's boot frame to Core's Home, `core3502M1.bootToHome`). What was
missing and is added (`LivingTimings.cs`, `LivingTimings.Windows.cs`):

- **Cold boot** (the agent started with the boot splash within 10 minutes of Windows starting): Windows' start to the
  boot frame (GetTickCount64 at the agent's start, against the boot cue's time), the boot frame to the hand-off to Big
  Picture, and every kind of Windows UI that was the foreground window at any 200 ms sample from the agent's start until
  6 s after the hand-off (or 120 s).
- **Mid-game wake** (a resume in Gaming Mode with a game noted before sleep): the resume to the game in front again (or
  how it ended: `game-front`, `game-not-front`, `game-no-window`, `game-closed`, `failed`, `no-answer`), and the Windows
  UI seen until 6 s after (or 60 s).
- Windows UI means: the desktop (`Progman`/`WorkerW`), the taskbar, Explorer's windows and dialogs, the lock screen,
  sign-in, UAC, Start/search, the action centre, Task Manager, Settings, an error report. Core's splash, Big Picture,
  Steam and the game are not.
- The records (the last 12) are in `%APPDATA%\GamingMode\living-timings.json`, one line each in agent.log, and at
  `GET /core/living/timings` (loopback; relay `core_living_timings`). The sampler only reads the foreground window.
- **The tour reports them** on its own page after the baseline (`living`): *Living room: cold boot: Windows to frame
  28.5 s, frame to Home 13.9 s (baseline 14.4 s, within), Windows to Home
  42.4 s; Windows UI: desktop | wake: resume to game 9.4 s (no target); Windows UI: none* (at most 200 characters). The boot baseline is 3.5.5's tour figure (14.4 s, boot frame
  to Home); no wake-to-game target exists yet, and the line says so instead of inventing one. Power-on to Windows' start
  (the firmware) is still not measured anywhere.

Not verified: the Windows half (sampling, the hooks in `AgentHost` and `OnResumeLiving`) compiles against stand-ins on
Linux but has not run; the wake record needs a real sleep with a game (TV check 9).

## Routes and relays

Agent (`MarkIIIHost.LivingRoom.cs`, loopback only): `GET/POST /core/game/settings`, `POST /core/sleep/game`,
`GET /core/boot`, `POST /core/boot?on=1|0&confirm=1`, `GET /core/living/timings` (3.5.7). Plugin (`main.py`): `core_game_settings`, `core_game_settings_set`
(also hands the frame cap to quick settings for any game), `core_sleep_with_game`, `core_boot`, `core_boot_set`.

## Tests

`Source/LivingRoom.Tests` (Linux, `dotnet run -c Release -p:NuGetAudit=false`): requests, the stored profile and its
cleaning, the answer, start / end / by-hand / crash / unreadable display / give-up / wake / game switch, HDR off for a
game, the sleep note and wake decision, the game window choice, Boot into Core's view and plan, and the agent's wiring
read from its sources (routes loopback only, never the shell from Settings > Core, nothing typed into a game).
`Source/CoreHealth.Tests` (3.4.8's quick settings, unchanged rules). `tests/core3503-living.test.mjs`: words in 12
languages, the rows and their steps, the sleep route, the wake toasts, Boot into Core asked first, the relays matching the
agent's routes.

## TV checks (Windows only)

1. A game's page > Game Info > This game: Display 4K 60 Hz, Sound output the headset, Volume 40 %. Start the game: the
   TV reports 60 Hz, sound in the headset at 40 %. Quit: 120 Hz and the TV's speakers back, the TV's volume as before.
2. Same, but during the game change the output by hand in Quick Access: after quitting it stays where you put it.
3. HDR Off for an SDR game with Windows HDR on: off while it runs, back on after.
4. Frame cap 60 on the RX 9070 XT: the game holds 60 (Radeon Chill); quit: Radeon's previous Chill state.
5. Controller layout row: press it, open Steam's controller settings for the game: the next layout is selected.
6. End the game's process from Task Manager while it runs with Display 4K 60: 120 Hz comes back within seconds.
7. In a game: Steam menu > Power > Sleep. The PC sleeps, the game stays open. Wake with the controller: the TV comes on,
   the game is in front (not Home), *Welcome back*. With an online or anti-cheat game: note whether it survived; if not,
   Home and *<game> closed while the PC was asleep*.
8. Settings > Core > Power > Boot into Core: on (asked first), restart: after sign-in Core's curtain and Big Picture
   come up by themselves (note how long the desktop shows). Hold Shift while signing in: the desktop. Turn it off: the
   desktop at the next sign-in.
9. (3.5.7) Restart the PC with Boot into Core, then run the UI Tour: its *living* page names Windows start to the boot
   frame, the frame to Home and any Windows UI seen (expect the desktop while Explorer is the shell). Sleep in a game and
   wake: the next tour names the resume-to-game time and the outcome.
