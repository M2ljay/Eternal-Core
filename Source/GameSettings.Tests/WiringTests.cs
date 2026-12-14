using System.Text.RegularExpressions;

static class WiringTests
{
	static string Source(string file) => File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "..", "..", "..", "..", file));
	static string Agent(string file) => Source(Path.Combine("GamingModeAgent", "GamingMode.Services", file));

	internal static void Run(Action<bool, string> check)
	{
		string host = Agent("MarkIIIHost.OptiScaler.cs");
		check(Regex.Matches(host, @"app\.Map(Get|Post)\(""/core/game/optiscaler").Count == 3, "Wiring: three routes");
		check(Regex.Matches(host, @"if \(!Local\(context\)\) return Results\.StatusCode\(403\);").Count == 3, "Wiring: every route is local only");
		check(Agent("MarkIIIHost.cs").Contains("MapOptiScaler(app);"), "Wiring: the routes are mapped");
		int gate = host.IndexOf("if (antiCheat.Protected) { _logger.Info", StringComparison.Ordinal);
		check(gate > 0 && gate < host.IndexOf("OptiScalerFiles.Install(", StringComparison.Ordinal) && gate < host.IndexOf("EnsureCachedAsync(", StringComparison.Ordinal),
			"Wiring: the anti-cheat gate is checked again just before anything is downloaded or copied");
		check(host.Contains("RunningAppId() == appId) return \"close-the-game\""), "Wiring: never while the game runs");
		string all = host + Agent("OptiScaler.cs") + Agent("OptiScaler.Files.cs") + Agent("OptiScaler.Windows.cs");
		foreach (string banned in new[] { "WriteProcessMemory", "CreateRemoteThread", "VirtualAllocEx", "SetWindowsHookEx", "LoadLibrary", "Process.Start", "SendInput" })
			check(!all.Contains(banned, StringComparison.Ordinal), $"Wiring: nothing injected or started ({banned})");
		string windows = Agent("OptiScaler.Windows.cs");
		check(windows.Contains("OptiScalerSource.Verify(asset, project, downloaded)") && windows.IndexOf("OptiScalerSource.Verify(", StringComparison.Ordinal) < windows.IndexOf("EmulatorUpdater.Extract(", StringComparison.Ordinal),
			"Wiring: verified before it is unpacked");
		check(windows.Contains("EmulatorUpdater.DownloadAsync(asset.Url"), "Wiring: the download goes through the GitHub-only downloader");
		// Core never carries OptiScaler's binaries.
		string repo = Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "..", "..", "..", "..", ".."));
		var shipped = Directory.EnumerateFiles(Path.Combine(repo, "Source"), "*", new EnumerationOptions { RecurseSubdirectories = true, IgnoreInaccessible = true })
			.Where(path => !path.Contains(Path.DirectorySeparatorChar + "node_modules" + Path.DirectorySeparatorChar) && !path.Contains(Path.DirectorySeparatorChar + "bin" + Path.DirectorySeparatorChar + "Release"))
			.Select(Path.GetFileName).Where(name => name is not null && (name.StartsWith("OptiScaler", StringComparison.OrdinalIgnoreCase) || name.StartsWith("Optiscaler_", StringComparison.OrdinalIgnoreCase))
				&& (name.EndsWith(".dll", StringComparison.OrdinalIgnoreCase) || name.EndsWith(".7z", StringComparison.OrdinalIgnoreCase) || name.EndsWith(".asi", StringComparison.OrdinalIgnoreCase))).ToList();
		check(shipped.Count == 0, "Wiring: no OptiScaler binary in the repository");
	}
}
