using System;

namespace GamingMode.Services;

// Eternal Core 3.3.12: the Windows key in Gaming Mode (docs/eternal/README.md, "3.3.12").
//
// A tap of the Windows key opens Core's menu (the Steam menu in Core's look) instead of Windows' Start menu. Holding it
// for HoldToWindows (about 2 s) leaves it to Windows, so Start and the desktop stay one press away. Every Win+<key>
// combination (Win+G, Win+Alt+R, Win+Shift+S, Win+D, Win+L...) is Windows' own and is never touched.
//
// How, without ever injecting a Windows key press: the key-down always reaches Windows, so Windows tracks the key and
// every combination works natively. Only a tap's key-up is changed: it is held back and replayed after an unassigned key
// (MaskKey, 0xE8, the "menu mask" AutoHotkey uses), so Windows sees "Win, another key, Win released" and opens nothing.
// A hold or a combination passes its key-up untouched, and Windows does what it always does.
//
// It rides on the volume keys' existing low-level keyboard hook (SystemVolumeKeyService): one hook, Gaming Mode only,
// removed with it whenever anti-cheat safe mode pauses the hook. Pure: tests drive it with plain key events.
internal enum WindowsKeyVerdict
{
	Pass,          // hand the event on unchanged
	TapToMenu,     // swallow this key-up, replay it behind the mask key, and open Core's menu
	HeldToWindows, // pass it on unchanged: the user held the key for Windows (the taskbar shows again for a while)
}

internal sealed class WindowsKeyTapPolicy
{
	internal const int VkLeftWindows = 0x5B, VkRightWindows = 0x5C;
	internal const int MaskKey = 0xE8;
	internal static readonly TimeSpan HoldToWindows = TimeSpan.FromSeconds(2);
	// dwExtraInfo on the events Core sends, so its own hook can tell them apart from real presses.
	internal const long InjectedMarker = 0x434F5245; // "CORE"

	private int _down;                  // the Windows key being tracked, 0 when none
	private long _downAt;
	private bool _combined;

	internal bool Enabled { get; set; } = true;

	// 3.5.8 (CORE-UI.md "Tour safety"): whether Core's menu can be shown right now (Core's plugin collected a menu request
	// within CoreMenuRequest.PollWindow). When it cannot (Steam's interface is hung or gone), a tap is Windows' own and
	// opens Start: the Windows key always gets the user out. Null: reachable (the tests' default).
	internal Func<bool>? MenuReachable { get; set; }

	// One keyboard event. now: a millisecond tick (Environment.TickCount64). modifiersHeld: Ctrl, Shift or Alt is down
	// (read when the Windows key goes down: Shift+Win+S starts with Shift). ours: the event carries InjectedMarker.
	internal WindowsKeyVerdict Observe(int virtualKey, bool keyDown, long now, bool modifiersHeld = false, bool ours = false)
	{
		if (ours) return WindowsKeyVerdict.Pass;
		bool windowsKey = virtualKey is VkLeftWindows or VkRightWindows;
		if (!Enabled)
		{
			_down = 0;
			return WindowsKeyVerdict.Pass;
		}
		if (keyDown)
		{
			if (windowsKey)
			{
				// The keyboard repeats a held key: a repeat of the tracked key changes nothing.
				if (_down == virtualKey) return WindowsKeyVerdict.Pass;
				if (_down != 0) { _combined = true; return WindowsKeyVerdict.Pass; } // the other Windows key: a combination
				_down = virtualKey;
				_downAt = now;
				_combined = modifiersHeld;
				return WindowsKeyVerdict.Pass;
			}
			if (_down != 0) _combined = true;
			return WindowsKeyVerdict.Pass;
		}
		if (!windowsKey || virtualKey != _down) return WindowsKeyVerdict.Pass;
		bool alone = !_combined;
		bool tap = alone && now - _downAt < (long)HoldToWindows.TotalMilliseconds && now >= _downAt;
		_down = 0;
		_combined = false;
		if (tap && !Reachable()) return WindowsKeyVerdict.Pass;
		return tap ? WindowsKeyVerdict.TapToMenu : alone ? WindowsKeyVerdict.HeldToWindows : WindowsKeyVerdict.Pass;
	}

	private bool Reachable()
	{
		try { return MenuReachable?.Invoke() != false; }
		catch { return false; }
	}

	// The hook went away (anti-cheat pause, Desktop Mode): forget a half-seen press.
	internal void Reset()
	{
		_down = 0;
		_combined = false;
	}
}

// The agent's side of "open Core's menu": a one-shot flag the plugin collects with its existing 500 ms poll
// (GET /dash/open-requested, field openMenu). It expires quickly so an old tap never opens the menu later.
internal sealed class CoreMenuRequest
{
	internal static readonly TimeSpan Expiry = TimeSpan.FromSeconds(2);
	// 3.5.8: the plugin polls every 500 ms; no poll in this long means Steam's interface cannot open Core's menu.
	internal static readonly TimeSpan PollWindow = TimeSpan.FromSeconds(3);
	private long _requestedAt;
	private long _polledAt;

	internal void Request(long now) => System.Threading.Interlocked.Exchange(ref _requestedAt, now == 0 ? 1 : now);

	// Whether Core's plugin collected (polled) within PollWindow of `now`.
	internal bool PolledWithin(long now)
	{
		long at = System.Threading.Interlocked.Read(ref _polledAt);
		return at != 0 && now >= at && now - at <= (long)PollWindow.TotalMilliseconds;
	}

	internal bool Consume(long now)
	{
		System.Threading.Interlocked.Exchange(ref _polledAt, now == 0 ? 1 : now);
		long at = System.Threading.Interlocked.Exchange(ref _requestedAt, 0);
		return at != 0 && now - at <= (long)Expiry.TotalMilliseconds && now >= at;
	}
}
