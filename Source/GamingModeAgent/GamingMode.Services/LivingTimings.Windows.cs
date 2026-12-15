using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Threading.Tasks;

namespace GamingMode.Services;

// Eternal Core 3.5.7: the Windows half of the living-room timings (LivingTimings.cs). Samples the foreground window every
// LivingTimingPolicy.SampleEvery during a cold boot and a mid-game wake, names any Windows UI among them, and writes one
// record per event to %APPDATA%\GamingMode\living-timings.json (GET /core/living/timings). It only reads: no window is
// touched, nothing is sent to a game. Each watch ends on its own (the limit), so a missed signal costs one record.
internal static class LivingTimingRecorder
{
	internal static string? FilePath()
	{
		string? folder = BootHandoffWriter.Folder ?? (Environment.GetEnvironmentVariable("APPDATA") is { Length: > 0 } appData ? System.IO.Path.Combine(appData, "GamingMode") : null);
		return folder is null ? null : System.IO.Path.Combine(folder, LivingTimingPolicy.FileName);
	}

	private static long NowUnixMs() => DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();

	private static void Write(FileLogger logger, LivingTiming record)
	{
		string? path = FilePath();
		bool saved = path is not null && LivingTimingPolicy.Record(path, record);
		logger.Info(LivingTimingPolicy.Describe(record) + (saved ? "" : " (not saved)"));
	}

	// A cold boot: called once at the agent's start when it shows the boot splash.
	internal static void WatchBoot(FileLogger logger)
	{
		long uptime = Environment.TickCount64;
		if (!LivingTimingPolicy.IsColdBoot(uptime)) { logger.Info($"Living room timings: not a cold boot (Windows started {uptime / 1000} s before the agent); no boot record."); return; }
		long windowsStartUnixMs = NowUnixMs() - uptime;
		_ = Task.Run(async () =>
		{
			try
			{
				IReadOnlyList<string> seen = Array.Empty<string>();
				var clock = Stopwatch.StartNew();
				long? handedOffUnixMs = null;
				TimeSpan? reached = null;
				var names = new Dictionary<int, string>();
				while (clock.Elapsed < LivingTimingPolicy.BootWatchLimit)
				{
					seen = LivingTimingPolicy.Seen(seen, ForegroundUi(names));
					string? state = BootHandoffWriter.BootState;
					if (reached is null && state is "handedOff" or "skipped")
					{
						reached = clock.Elapsed;
						if (state == "handedOff") handedOffUnixMs = NowUnixMs();
					}
					if (reached is TimeSpan at && clock.Elapsed - at >= LivingTimingPolicy.AfterReached) break;
					await Task.Delay(LivingTimingPolicy.SampleEvery).ConfigureAwait(false);
				}
				Write(logger, LivingTimingPolicy.Boot(DateTimeOffset.Now, windowsStartUnixMs, BootHandoffWriter.BootStartedAt, handedOffUnixMs, seen));
			}
			catch (Exception error) { logger.Error("Living room timings: the boot watch failed.", error); }
		});
	}

	// A mid-game wake: started when the agent hears the resume with a game noted; Finish says how it ended.
	internal sealed class WakeWatch
	{
		private readonly long _resumeTick = Environment.TickCount64;
		private long? _toFront;
		private string? _outcome;
		private int _finished;
		internal long SinceResumeMs => Environment.TickCount64 - _resumeTick;

		internal WakeWatch(FileLogger logger)
		{
			_ = Task.Run(async () =>
			{
				try
				{
					IReadOnlyList<string> seen = Array.Empty<string>();
					var clock = Stopwatch.StartNew();
					TimeSpan? reached = null;
					var names = new Dictionary<int, string>();
					while (clock.Elapsed < LivingTimingPolicy.WakeWatchLimit)
					{
						seen = LivingTimingPolicy.Seen(seen, ForegroundUi(names));
						if (reached is null && Volatile.Read(ref _finished) != 0) reached = clock.Elapsed;
						if (reached is TimeSpan at && clock.Elapsed - at >= LivingTimingPolicy.AfterReached) break;
						await Task.Delay(LivingTimingPolicy.SampleEvery).ConfigureAwait(false);
					}
					Write(logger, LivingTimingPolicy.Wake(DateTimeOffset.Now, _toFront, _outcome ?? "no-answer", seen));
				}
				catch (Exception error) { logger.Error("Living room timings: the wake watch failed.", error); }
			});
		}

		// game-front (the game came back in front), game-not-front, game-no-window, game-closed (Home), no-game.
		internal void Finish(string outcome, bool front)
		{
			if (Interlocked.Exchange(ref _finished, 1) != 0) return;
			_toFront = front ? SinceResumeMs : null;
			_outcome = outcome;
		}
	}

	// The foreground window's Windows UI label (LivingTimingPolicy.WindowsUi), or null.
	private static string? ForegroundUi(Dictionary<int, string> names)
	{
		try
		{
			nint window = GetForegroundWindow();
			if (window == 0) return null;
			var cls = new StringBuilder(256);
			GetClassName(window, cls, cls.Capacity);
			GetWindowThreadProcessId(window, out uint pid);
			if (!names.TryGetValue((int)pid, out string? name))
			{
				try { using Process process = Process.GetProcessById((int)pid); name = process.ProcessName; } catch { name = ""; }
				names[(int)pid] = name;
			}
			return LivingTimingPolicy.WindowsUi(cls.ToString(), name);
		}
		catch { return null; }
	}

	[DllImport("user32.dll")] private static extern nint GetForegroundWindow();
	[DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern int GetClassName(nint window, StringBuilder name, int capacity);
	[DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(nint window, out uint processId);
}
