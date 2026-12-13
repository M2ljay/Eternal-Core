using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using Microsoft.Win32;
using Playhub.Shared;

namespace GamingMode.Services;

// Core 3.5.1 (docs/eternal/BACKUP.md): the Windows half of the whole-console backup's discovery, shared by the agent
// (backups) and GamingMode.exe console-restore (the restore run). Reads only what Core already reads elsewhere: the
// user folders, Steam's folder, the signed-in account (registry and loginusers.vdf, per-account flags only, as Console
// guards read it), EmuDeck's settings.ps1 and the emulators EmulatorProbes locates. No setting value is logged.
internal static class ConsoleBackupDiscovery
{
	internal static string LocalAppData => Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);

	// Where the current version of every file a restore replaces is kept first (on this PC, never on the share).
	internal static string SafetyRoot() => Path.Combine(LocalAppData, "Playhub", "console-restore");

	internal static string? AccountId(string? steamRoot)
	{
		try
		{
			object? active;
			using (RegistryKey? key = Registry.CurrentUser.OpenSubKey(@"Software\Valve\Steam\ActiveProcess")) active = key?.GetValue("ActiveUser");
			var users = new List<(string, bool)>();
			string? file = steamRoot is null ? null : Path.Combine(steamRoot, "config", "loginusers.vdf");
			if (file is not null && File.Exists(file) && new FileInfo(file).Length < 256 * 1024)
				users.AddRange(SteamSignInPolicy.ParseLoginUsers(File.ReadAllText(file)).Select(user => (user.SteamId, user.MostRecent)));
			return ConsoleBackupDiscoveryPolicy.AccountId(active, users);
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException or System.Security.SecurityException) { return null; }
	}

	internal static IReadOnlyList<ConsoleSource> Current(string? steamRoot)
	{
		string appData = Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData);
		string profile = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
		var emulators = new List<ConsoleEmulatorConfig>();
		foreach ((string id, string exe) in EmulatorProbes.Locate())
			if (EmulatorCatalog.All.FirstOrDefault(def => def.Id == id) is { } def) emulators.Add(ConsoleBackupDiscoveryPolicy.Config(def, exe));
		return ConsoleBackup.Sources(appData, LocalAppData, profile, steamRoot, AccountId(steamRoot), EmulatorProbes.EmuDeckSettings(), emulators);
	}

	internal static bool SteamRunning()
	{
		foreach (string name in new[] { "steam", "steamwebhelper" })
		{
			Process[] processes = Process.GetProcessesByName(name);
			try { if (processes.Length > 0) return true; }
			finally { foreach (Process process in processes) process.Dispose(); }
		}
		return false;
	}
}

// GamingMode.exe console-restore: the restore itself, run while Steam and the agent are stopped (the agent hands over
// through console-restore-request.json, stops Steam, starts this run and exits). It waits for the agent to be gone,
// restores (ConsoleBackup.Restore: verify, safety copy, staged writes, every write hashed), writes
// console-restore-result.json and starts the agent again with its own entry; the agent then brings Steam back.
internal static class ConsoleRestoreRun
{
	internal static int Run()
	{
		AppPaths paths = AppPaths.Create();
		Directory.CreateDirectory(paths.ConfigDirectory);
		var logger = new FileLogger(paths.LogPath);
		ConsoleRestoreRequest? request = ConsoleRestoreHandoff.TakeRequest(paths.ConfigDirectory, DateTimeOffset.Now);
		if (request is null) { logger.Info("Console restore: no fresh request; nothing was done."); return 2; }
		string code = "unexpected";
		ConsoleRestoreResult? result = null;
		try
		{
			if (!WaitForExit(request.AgentProcessId, TimeSpan.FromSeconds(90))) code = "agent-running";
			else
			{
				for (int i = 0; i < 60 && ConsoleBackupDiscovery.SteamRunning(); i++) System.Threading.Thread.Sleep(500);
				if (ConsoleBackupDiscovery.SteamRunning()) code = "steam-running";
				else
				{
					string? steamRoot = SteamInstallationPath.FindRoot();
					var sources = ConsoleBackupDiscovery.Current(steamRoot).ToDictionary(source => source.Key, source => source.Path, StringComparer.Ordinal);
					logger.Info($"Console restore: restoring backup {request.Name} with Steam and the agent stopped.");
					result = ConsoleBackup.Restore(request.MachineFolder, request.Name, sources, ConsoleBackupDiscovery.SafetyRoot(), DateTimeOffset.Now);
					code = result.Code;
					logger.Info($"Console restore: {result.Code}; {result.Restored} written, {result.Unchanged} unchanged, {result.KeptCurrent} kept as they are now, "
						+ $"{result.MissingSource} with no place on this PC" + (result.SafetyFolder is null ? "." : $"; the replaced files are kept in {result.SafetyFolder}."));
				}
			}
		}
		catch (Exception error)
		{
			logger.Error("Console restore failed.", error);
			code = "unexpected";
		}
		try
		{
			ConsoleRestoreHandoff.WriteResult(paths.ConfigDirectory, new ConsoleRestoreRecord(request.Name, code == "restored", code, DateTimeOffset.Now,
				result?.Restored ?? 0, result?.Unchanged ?? 0, result?.KeptCurrent ?? 0, result?.SafetyFolder is not null));
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException) { logger.Error("Console restore: the result could not be written.", error); }
		if (code != "agent-running") StartAgent(request.AgentArguments, logger);
		return code == "restored" ? 0 : 1;
	}

	private static bool WaitForExit(int processId, TimeSpan limit)
	{
		try
		{
			using Process process = Process.GetProcessById(processId);
			if (!string.Equals(process.ProcessName, "GamingMode", StringComparison.OrdinalIgnoreCase)) return true;
			return process.WaitForExit((int)limit.TotalMilliseconds);
		}
		catch (ArgumentException) { return true; }
		catch (InvalidOperationException) { return true; }
	}

	private static void StartAgent(IReadOnlyList<string> arguments, FileLogger logger)
	{
		try
		{
			string exe = Environment.ProcessPath ?? "";
			using Process? started = Process.Start(new ProcessStartInfo(exe, string.Join(" ", ConsoleRestoreHandoff.RestartArguments(arguments)))
			{
				UseShellExecute = false,
				CreateNoWindow = true,
				WindowStyle = ProcessWindowStyle.Hidden,
				WorkingDirectory = Path.GetDirectoryName(exe) ?? "",
			});
		}
		catch (Exception error) when (error is System.ComponentModel.Win32Exception or InvalidOperationException or IOException)
		{ logger.Error("Console restore: the agent could not be started again.", error); }
	}
}
