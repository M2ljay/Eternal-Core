using System;
using System.Collections.Generic;
using System.Linq;
using System.Runtime.InteropServices;
using Microsoft.Win32;

namespace GamingMode.Services;

// Eternal Core 3.5.3, Living room: the Windows half of LivingRoom.cs. Every call here uses what the agent already does
// elsewhere: the display mode through WindowsDisplays (ChangeDisplaySettingsEx, as Quick Access' display mode), the sound
// output through PolicyConfigDefaultSpeaker (as Stream mode and the console guard's "Sound output back"), the volume
// through Core Audio's endpoint volume. Nothing touches a game's process: no injection, no hook, no key sent to it.
internal static class LivingWindows
{
	internal static LivingObserved Observe()
	{
		(int Width, int Height, int RefreshHz)? mode = null;
		IReadOnlyList<(int Width, int Height, int RefreshHz)> modes = Array.Empty<(int, int, int)>();
		try { mode = WindowsDisplays.PrimaryMode(); modes = WindowsDisplays.PrimaryModes(); }
		catch (Exception error) when (error is ExternalException or EntryPointNotFoundException or DllNotFoundException) { }
		IReadOnlyList<SpeakerEndpoint> speakers = Array.Empty<SpeakerEndpoint>();
		IReadOnlyDictionary<string, int> volumes = new Dictionary<string, int>();
		try { speakers = WindowsSpeakers.Read(); volumes = WindowsSpeakers.Volumes(); }
		catch (Exception error) when (error is COMException or InvalidCastException or TypeLoadException) { }
		return new LivingObserved(mode is { } now ? new LivingMode(now.Width, now.Height, now.RefreshHz) : null, modes,
			speakers.FirstOrDefault(speaker => speaker.IsDefault)?.Id, speakers.Select(speaker => speaker.Id).ToList(), volumes);
	}

	internal static LivingOptions Options()
	{
		IReadOnlyList<DisplayModeChoice> offered = Array.Empty<DisplayModeChoice>();
		try { offered = QuickDisplayPolicy.Offered(WindowsDisplays.PrimaryModes()); }
		catch (Exception error) when (error is ExternalException or EntryPointNotFoundException or DllNotFoundException) { }
		IReadOnlyList<LivingOutput> outputs = Array.Empty<LivingOutput>();
		try { outputs = WindowsSpeakers.Read().Select(speaker => new LivingOutput(speaker.Id, speaker.Name)).ToList(); }
		catch (Exception error) when (error is COMException or InvalidCastException or TypeLoadException) { }
		return new LivingOptions(offered, outputs);
	}

	// The calls of one step, in LivingActions' order. Answers one plain line per call for agent.log.
	internal static IReadOnlyList<string> Apply(LivingActions actions)
	{
		var lines = new List<string>();
		if (actions.RestoreVolume is { } back) lines.Add($"volume back to {back.Level}%: {(WindowsSpeakers.SetVolume(back.Device, back.Level) ? "done" : "Windows refused")}");
		if (actions.Audio is { } output) lines.Add($"sound output: {(PolicyConfigDefaultSpeaker.SetDefault(output) ? "done" : "Windows refused")}");
		if (actions.Volume is { } volume) lines.Add($"volume {volume.Level}%: {(WindowsSpeakers.SetVolume(volume.Device, volume.Level) ? "done" : "Windows refused")}");
		if (actions.Display is { } display) lines.Add($"display {display}: {(WindowsDisplays.SetPrimaryMode(display.Width, display.Height, display.RefreshHz) ? "done" : "Windows refused")}");
		return lines;
	}

	// ---------- the game's window, brought to the front after a wake ----------

	internal static nint GameWindow(IReadOnlyCollection<int> gamePids)
	{
		if (gamePids.Count == 0) return 0;
		var windows = new List<(long Handle, int Pid, bool Usable)>();
		foreach (nint handle in OverlayWindowTools.EnumerateTopLevelHandles())
		{
			int pid = OverlayWindowTools.WindowProcessId(handle);
			if (!gamePids.Contains(pid)) continue;
			windows.Add((handle, pid, OverlayWindowTools.IsUsableWindow(handle)));
		}
		return LivingSleepPolicy.GameWindow(windows, gamePids) is long found ? (nint)found : 0;
	}

	// Restores and raises the window and asks Windows to make it the foreground window. Unlike OverlayWindowTools.Activate
	// it never sends a key (no ALT nudge): with an anti-cheat game a synthesized key press is the wrong thing to send.
	internal static bool BringToFront(nint window)
	{
		if (window == 0 || !IsWindow(window)) return false;
		if (IsIconic(window)) ShowWindow(window, 9); // SW_RESTORE
		AllowSetForegroundWindow(unchecked((uint)-1));
		BringWindowToTop(window);
		SetForegroundWindow(window);
		if (GetForegroundWindow() == window) return true;
		SwitchToThisWindow(window, true);
		return GetForegroundWindow() == window;
	}

	internal static nint Foreground() => GetForegroundWindow();

	// ---------- Boot into Core: Core's own per-user shell entry (written only by ShellTools) ----------

	internal static string? WinlogonShell()
	{
		try
		{
			using RegistryKey? key = Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows NT\CurrentVersion\Winlogon");
			return key?.GetValue("Shell") as string;
		}
		catch (Exception error) when (error is System.Security.SecurityException or UnauthorizedAccessException or System.IO.IOException) { return null; }
	}

	[DllImport("user32.dll")] private static extern bool IsWindow(nint window);
	[DllImport("user32.dll")] private static extern bool IsIconic(nint window);
	[DllImport("user32.dll")] private static extern bool ShowWindow(nint window, int command);
	[DllImport("user32.dll")] private static extern bool AllowSetForegroundWindow(uint processId);
	[DllImport("user32.dll")] private static extern bool BringWindowToTop(nint window);
	[DllImport("user32.dll")] private static extern bool SetForegroundWindow(nint window);
	[DllImport("user32.dll")] private static extern nint GetForegroundWindow();
	[DllImport("user32.dll")] private static extern void SwitchToThisWindow(nint window, bool altTab);
}
