
// The agent's console backup wiring builds only on Windows (CI); its shape is checked here from the sources, and its
// pure half (ConsoleBackupDiscovery.cs) runs in Source/CoreHealth.Tests with the emulator catalogue.
internal static class WiringTests
{
	private static string Source(string relative) =>
		File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "..", "..", "..", "..", relative.Replace('/', Path.DirectorySeparatorChar)));

	internal static void Run(Action<bool, string> check)
	{
		// The agent's routes and the restore run, from the sources.
		string host = Source("GamingModeAgent/GamingMode.Services/MarkIIIHost.ConsoleBackup.cs");
		string main = Source("GamingModeAgent/GamingMode.Services/MarkIIIHost.cs");
		string program = Source("GamingModeAgent/GamingMode/Program.cs");
		string windows = Source("GamingModeAgent/GamingMode.Services/ConsoleBackupDiscovery.Windows.cs");
		string project = Source("GamingModeAgent/GamingMode.csproj");
		check(main.Contains("MapConsoleBackup(app);", StringComparison.Ordinal), "the agent maps the backup routes");
		foreach (string route in new[] { "\"/core/backup/state\"", "\"/core/backup/settings\"", "\"/core/backup/run\"", "\"/core/backup/restore\"" })
			check(host.Split(route).Length == 2, $"{route} is mapped exactly once");
		var allAgent = Directory.EnumerateFiles(Path.Combine(AppContext.BaseDirectory, "..", "..", "..", "..", "GamingModeAgent"), "*.cs", SearchOption.AllDirectories).Select(File.ReadAllText).ToList();
		check(allAgent.Count(text => text.Contains("\"/core/backup/", StringComparison.Ordinal)) == 1, "no other agent file maps a backup route");
		check(host.Contains("if (!Local(context)) return Results.StatusCode(403);", StringComparison.Ordinal) && host.Split("if (!Local(context))").Length == 7, "every backup route answers loopback only");
		check(host.Contains("confirm\"].ToString() != \"1\"", StringComparison.Ordinal), "a restore needs confirm=1");
		check(host.Split("if (GameRunning())").Length >= 3, "neither a backup nor a restore starts during a game");
		check(host.IndexOf("ConsoleBackup.Verify(", StringComparison.Ordinal) < host.IndexOf("StopSteamAsync", StringComparison.Ordinal), "the backup is verified before Steam is closed");
		check(host.IndexOf("WriteRequest(", StringComparison.Ordinal) < host.IndexOf("StopApplication()", StringComparison.Ordinal), "the hand-off is written before the agent exits");
		check(program.Contains("ConsoleRestoreHandoff.Command]) return ConsoleRestoreRun.Run();", StringComparison.Ordinal), "GamingMode.exe console-restore runs the restore, isolated from the agent");
		check(program.IndexOf("ConsoleRestoreRun.Run()", StringComparison.Ordinal) < program.IndexOf("MainAsync(args)", StringComparison.Ordinal), "the restore run never takes the agent's place");
		check(windows.Contains("UseShellExecute = false", StringComparison.Ordinal) && windows.Contains("CreateNoWindow = true", StringComparison.Ordinal), "the agent comes back with no window");
		check(project.Contains("../Shared/ConsoleBackup.cs", StringComparison.Ordinal), "the agent compiles the shared backup");
		check(!host.Contains("ReadAllText", StringComparison.Ordinal) && !windows.Contains("Token\"", StringComparison.Ordinal), "the agent's backup code reads no settings value itself");
	}
}
