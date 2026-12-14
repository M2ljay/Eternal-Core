using GamingMode.Services;

static class PlanTests
{
	// OptiScaler 0.9.5's archive (its file list as released).
	internal static readonly string[] Archive =
	{
		"!! README_EXTRACT ALL FILES TO GAME FOLDER !!.txt", "D3D12_Optiscaler/D3D12Core.dll", "Licenses/DirectX_LICENSE.txt", "Licenses/XeSS_LICENSE.txt",
		"OptiScaler.dll", "OptiScaler.ini", "amd_fidelityfx_dx12.dll", "amd_fidelityfx_framegeneration_dx12.dll", "amd_fidelityfx_framegeneration_vk.dll",
		"amd_fidelityfx_upscaler_dx12.dll", "amd_fidelityfx_upscaler_vk.dll", "amd_fidelityfx_vk.dll", "dlssg_to_fsr3_amd_is_better.dll", "fakenvapi.dll",
		"fakenvapi.ini", "libxell.dll", "libxess.dll", "libxess_dx11.dll", "libxess_fg.dll", "setup_linux.sh", "setup_windows.bat",
	};

	internal static void Run(Action<bool, string> check)
	{
		OptiInstallPlan plan = OptiScalerPolicy.PlanInstall(Archive, _ => false, _ => false);
		check(plan.Refused is null && plan.Proxy == "dxgi.dll", "Plan: dxgi.dll when the game has none");
		check(plan.Copies.Any(copy => copy.From == "OptiScaler.dll" && copy.To == "dxgi.dll"), "Plan: OptiScaler.dll goes in as the proxy");
		check(plan.Copies.Count == 16, "Plan: the proxy, the INI, 13 support files and D3D12_Optiscaler (16 copies)");
		check(!plan.Copies.Any(copy => copy.To.StartsWith("Licenses") || copy.To.EndsWith(".bat") || copy.To.EndsWith(".sh") || copy.To.StartsWith("!!")), "Plan: never the setup scripts, readme or Licenses folder");
		check(plan.NewDirs.SequenceEqual(new[] { "D3D12_Optiscaler" }) && plan.Backups.Count == 0, "Plan: the folder it creates, nothing to back up");
		OptiInstallPlan taken = OptiScalerPolicy.PlanInstall(Archive, name => name is "dxgi.dll" or "fakenvapi.dll", _ => false);
		check(taken.Proxy == "winmm.dll", "Plan: a dxgi.dll already there (ReShade, the game's own) is left alone: winmm.dll instead");
		check(taken.Backups.SequenceEqual(new[] { "fakenvapi.dll" }), "Plan: a file it does replace is backed up first");
		OptiInstallPlan nested = OptiScalerPolicy.PlanInstall(Archive.Select(path => "OptiScaler_0.9.5/" + path).ToArray(), _ => false, _ => false);
		check(nested.Copies.Count == 16 && nested.Copies.Any(copy => copy.From == @"OptiScaler_0.9.5\OptiScaler.dll" && copy.To == "dxgi.dll"), "Plan: a single top folder in the archive is stripped");
		check(OptiScalerPolicy.PlanInstall(new[] { "../../evil.dll", "OptiScaler.dll" }, _ => false, _ => false).Copies.All(copy => !copy.To.Contains("..")), "Plan: nothing outside the game's folder");
		check(OptiScalerPolicy.PlanInstall(Archive, name => name == "OptiScaler.dll", _ => false).Refused == "optiscaler-already-there", "Plan: an OptiScaler someone else installed is not layered over");
		check(OptiScalerPolicy.PlanInstall(new[] { "readme.txt" }, _ => false, _ => false).Refused == "archive-without-optiscaler", "Plan: an archive without OptiScaler.dll is refused");

		check(OptiScalerPolicy.ChooseExe(new[] { (@"Game.exe", 2_000_000L), (@"Game\Binaries\Win64\Game-Win64-Shipping.exe", 90_000_000L), (@"Engine\Binaries\Win64\CrashReportClient.exe", 30_000_000L) }) == @"Game\Binaries\Win64\Game-Win64-Shipping.exe",
			"Exe: Unreal's shipping executable, not the launcher");
		check(OptiScalerPolicy.ChooseExe(new[] { (@"bin\game.exe", 50_000_000L), (@"UnityCrashHandler64.exe", 80_000_000L), (@"_CommonRedist\vcredist\vc_redist.x64.exe", 99_000_000L) }) == @"bin\game.exe", "Exe: crash handlers and redistributables are never the game");
		check(OptiScalerPolicy.ChooseExe(new[] { (@"a.exe", 9L), (@"b.exe", 99L) }, runningRelative: "a.exe") == "a.exe", "Exe: Steam's running process wins");

		var install = new OptiInstall
		{
			AppId = 1, ExeFolder = "x", BackupFolder = "y",
			Files = new() { new OptiFile("dxgi.dll", "aa"), new OptiFile("fakenvapi.dll", "bb", "fakenvapi.dll", "orig"), new OptiFile("libxess.dll", "cc"), new OptiFile("OptiScaler.ini", "dd") },
			Dirs = new() { "D3D12_Optiscaler", @"D3D12_Optiscaler\sub" },
		};
		var now = new Dictionary<string, string?> { ["dxgi.dll"] = "aa", ["fakenvapi.dll"] = "bb", ["libxess.dll"] = "changed", ["OptiScaler.ini"] = null };
		OptiRestorePlan restore = OptiScalerPolicy.PlanRestore(install, path => now[path], backup => backup == "fakenvapi.dll" ? "orig" : null);
		check(restore.Delete.SequenceEqual(new[] { "dxgi.dll", "fakenvapi.dll" }), "Restore: deletes only files still holding Core's bytes");
		check(restore.PutBack.SequenceEqual(new[] { ("fakenvapi.dll", "fakenvapi.dll") }), "Restore: the original goes back");
		check(restore.Kept.SequenceEqual(new[] { "libxess.dll" }), "Restore: a file changed since (a game update) is left and reported");
		check(restore.RemoveDirs[0] == @"D3D12_Optiscaler\sub", "Restore: folders deepest first");
		OptiRestorePlan badBackup = OptiScalerPolicy.PlanRestore(install, path => now[path], _ => "tampered");
		check(badBackup.PutBack.Count == 0 && badBackup.Kept.Any(item => item.StartsWith("fakenvapi.dll")), "Restore: a backup that changed is not put back");

		string json = OptiScalerPolicy.Serialize(install);
		check(OptiScalerPolicy.Deserialize(json) is { Files.Count: 4 }, "Manifest: written and read back");
		check(OptiScalerPolicy.Deserialize(json.Replace("libxess.dll", @"..\\..\\evil.dll")) is null, "Manifest: a path leaving the folder is refused");
		check(OptiScalerPolicy.ParseAction(new Dictionary<string, string?> { ["appId"] = "1091500", ["action"] = "install", ["confirm"] = "1" }) is (1091500, "install", true, null), "Request: install with the warning confirmed");
		check(OptiScalerPolicy.ParseAction(new Dictionary<string, string?> { ["appId"] = "1", ["action"] = "inject" }).Error == "bad-request", "Request: unknown actions refused");
		check(OptiScalerPolicy.ParseOption(new Dictionary<string, string?> { ["appId"] = "1", ["id"] = "fg", ["value"] = "optifg" }).Error is null
			&& OptiScalerPolicy.ParseOption(new Dictionary<string, string?> { ["appId"] = "1", ["id"] = "Upscalers", ["value"] = "anything" }).Error == "bad-request", "Request: only the rows' own values");
		check(OptiScalerPolicy.IsRdna4("AMD Radeon RX 9070 XT", null) && OptiScalerPolicy.IsRdna4(null, @"PCI\VEN_1002&DEV_7550") && !OptiScalerPolicy.IsRdna4("AMD Radeon RX 7900 XTX", @"PCI\VEN_1002&DEV_744C"), "FSR 4: offered on RDNA 4 only");
	}
}
