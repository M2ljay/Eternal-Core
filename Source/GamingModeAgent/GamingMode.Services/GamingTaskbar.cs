using System;
using System.IO;

namespace GamingMode.Services;

// Eternal Core 3.3.12: the Windows taskbar is hidden while Gaming Mode is on (gaming.hideTaskbarInGamingMode, on by
// default) and shown again in Desktop Mode, when the agent exits and when it starts after a crash. Never leave a user
// with a hidden taskbar on the desktop.
//
// Why not SteamTaskbarFullscreenService: that one declares only a verified Big Picture window fullscreen
// (ITaskbarList2::MarkFullscreenWindow) while it is in front, and by design never changes the taskbar itself. Hiding the
// taskbar behind every game and launcher is a different, simpler thing, done here beside it on the same mode events.
//
// How: ShowWindow(SW_HIDE) on Explorer's taskbars (Shell_TrayWnd, Shell_SecondaryTrayWnd). Nothing is persisted in
// Windows: no auto-hide setting, no registry value, no work-area change. Restarting Explorer or signing out always
// brings the taskbar back, whatever happened to the agent. A marker file (taskbar-hidden.json next to config.json) says
// Core hid it, so an agent that starts after a crash shows it again outside Gaming Mode. Explorer re-shows its taskbar
// on some events; the service re-checks every couple of seconds while it should stay hidden. Holding the Windows key for
// Windows (the escape hatch, WindowsKeyMenu.cs) shows it for EscapeHatchFor.
//
// Pure: this policy decides; GamingTaskbarService (GamingTaskbar.Windows.cs) does the window calls.
internal enum TaskbarAction { Leave, Hide, Show }

internal readonly record struct TaskbarInputs(
	bool Enabled,
	bool GamingMode,
	bool ModeChanging,
	bool Stopping,
	bool HiddenByCore,          // Core hid it (in this run, or the marker from an earlier one)
	bool TaskbarPresent,        // Explorer's taskbar window exists (not during the Explorer-free trial)
	bool TaskbarVisible,
	long Now,
	long ShowUntil);            // the escape hatch: shown until this tick (0: not)

internal static class GamingTaskbarPolicy
{
	internal static readonly TimeSpan CheckEvery = TimeSpan.FromSeconds(2);
	internal static readonly TimeSpan EscapeHatchFor = TimeSpan.FromMinutes(2);
	internal const string MarkerFileName = "taskbar-hidden.json";

	internal static TaskbarAction Decide(TaskbarInputs input)
	{
		bool wantHidden = input.Enabled && input.GamingMode && !input.Stopping && !(input.ShowUntil != 0 && input.Now < input.ShowUntil);
		if (!wantHidden)
			// Only a taskbar Core hid is shown again: a user's own auto-hide or tools are left alone.
			return input.HiddenByCore ? TaskbarAction.Show : TaskbarAction.Leave;
		// Mid-switch the next mode decides; Explorer may be restarting.
		if (input.ModeChanging || !input.TaskbarPresent) return TaskbarAction.Leave;
		return input.TaskbarVisible ? TaskbarAction.Hide : TaskbarAction.Leave;
	}

	// 3.3.13 (TV, 14:46:19: "Taskbar shown again" 6 s after a Windows key tap): why the taskbar is shown, for the log.
	// A tap never shows it (WindowsKeyMenu.cs: TapToMenu raises only the menu request); a hold of the key for two
	// seconds does (the escape hatch), and so does Core's state saying the PC is not in Gaming Mode.
	internal static string ShowReason(TaskbarInputs input)
	{
		if (input.Stopping) return "the agent is stopping";
		if (!input.Enabled) return "hiding it is turned off in settings";
		if (!input.GamingMode) return "Core's saved mode is not Gaming";
		if (input.ShowUntil != 0 && input.Now < input.ShowUntil) return "the Windows key was held for Windows (shown for 2 minutes)";
		return "unknown";
	}

	// The marker: written when Core hides the taskbar, removed once it is shown again.
	internal static bool MarkerExists(string configDirectory) => File.Exists(Path.Combine(configDirectory, MarkerFileName));

	internal static void WriteMarker(string configDirectory, DateTimeOffset now)
	{
		Directory.CreateDirectory(configDirectory);
		File.WriteAllText(Path.Combine(configDirectory, MarkerFileName), $"{{\"hiddenAt\":\"{now:O}\"}}");
	}

	internal static void DeleteMarker(string configDirectory)
	{
		try { File.Delete(Path.Combine(configDirectory, MarkerFileName)); }
		catch (Exception error) when (error is IOException or UnauthorizedAccessException) { }
	}
}
