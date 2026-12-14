using System.Text;
using GamingMode.Services;

static class FilesTests
{
	internal static void Run(Action<bool, string> check)
	{
		string root = Path.Combine(Path.GetTempPath(), "core-gs-" + Guid.NewGuid().ToString("N"));
		try { Body(root, check); }
		finally { try { Directory.Delete(root, true); } catch (IOException) { } }
	}

	static void Write(string path, string text) { Directory.CreateDirectory(Path.GetDirectoryName(path)!); File.WriteAllText(path, text, new UTF8Encoding(false)); }

	static void Body(string root, Action<bool, string> check)
	{
		string extracted = Path.Combine(root, "cache", "files");
		foreach (string file in PlanTests.Archive) Write(Path.Combine(extracted, file.Replace('/', Path.DirectorySeparatorChar)), file == "OptiScaler.ini" ? IniTests.Ini : "release:" + file);
		string game = Path.Combine(root, "common", "Game");
		string exeFolder = Path.Combine(game, "bin");
		Write(Path.Combine(exeFolder, "Game.exe"), "MZ game");
		Write(Path.Combine(exeFolder, "dxgi.dll"), "reshade");      // another mod's proxy: left alone
		Write(Path.Combine(exeFolder, "fakenvapi.dll"), "original"); // the game's own file: backed up, replaced, put back
		string backups = Path.Combine(root, "backups");
		var now = new DateTimeOffset(2026, 12, 13, 21, 0, 0, TimeSpan.Zero);
		var log = new List<string>();

		(OptiInstall? install, string result) = OptiScalerFiles.Install(1091500, game, exeFolder, extracted, "0.9.5", "Optiscaler_0.9.5-final.20261116.7z", ReleaseTests.Sha095,
			"github-digest+core-known", backups, now, new Dictionary<string, string> { ["fg"] = "optifg" }, log.Add);
		check(result == "installed" && install is not null, "Files: installed into the executable's folder");
		check(install!.Proxy == "winmm.dll" && File.ReadAllText(Path.Combine(exeFolder, "winmm.dll")) == "release:OptiScaler.dll", "Files: OptiScaler.dll copied as winmm.dll");
		check(File.ReadAllText(Path.Combine(exeFolder, "dxgi.dll")) == "reshade", "Files: the other mod's dxgi.dll untouched");
		string backup = Path.Combine(install.BackupFolder, "fakenvapi.dll");
		check(File.Exists(backup) && File.ReadAllText(backup) == "original" && File.ReadAllText(Path.Combine(exeFolder, "fakenvapi.dll")) == "release:fakenvapi.dll", "Files: the original backed up before it was replaced");
		check(!install.BackupFolder.StartsWith(game, StringComparison.Ordinal), "Files: backups live in Core's folder, not the game's");
		check(install.Files.Count == 16 && install.Files.All(file => file.Sha256.Length == 64), "Files: every file Core wrote recorded by SHA-256");
		check(OptiIni.Get(File.ReadAllText(Path.Combine(exeFolder, "OptiScaler.ini")), "FrameGen", "FGOutput") == "fsrfg" && install.Options["fg"] == "optifg", "Files: the carried-over choice is in the fresh INI");
		check(!Directory.EnumerateFiles(exeFolder, "*" + OptiScalerFiles.TempSuffix, SearchOption.AllDirectories).Any(), "Files: no temporary file left in the game's folder");

		// A row changed after OptiScaler's own menu saved its INI: the user's version is kept in the backup folder first.
		File.AppendAllText(Path.Combine(exeFolder, "OptiScaler.ini"), "\r\n[Menu]\r\nScale=1.2\r\n");
		(OptiInstall? edited, string? error) = OptiScalerFiles.SetOption(install, "sharpness", "0.6", now, log.Add);
		check(error is null && edited is not null && OptiScalerFiles.ReadOptions(edited)!["sharpness"] == "0.6", "Files: a row writes the INI");
		check(Directory.EnumerateFiles(install.BackupFolder, "OptiScaler.ini.*.user").Any(), "Files: an INI changed outside Core is copied aside before Core edits it");
		install = edited!;

		// The game updated one of the libraries meanwhile: Restore leaves it.
		File.WriteAllText(Path.Combine(exeFolder, "libxess.dll"), "game update");
		(bool ok, IReadOnlyList<string> kept) = OptiScalerFiles.Restore(install, log.Add);
		check(ok && kept.SequenceEqual(new[] { "libxess.dll" }), "Restore: reports the file changed since install");
		check(!File.Exists(Path.Combine(exeFolder, "winmm.dll")) && !File.Exists(Path.Combine(exeFolder, "OptiScaler.ini")) && !Directory.Exists(Path.Combine(exeFolder, "D3D12_Optiscaler")), "Restore: Core's files and folder are gone (the INI too, Core's edits included)");
		check(File.ReadAllText(Path.Combine(exeFolder, "fakenvapi.dll")) == "original", "Restore: the original is back");
		check(File.ReadAllText(Path.Combine(exeFolder, "libxess.dll")) == "game update" && File.ReadAllText(Path.Combine(exeFolder, "dxgi.dll")) == "reshade" && File.Exists(Path.Combine(exeFolder, "Game.exe")),
			"Restore: nothing Core did not install is deleted");

		// A failed backup changes nothing in the game's folder.
		string locked = Path.Combine(root, "common", "Locked", "bin");
		Write(Path.Combine(locked, "fakenvapi.dll"), "original");
		Write(Path.Combine(backups, "7-20261213-210000", "fakenvapi.dll"), "an older backup in the way");
		(OptiInstall? none, string refused) = OptiScalerFiles.Install(7, Path.GetDirectoryName(locked)!, locked, extracted, "0.9.5", "a.7z", ReleaseTests.Sha095, "x", backups, now, null, log.Add);
		check(none is null && refused == "backup-failed" && Directory.GetFiles(locked).Length == 1 && File.ReadAllText(Path.Combine(locked, "fakenvapi.dll")) == "original", "Files: a backup that cannot be made leaves the game as it was");
	}
}
