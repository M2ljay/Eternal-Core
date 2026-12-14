using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace GamingMode.Services;

// Eternal Core 3.5.4, Core game settings (docs/eternal/GAME-SETTINGS.md, "OptiScaler"): OptiScaler per game, opt-in, on
// Windows. OptiScaler (github.com/optiscaler/OptiScaler, GPL-3.0) is a DLL that a game loads in place of a system DLL it
// already loads (dxgi.dll, winmm.dll, version.dll... "the proxy"), with OptiScaler.ini and its support libraries next to
// the game's executable. Core never bundles it: the agent downloads the official release from GitHub on demand, checks
// its SHA-256 against a hash GitHub or the project published, caches it, and copies it into the game's folder.
//
// The rules this file carries (pure; the Windows half is OptiScaler.Windows.cs, the routes MarkIIIHost.OptiScaler.cs):
//   - Never in a game with kernel anti-cheat: the same catalogue as the anti-cheat safe mode (AntiCheatCatalog), looked
//     for in the install folder, next to the executable and a few levels down, plus the user's "always protected" list.
//   - Backup first: every file Core is about to replace is copied out of the game's folder before it is touched.
//   - Restore puts the originals back and deletes only files Core installed whose bytes are still the ones Core wrote
//     (by SHA-256). Anything changed since (the game updated a DLL, OptiScaler's menu saved its INI) is left and reported.
//   - Nothing is ever injected: the game loads the proxy itself, as it would load the system DLL.
// The install-time choices (which files, the proxy name, which executable) learned from OptiScaler's own release
// (0.9.5: its file list and setup_windows.bat) and from Decky OptiScaler (BSD-3-Clause; ideas, no code copied).

internal sealed record OptiFile(string Path, string Sha256, string? Backup = null, string? BackupSha256 = null);

internal sealed record OptiInstall
{
	public uint AppId { get; init; }
	public string Folder { get; init; } = "";
	public string ExeFolder { get; init; } = "";
	public string Proxy { get; init; } = OptiScalerPolicy.DefaultProxy;
	public string Version { get; init; } = "";
	public string Asset { get; init; } = "";
	public string ArchiveSha256 { get; init; } = "";
	public string Verification { get; init; } = "";
	public DateTimeOffset At { get; init; }
	public string BackupFolder { get; init; } = "";
	public List<OptiFile> Files { get; init; } = new();
	public List<string> Dirs { get; init; } = new();
	// The options Core set (id -> value), put back into a fresh INI after an update.
	public Dictionary<string, string> Options { get; init; } = new(StringComparer.Ordinal);
}

internal sealed record OptiCopy(string From, string To);

internal sealed record OptiInstallPlan(string Proxy, IReadOnlyList<OptiCopy> Copies, IReadOnlyList<string> Backups, IReadOnlyList<string> NewDirs, string? Refused);

internal sealed record OptiRestorePlan(IReadOnlyList<string> Delete, IReadOnlyList<(string Backup, string To)> PutBack, IReadOnlyList<string> Kept, IReadOnlyList<string> RemoveDirs);

internal sealed record OptiVerdict(bool Ok, string How, string? Expected, string? Refused);

// GitHub's release answer, read the way EmulatorUpdates.cs reads it (kept apart so this file builds alone in its tests).
internal sealed record OptiAsset(string Name, string Url, long Size, string? Digest);
internal sealed record OptiRelease(string Tag, bool Prerelease, IReadOnlyList<OptiAsset> Assets);

internal static class OptiScalerSource
{
	internal const string Repository = "optiscaler/OptiScaler";
	internal const string LatestUrl = "https://api.github.com/repos/optiscaler/OptiScaler/releases/latest";
	internal const string DownloadPrefix = "https://github.com/optiscaler/OptiScaler/releases/download/";
	internal const long MaxArchiveBytes = 400L * 1024 * 1024;

	// Release archives whose SHA-256 Core already knows, a second opinion beside GitHub's digest (never the only one when
	// GitHub gives a digest: the two must agree). 0.9.5's archive hash is the one Decky OptiScaler's runtime manifest
	// records for the official v0.9.5 asset (defaults/runtime-manifest.json, BSD-3-Clause); unverified against GitHub
	// from Core's build machine, which cannot reach GitHub's API.
	internal static readonly IReadOnlyDictionary<string, string> KnownArchives = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
	{
		["Optiscaler_0.9.5-final.20261116.7z"] = "77e3ed76bed04e1fb32bacb5a72799ff172f3da22ed5231c0cf3e84fe6761662",
	};

	private static readonly Regex ArchiveName = new(@"^optiscaler[^/\\]*\.(7z|zip)$", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

	// The release's OptiScaler archive: named Optiscaler*.7z/.zip, on GitHub's own download host for this repository, of a
	// plausible size. Prereleases are never offered (GitHub's /releases/latest skips them; a parsed one is refused too).
	// GitHub's /releases/latest answer; drafts and anything that does not parse answer null.
	internal static OptiRelease? ParseRelease(string? json)
	{
		if (string.IsNullOrEmpty(json) || json.Length > 2_000_000) return null;
		try
		{
			using JsonDocument document = JsonDocument.Parse(json);
			JsonElement root = document.RootElement;
			if (root.ValueKind != JsonValueKind.Object || !root.TryGetProperty("tag_name", out JsonElement tag) || tag.ValueKind != JsonValueKind.String) return null;
			if (root.TryGetProperty("draft", out JsonElement draft) && draft.ValueKind == JsonValueKind.True) return null;
			bool prerelease = root.TryGetProperty("prerelease", out JsonElement pre) && pre.ValueKind == JsonValueKind.True;
			var assets = new List<OptiAsset>();
			if (root.TryGetProperty("assets", out JsonElement list) && list.ValueKind == JsonValueKind.Array)
				foreach (JsonElement asset in list.EnumerateArray())
				{
					string? name = asset.TryGetProperty("name", out JsonElement n) && n.ValueKind == JsonValueKind.String ? n.GetString() : null;
					string? url = asset.TryGetProperty("browser_download_url", out JsonElement u) && u.ValueKind == JsonValueKind.String ? u.GetString() : null;
					long size = asset.TryGetProperty("size", out JsonElement s) && s.TryGetInt64(out long value) ? value : 0;
					string? digest = asset.TryGetProperty("digest", out JsonElement d) && d.ValueKind == JsonValueKind.String ? d.GetString() : null;
					if (name is not null && url is not null) assets.Add(new OptiAsset(name, url, size, digest));
				}
			return new OptiRelease(tag.GetString()!, prerelease, assets);
		}
		catch (JsonException) { return null; }
	}

	// GitHub's digest field is "sha256:<hex>".
	internal static string? GitHubSha256(string? digest) =>
		digest is not null && digest.StartsWith("sha256:", StringComparison.OrdinalIgnoreCase) && digest.Length == 71 && Regex.IsMatch(digest[7..], "^[0-9a-fA-F]{64}$") ? digest[7..].ToLowerInvariant() : null;

	// A checksum file the project attached beside the archive (<asset>.sha256, SHA256SUMS...): its hash for the archive.
	internal static OptiAsset? ChecksumAsset(OptiRelease release, OptiAsset asset) =>
		release.Assets.FirstOrDefault(other => string.Equals(other.Name, asset.Name + ".sha256", StringComparison.OrdinalIgnoreCase)
			|| string.Equals(other.Name, asset.Name + ".sha256sum", StringComparison.OrdinalIgnoreCase))
		?? release.Assets.FirstOrDefault(other => other.Name.ToLowerInvariant() is "sha256sums" or "sha256sums.txt" or "checksums.txt" or "sha256sum.txt");

	internal static string? ChecksumFor(string? text, string assetName, bool perAsset)
	{
		foreach (string raw in (text ?? "").Replace("\r\n", "\n", StringComparison.Ordinal).Split('\n'))
		{
			Match match = Regex.Match(raw.Trim(), @"^([0-9a-fA-F]{64})(?:\s+\*?(.+))?$", RegexOptions.CultureInvariant);
			if (!match.Success) continue;
			string name = match.Groups[2].Value.Trim().Replace('\\', '/');
			if ((perAsset && name.Length == 0) || (name.Length > 0 && string.Equals(name[(name.LastIndexOf('/') + 1)..], assetName, StringComparison.OrdinalIgnoreCase))) return match.Groups[1].Value.ToLowerInvariant();
		}
		return null;
	}

	internal static OptiAsset? PickAsset(OptiRelease release)
	{
		if (release.Prerelease) return null;
		return release.Assets.Where(asset => ArchiveName.IsMatch(asset.Name) && asset.Size > 0 && asset.Size <= MaxArchiveBytes
				&& asset.Url.StartsWith(DownloadPrefix, StringComparison.OrdinalIgnoreCase) && !asset.Url.Contains("..", StringComparison.Ordinal))
			.OrderBy(asset => asset.Name.EndsWith(".7z", StringComparison.OrdinalIgnoreCase) ? 0 : 1).FirstOrDefault();
	}

	// "v0.9.5" -> "0.9.5"; anything that is not a dotted version answers null (and is not offered).
	internal static string? Version(string? tag)
	{
		string value = (tag ?? "").Trim();
		if (value.StartsWith('v') || value.StartsWith('V')) value = value[1..];
		return Regex.IsMatch(value, @"^\d{1,3}(\.\d{1,4}){1,3}([.\-][A-Za-z0-9]{1,16})?$", RegexOptions.CultureInvariant) ? value : null;
	}

	internal static bool Newer(string? candidate, string? installed)
	{
		if (Version(candidate) is not { } a) return false;
		if (Version(installed) is not { } b) return true;
		int[] Parts(string value) => value.Split('.', '-').Select(part => int.TryParse(part, NumberStyles.None, CultureInfo.InvariantCulture, out int number) ? number : 0).ToArray();
		int[] x = Parts(a), y = Parts(b);
		for (int index = 0; index < Math.Max(x.Length, y.Length); index++)
		{
			int left = index < x.Length ? x[index] : 0, right = index < y.Length ? y[index] : 0;
			if (left != right) return left > right;
		}
		return false;
	}

	// The download is trusted only by a hash someone other than Core published: GitHub's digest of the uploaded asset, a
	// checksum file the project attached to the release, or Core's own table above. When more than one exists they must
	// agree; the downloaded bytes must match. No hash at all: refused (Core never installs an unverified DLL into a game).
	internal static OptiVerdict Verify(OptiAsset asset, string? projectSha256, string downloadedSha256)
	{
		string? github = GitHubSha256(asset.Digest);
		string? known = KnownArchives.TryGetValue(asset.Name, out string? pinned) ? pinned : null;
		string? project = projectSha256 is { Length: 64 } ? projectSha256.ToLowerInvariant() : null;
		var sources = new List<(string How, string Hash)>();
		if (github is not null) sources.Add(("github-digest", github));
		if (project is not null) sources.Add(("project-checksum", project));
		if (known is not null) sources.Add(("core-known", known));
		if (sources.Count == 0) return new(false, "none", null, "no-published-hash");
		if (sources.Select(source => source.Hash).Distinct(StringComparer.OrdinalIgnoreCase).Count() > 1) return new(false, string.Join("+", sources.Select(source => source.How)), null, "hash-conflict");
		string expected = sources[0].Hash;
		string how = string.Join("+", sources.Select(source => source.How));
		return string.Equals(expected, (downloadedSha256 ?? "").Trim(), StringComparison.OrdinalIgnoreCase)
			? new(true, how, expected, null)
			: new(false, how, expected, "hash-mismatch");
	}
}

internal static class OptiScalerPolicy
{
	internal const string DefaultProxy = "dxgi.dll";
	internal const string Ini = "OptiScaler.ini";
	internal const string Dll = "OptiScaler.dll";

	// The names a game may load OptiScaler under, in the order Core tries them (OptiScaler's setup_windows.bat offers
	// the same; dxgi first because nearly every DirectX game loads it). A name already taken by a file in the game's
	// folder (another mod, or the game's own) is skipped, so nothing is replaced unless every name is taken.
	internal static readonly IReadOnlyList<string> Proxies = new[] { "dxgi.dll", "winmm.dll", "version.dll", "dbghelp.dll", "d3d12.dll", "wininet.dll", "winhttp.dll" };

	// What Core copies from the release (beside OptiScaler.dll, renamed to the proxy): the INI, the support libraries the
	// INI's upscalers and frame generation load, and the D3D12_Optiscaler folder. Never the setup scripts, the readme or
	// the Licenses folder (documentation only; some games ship a "licenses" folder it would collide with).
	internal static readonly IReadOnlySet<string> Payload = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
	{
		Ini, "amd_fidelityfx_dx12.dll", "amd_fidelityfx_framegeneration_dx12.dll", "amd_fidelityfx_upscaler_dx12.dll",
		"amd_fidelityfx_vk.dll", "amd_fidelityfx_upscaler_vk.dll", "amd_fidelityfx_framegeneration_vk.dll",
		"dlssg_to_fsr3_amd_is_better.dll", "fakenvapi.dll", "fakenvapi.ini", "libxell.dll", "libxess.dll", "libxess_dx11.dll", "libxess_fg.dll",
	};

	internal const string PayloadFolder = "D3D12_Optiscaler";

	// Executables that are never the game (launchers, crash handlers, redistributables) and folders that never hold it.
	private static readonly IReadOnlySet<string> NotTheGame = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
	{
		"unitycrashhandler64.exe", "unitycrashhandler32.exe", "crashreportclient.exe", "crashhandler.exe", "uninstall.exe", "unins000.exe",
		"vcredist_x64.exe", "vcredist_x86.exe", "vc_redist.x64.exe", "vc_redist.x86.exe", "dxsetup.exe", "dxwebsetup.exe", "eossdk-win64-shipping.exe",
		"epicwebhelper.exe", "activationui.exe", "touchup.exe", "notification_helper.exe", "start_protected_game.exe", "easyanticheat_setup.exe",
		"easyanticheat_eos_setup.exe", "beservice.exe", "beservice_x64.exe", "ue4prereqsetup_x64.exe", "ueprereqsetup_x64.exe", "steamerrorreporter.exe",
	};

	private static readonly IReadOnlySet<string> NotGameFolders = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
	{
		"engine", "_commonredist", "commonredist", "directx", "dotnet", "vcredist", "redist", "installers", "support", "tools", "dxsetup",
		"easyanticheat", "easyanticheat_eos", "battleye", "__installer", "_redist", "prereqs",
	};

	// ---------- the game's executable ----------

	// The folder OptiScaler goes into is the one holding the game's executable. Candidates are paths relative to the
	// install folder with their size. Steam's running process (when it lives under the folder) wins; then an Unreal
	// "*-Win64-Shipping.exe" (the real game under Binaries\Win64, beside a small launcher at the top); then the largest
	// executable that is not a launcher, crash handler or redistributable, the shallowest first on a tie.
	internal static string? ChooseExe(IReadOnlyList<(string Relative, long Size)> candidates, string? runningRelative = null)
	{
		static string Norm(string path) => path.Replace('/', '\\').TrimStart('\\');
		var usable = candidates.Select(item => (Relative: Norm(item.Relative), item.Size))
			.Where(item => item.Relative.EndsWith(".exe", StringComparison.OrdinalIgnoreCase) && Safe(item.Relative)
				&& !NotTheGame.Contains(WindowsPath.Leaf(item.Relative))
				&& !item.Relative.Split('\\').SkipLast(1).Any(part => NotGameFolders.Contains(part)))
			.ToList();
		if (runningRelative is not null && usable.Any(item => string.Equals(item.Relative, Norm(runningRelative), StringComparison.OrdinalIgnoreCase)))
			return usable.First(item => string.Equals(item.Relative, Norm(runningRelative), StringComparison.OrdinalIgnoreCase)).Relative;
		var shipping = usable.Where(item => WindowsPath.Leaf(item.Relative).EndsWith("-Win64-Shipping.exe", StringComparison.OrdinalIgnoreCase)).OrderByDescending(item => item.Size).ToList();
		if (shipping.Count > 0) return shipping[0].Relative;
		return usable.OrderByDescending(item => item.Size).ThenBy(item => item.Relative.Count(c => c == '\\')).Select(item => item.Relative).FirstOrDefault();
	}

	// A relative path that stays inside its folder.
	internal static bool Safe(string relative)
	{
		string value = (relative ?? "").Replace('/', '\\');
		if (value.Length == 0 || value.StartsWith('\\') || value.Contains(':')) return false;
		return value.Split('\\').All(part => part.Length > 0 && part is not "." and not "..");
	}

	// ---------- anti-cheat ----------

	// Folder depth the marker walk goes below the install folder (Binaries\Win64\EasyAntiCheat is three).
	internal const int MarkerDepth = 3;
	internal const int MarkerFolderLimit = 400;

	// Refused when anything in the anti-cheat catalogue sits in the game's install folder, next to (or up to three levels
	// above) its executable, or anywhere up to MarkerDepth levels below the install folder; when the executable is on the
	// user's "always protected" list; or when "Treat every game as protected" is on. The safe mode's own on/off switch does
	// not matter here: it pauses Core's features, this rule protects the user's account.
	internal static AntiCheatVerdict AntiCheat(AntiCheatSettings settings, string installFolder, string? exePath,
		Func<string, IReadOnlyCollection<string>?> listFolder, Func<string, IReadOnlyCollection<string>?> listSubfolders)
	{
		if (settings.TreatEveryGameAsProtected) return new(true, "\"Treat every game as protected\" is on");
		if (exePath is not null)
		{
			HashSet<string> protectedNames = AntiCheatProtectionPolicy.NormalizedExecutables(settings.ProtectedExecutables);
			string name = AntiCheatProtectionPolicy.NormalizeExecutable(exePath);
			if (name.Length > 0 && protectedNames.Contains(name)) return new(true, $"{name}.exe is on the \"always protected\" list");
			if (AntiCheatFolderProbe.NearExecutable(exePath, listFolder) is { } near) return new(true, $"{near.Marker} ({near.Product}) found in {near.Folder}");
		}
		if (AntiCheatFolderProbe.InInstallFolder(installFolder, listFolder) is { } top) return new(true, $"{top.Marker} ({top.Product}) found in {top.Folder}");
		var queue = new Queue<(string Folder, int Depth)>();
		queue.Enqueue((WindowsPath.Normalize(installFolder), 0));
		int seen = 0;
		while (queue.Count > 0 && seen < MarkerFolderLimit)
		{
			(string folder, int depth) = queue.Dequeue();
			seen++;
			IReadOnlyCollection<string>? children;
			try { children = listSubfolders(folder); }
			catch { children = null; }
			foreach (string child in children ?? Array.Empty<string>())
			{
				string leaf = WindowsPath.Leaf(WindowsPath.Normalize(child));
				if (AntiCheatCatalog.FolderMarkers.TryGetValue(leaf, out string? product)) return new(true, $"{leaf} ({product}) found in {folder}");
				string path = WindowsPath.Combine(folder, leaf);
				if (depth + 1 < MarkerDepth) queue.Enqueue((path, depth + 1));
				else if (AntiCheatFolderProbe.InInstallFolder(path, listFolder) is { } deep) return new(true, $"{deep.Marker} ({deep.Product}) found in {deep.Folder}");
			}
			if (depth > 0 && AntiCheatFolderProbe.InInstallFolder(folder, listFolder) is { } hit) return new(true, $"{hit.Marker} ({hit.Product}) found in {hit.Folder}");
		}
		return AntiCheatVerdict.None;
	}

	// ---------- install ----------

	// The archive's files (relative, as extracted) mapped into the game's executable folder. A single top folder in the
	// archive is stripped. `exists` answers whether a target file is already in the game's folder (relative to it);
	// `ours` whether that file is one Core installed earlier (by hash; a leftover of a failed restore). The proxy is the
	// first name free in the folder; when the game already has OptiScaler installed by someone else (an OptiScaler.dll
	// or OptiScaler.ini Core did not write), Core refuses rather than layer a second copy.
	internal static OptiInstallPlan PlanInstall(IReadOnlyList<string> archiveFiles, Func<string, bool> exists, Func<string, bool> ours, string? proxy = null)
	{
		var files = archiveFiles.Select(path => path.Replace('/', '\\').TrimStart('\\')).Where(path => path.Length > 0).ToList();
		string? top = files.Count > 0 && files.All(path => path.Contains('\\')) && files.Select(path => path.Split('\\')[0]).Distinct(StringComparer.OrdinalIgnoreCase).Count() == 1 ? files[0].Split('\\')[0] : null;
		var relative = files.Select(path => (From: path, Inside: top is null ? path : path[(top.Length + 1)..])).Where(item => Safe(item.Inside)).ToList();
		if (!relative.Any(item => string.Equals(item.Inside, Dll, StringComparison.OrdinalIgnoreCase)))
			return new(proxy ?? DefaultProxy, Array.Empty<OptiCopy>(), Array.Empty<string>(), Array.Empty<string>(), "archive-without-optiscaler");
		foreach (string marker in new[] { Dll })
			if (exists(marker) && !ours(marker)) return new(proxy ?? DefaultProxy, Array.Empty<OptiCopy>(), Array.Empty<string>(), Array.Empty<string>(), "optiscaler-already-there");
		string chosen = proxy is not null && Proxies.Contains(proxy, StringComparer.OrdinalIgnoreCase) ? Proxies.First(name => string.Equals(name, proxy, StringComparison.OrdinalIgnoreCase))
			: Proxies.FirstOrDefault(name => !exists(name) || ours(name)) ?? DefaultProxy;
		var copies = new List<OptiCopy>();
		var dirs = new SortedSet<string>(StringComparer.OrdinalIgnoreCase);
		foreach ((string from, string inside) in relative)
		{
			string? to = null;
			if (string.Equals(inside, Dll, StringComparison.OrdinalIgnoreCase)) to = chosen;
			else if (!inside.Contains('\\') && Payload.Contains(inside)) to = inside;
			else if (inside.StartsWith(PayloadFolder + "\\", StringComparison.OrdinalIgnoreCase)) to = inside;
			if (to is null) continue;
			copies.Add(new OptiCopy(from, to));
			string? parent = WindowsPath.Parent("x:\\" + to);
			for (string? folder = parent; folder is not null && folder.Length > 3; folder = WindowsPath.Parent(folder)) dirs.Add(folder[3..]);
		}
		var backups = copies.Where(copy => exists(copy.To) && !ours(copy.To)).Select(copy => copy.To).ToList();
		return new(chosen, copies, backups, dirs.ToList(), null);
	}

	// ---------- restore ----------

	// What Restore does with a recorded install. `currentSha` answers the SHA-256 of a file in the game's folder now (null
	// when it is gone); `backupSha` the SHA-256 of a backup copy (null when the backup is missing).
	//   - A file still holding Core's bytes is deleted; when it replaced an original, the original goes back (its backup
	//     checked against the hash taken when it was made).
	//   - A file changed since Core wrote it is left as it is and reported; its original stays in the backup folder.
	//   - A file that is gone: its original goes back when Core replaced one.
	//   - The folders Core created are removed when empty, deepest first (the Windows half checks they are empty).
	internal static OptiRestorePlan PlanRestore(OptiInstall install, Func<string, string?> currentSha, Func<string, string?> backupSha)
	{
		var delete = new List<string>();
		var putBack = new List<(string, string)>();
		var kept = new List<string>();
		foreach (OptiFile file in install.Files)
		{
			if (!Safe(file.Path)) continue;
			string? now = currentSha(file.Path);
			bool coresBytes = now is not null && string.Equals(now, file.Sha256, StringComparison.OrdinalIgnoreCase);
			if (now is not null && !coresBytes) { kept.Add(file.Path); continue; }
			if (coresBytes) delete.Add(file.Path);
			if (file.Backup is { } backup && Safe(backup))
			{
				string? saved = backupSha(backup);
				if (saved is not null && string.Equals(saved, file.BackupSha256, StringComparison.OrdinalIgnoreCase)) putBack.Add((backup, file.Path));
				else kept.Add(file.Path + " (original's backup missing or changed)");
			}
		}
		var dirs = install.Dirs.Where(Safe).OrderByDescending(dir => dir.Count(c => c == '\\')).ThenByDescending(dir => dir.Length).ToList();
		return new(delete, putBack, kept, dirs);
	}

	// ---------- options (the main INI settings as rows) ----------

	internal static readonly IReadOnlyList<string> OptionIds = new[] { "dx12", "dx11", "vulkan", "fsr", "fg", "output", "sharpness" };

	internal static readonly IReadOnlyDictionary<string, IReadOnlyList<string>> OptionValues = new Dictionary<string, IReadOnlyList<string>>(StringComparer.Ordinal)
	{
		["dx12"] = new[] { "auto", "fsr", "xess" },
		["dx11"] = new[] { "auto", "fsr", "xess" },
		["vulkan"] = new[] { "auto", "fsr", "xess" },
		["fsr"] = new[] { "auto", "fsr4", "fsr31" },
		["fg"] = new[] { "auto", "off", "optifg" },
		["output"] = new[] { "off", "1.25", "1.5", "2.0" },
		["sharpness"] = new[] { "auto", "0.0", "0.2", "0.4", "0.6", "0.8", "1.0" },
	};

	// The INI keys each option writes (OptiScaler 0.9.5's OptiScaler.ini):
	//   dx12/dx11/vulkan: [Upscalers] Dx12Upscaler / Dx11Upscaler / VulkanUpscaler. "fsr" is FSR 3.X/4 (fsr31 on DX12;
	//     fsr31_12 on DX11 and Vulkan, the DX12 path that can run FSR 4), "xess" XeSS (xess_12 on DX11).
	//   fsr: [FSR] UpscalerIndex: 0 = FSR 4, 1 = FSR 3.1 (auto: FSR 4 on RDNA 4, FSR 3 elsewhere).
	//   fg: [FrameGen] Enabled, FGInput, FGOutput: OptiFG is the upscaler-fed frame generation with FSR FG output.
	//   output: [OutputScaling] Enabled, Multiplier.  sharpness: [Sharpness] OverrideSharpness, Sharpness (0.0-1.0).
	internal static IReadOnlyList<(string Section, string Key, string Value)>? Edits(string? option, string? choice)
	{
		string id = option ?? "", value = choice ?? "";
		if (!OptionValues.TryGetValue(id, out IReadOnlyList<string>? allowed) || !allowed.Contains(value, StringComparer.Ordinal)) return null;
		return id switch
		{
			"dx12" => new[] { ("Upscalers", "Dx12Upscaler", value switch { "fsr" => "fsr31", "xess" => "xess", _ => "auto" }) },
			"dx11" => new[] { ("Upscalers", "Dx11Upscaler", value switch { "fsr" => "fsr31_12", "xess" => "xess_12", _ => "auto" }) },
			"vulkan" => new[] { ("Upscalers", "VulkanUpscaler", value switch { "fsr" => "fsr31_12", "xess" => "xess", _ => "auto" }) },
			"fsr" => new[] { ("FSR", "UpscalerIndex", value switch { "fsr4" => "0", "fsr31" => "1", _ => "auto" }) },
			"fg" => value switch
			{
				"off" => new[] { ("FrameGen", "Enabled", "false"), ("FrameGen", "FGInput", "nofg"), ("FrameGen", "FGOutput", "nofg") },
				"optifg" => new[] { ("FrameGen", "Enabled", "true"), ("FrameGen", "FGInput", "upscaler"), ("FrameGen", "FGOutput", "fsrfg") },
				_ => new[] { ("FrameGen", "Enabled", "auto"), ("FrameGen", "FGInput", "auto"), ("FrameGen", "FGOutput", "auto") },
			},
			"output" => value == "off"
				? new[] { ("OutputScaling", "Enabled", "false"), ("OutputScaling", "Multiplier", "auto") }
				: new[] { ("OutputScaling", "Enabled", "true"), ("OutputScaling", "Multiplier", value) },
			"sharpness" => value == "auto"
				? new[] { ("Sharpness", "OverrideSharpness", "auto"), ("Sharpness", "Sharpness", "auto") }
				: new[] { ("Sharpness", "OverrideSharpness", "true"), ("Sharpness", "Sharpness", value) },
			_ => null,
		};
	}

	// The rows' values read back from an INI: what each option is now ("custom" when the INI holds something no row
	// writes, e.g. set by hand or by OptiScaler's own menu).
	internal static Dictionary<string, string> ReadOptions(string iniText)
	{
		string Get(string section, string key) => (OptiIni.Get(iniText, section, key) ?? "auto").Trim().ToLowerInvariant();
		var options = new Dictionary<string, string>(StringComparer.Ordinal);
		options["dx12"] = Get("Upscalers", "Dx12Upscaler") switch { "auto" or "" => "auto", "fsr31" => "fsr", "xess" => "xess", _ => "custom" };
		options["dx11"] = Get("Upscalers", "Dx11Upscaler") switch { "auto" or "" => "auto", "fsr31_12" => "fsr", "xess_12" => "xess", _ => "custom" };
		options["vulkan"] = Get("Upscalers", "VulkanUpscaler") switch { "auto" or "" => "auto", "fsr31_12" => "fsr", "xess" => "xess", _ => "custom" };
		options["fsr"] = Get("FSR", "UpscalerIndex") switch { "auto" or "" => "auto", "0" => "fsr4", "1" => "fsr31", _ => "custom" };
		(string enabled, string input, string output) = (Get("FrameGen", "Enabled"), Get("FrameGen", "FGInput"), Get("FrameGen", "FGOutput"));
		options["fg"] = (enabled, input, output) switch
		{
			("auto" or "", "auto" or "", "auto" or "") => "auto",
			("false", _, _) => "off",
			(_, "nofg", "nofg") => "off",
			("true", "upscaler", "fsrfg") => "optifg",
			_ => "custom",
		};
		string scaling = Get("OutputScaling", "Enabled");
		string multiplier = Get("OutputScaling", "Multiplier");
		options["output"] = scaling is "auto" or "" or "false" ? "off"
			: OptionValues["output"].Contains(multiplier, StringComparer.Ordinal) ? multiplier : "custom";
		string overrideSharpness = Get("Sharpness", "OverrideSharpness");
		string sharpness = Get("Sharpness", "Sharpness");
		options["sharpness"] = overrideSharpness is "auto" or "" or "false" ? "auto"
			: double.TryParse(sharpness, NumberStyles.Float, CultureInfo.InvariantCulture, out double amount) && OptionValues["sharpness"].Contains(amount.ToString("0.0", CultureInfo.InvariantCulture), StringComparer.Ordinal)
				? amount.ToString("0.0", CultureInfo.InvariantCulture) : "custom";
		return options;
	}

	// FSR 4 is offered only on RDNA 4 (Radeon RX 9000 series): Windows' display adapter name ("AMD Radeon RX 9070 XT") or
	// its PCI device id (Navi 48: 7550/7551, Navi 44: 7590). Elsewhere "Automatic" picks FSR 3 itself.
	internal static bool IsRdna4(string? adapterName, string? deviceId)
	{
		if (adapterName is not null && Regex.IsMatch(adapterName, @"Radeon\b.*\bRX\s*9\d{3}\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)) return true;
		return deviceId is not null && deviceId.Contains("VEN_1002", StringComparison.OrdinalIgnoreCase)
			&& Regex.IsMatch(deviceId, @"DEV_(7550|7551|7590)\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
	}

	// ---------- requests (POST /core/game/optiscaler, /core/game/optiscaler/option) ----------

	internal static readonly IReadOnlySet<string> Actions = new HashSet<string>(StringComparer.Ordinal) { "install", "update", "restore", "check" };

	internal static (uint AppId, string Action, bool Confirmed, string? Error) ParseAction(IReadOnlyDictionary<string, string?>? body)
	{
		if (body is null || body.Keys.Any(key => key is not ("appId" or "action" or "confirm"))) return (0, "", false, "bad-request");
		if (!body.TryGetValue("appId", out string? id) || !QuickSettingsPolicy.ValidAppId(id, out uint appId)) return (0, "", false, "bad-request");
		string action = body.TryGetValue("action", out string? value) ? value ?? "" : "";
		if (!Actions.Contains(action)) return (0, "", false, "bad-request");
		bool confirmed = body.TryGetValue("confirm", out string? confirm) && confirm is "1" or "true";
		return (appId, action, confirmed, null);
	}

	internal static (uint AppId, string Id, string Value, string? Error) ParseOption(IReadOnlyDictionary<string, string?>? body)
	{
		if (body is null || body.Keys.Any(key => key is not ("appId" or "id" or "value"))) return (0, "", "", "bad-request");
		if (!body.TryGetValue("appId", out string? text) || !QuickSettingsPolicy.ValidAppId(text, out uint appId)) return (0, "", "", "bad-request");
		string id = body.TryGetValue("id", out string? idText) ? idText ?? "" : "";
		string value = body.TryGetValue("value", out string? valueText) ? valueText ?? "" : "";
		return Edits(id, value) is null ? (0, "", "", "bad-request") : (appId, id, value, null);
	}

	// Install, update and restore wait for the game to be closed (its DLLs are loaded while it runs). Install needs the
	// warning confirmed every time; a game with anti-cheat is refused whatever is confirmed.
	internal static string? Refuse(string action, bool installed, bool gameRunning, bool confirmed, AntiCheatVerdict antiCheat, string? latestVersion, string? installedVersion)
	{
		if (action == "check") return null;
		if (gameRunning) return "close-the-game";
		return action switch
		{
			"install" when installed => "already-installed",
			"install" when antiCheat.Protected => "anti-cheat",
			"install" when !confirmed => "confirm",
			"update" when !installed => "not-installed",
			"update" when antiCheat.Protected => "anti-cheat",
			"update" when latestVersion is null || !OptiScalerSource.Newer(latestVersion, installedVersion) => "current",
			"restore" when !installed => "not-installed",
			_ => null,
		};
	}

	// ---------- the manifest Core keeps per game (%APPDATA%\GamingMode\optiscaler\<appId>.json) ----------

	private static readonly JsonSerializerOptions Json = new() { WriteIndented = true, PropertyNamingPolicy = JsonNamingPolicy.CamelCase };

	internal static string Serialize(OptiInstall install) => JsonSerializer.Serialize(install, Json);

	internal static OptiInstall? Deserialize(string? text)
	{
		if (string.IsNullOrWhiteSpace(text)) return null;
		try
		{
			OptiInstall? install = JsonSerializer.Deserialize<OptiInstall>(text, Json);
			if (install is null || install.AppId == 0 || install.Files.Any(file => !Safe(file.Path) || (file.Backup is { } backup && !Safe(backup)))) return null;
			return install;
		}
		catch (JsonException) { return null; }
	}

	// The INI's recorded hash follows Core's own edits, so Restore still recognises it as Core's file.
	internal static OptiInstall WithFileHash(OptiInstall install, string path, string sha256) => install with
	{
		Files = install.Files.Select(file => string.Equals(file.Path, path, StringComparison.OrdinalIgnoreCase) ? file with { Sha256 = sha256 } : file).ToList(),
	};

	internal static OptiInstall WithOption(OptiInstall install, string id, string value)
	{
		var options = new Dictionary<string, string>(install.Options, StringComparer.Ordinal) { [id] = value };
		return install with { Options = options };
	}

	// The answer of GET /core/game/optiscaler.
	internal static object View(uint appId, bool found, bool running, bool busy, OptiInstall? install, AntiCheatVerdict antiCheat, string? latest,
		Dictionary<string, string>? options, bool rdna4, string? lastResult)
	{
		string state = !found ? "not-found" : install is not null ? "installed" : antiCheat.Protected ? "refused" : "none";
		var values = OptionValues.ToDictionary(item => item.Key, item => item.Key == "fsr" && !rdna4 ? item.Value.Where(value => value != "fsr4").ToArray() : item.Value.ToArray(), StringComparer.Ordinal);
		return new
		{
			appId, state, running, busy, rdna4,
			antiCheat = new { @protected = antiCheat.Protected, reason = antiCheat.Reason },
			installed = install is null ? null : new { version = install.Version, proxy = install.Proxy, at = install.At, verification = install.Verification, files = install.Files.Count },
			latest,
			update = install is not null && latest is not null && OptiScalerSource.Newer(latest, install.Version),
			options = install is null ? null : options,
			choices = values,
			lastResult,
		};
	}
}

// INI text edited line by line: comments, blank lines, order and the line ending are kept; a key set in its section in
// place, or added after the section's last key; a missing section appended at the end.
internal static class OptiIni
{
	internal static string? Get(string text, string section, string key)
	{
		string? current = null;
		foreach (string raw in (text ?? "").Split('\n'))
		{
			string line = raw.TrimEnd('\r').Trim();
			if (line.StartsWith('[') && line.EndsWith(']')) { current = line[1..^1].Trim(); continue; }
			if (current is null || !string.Equals(current, section, StringComparison.OrdinalIgnoreCase) || line.StartsWith(';') || line.StartsWith('#')) continue;
			int equals = line.IndexOf('=');
			if (equals > 0 && string.Equals(line[..equals].Trim(), key, StringComparison.OrdinalIgnoreCase)) return line[(equals + 1)..].Trim();
		}
		return null;
	}

	internal static string Set(string text, string section, string key, string value)
	{
		if (value.Contains('\n') || value.Contains('\r') || key.Contains('=') || section.Contains(']')) throw new ArgumentException("Not an INI value.");
		string source = text ?? "";
		string newline = source.Contains("\r\n", StringComparison.Ordinal) ? "\r\n" : "\n";
		var lines = source.Replace("\r\n", "\n", StringComparison.Ordinal).Split('\n').ToList();
		string? current = null;
		int sectionAt = -1, lastKeyAt = -1;
		for (int index = 0; index < lines.Count; index++)
		{
			string line = lines[index].Trim();
			if (line.StartsWith('[') && line.EndsWith(']'))
			{
				if (sectionAt >= 0) break;
				current = line[1..^1].Trim();
				if (string.Equals(current, section, StringComparison.OrdinalIgnoreCase)) { sectionAt = index; lastKeyAt = index; }
				continue;
			}
			if (sectionAt < 0 || line.StartsWith(';') || line.StartsWith('#')) continue;
			int equals = line.IndexOf('=');
			if (equals <= 0) continue;
			lastKeyAt = index;
			if (string.Equals(line[..equals].Trim(), key, StringComparison.OrdinalIgnoreCase))
			{
				string indent = lines[index][..(lines[index].Length - lines[index].TrimStart().Length)];
				lines[index] = indent + line[..equals].Trim() + "=" + value;
				return string.Join(newline, lines);
			}
		}
		if (sectionAt >= 0)
		{
			lines.Insert(lastKeyAt + 1, key + "=" + value);
			return string.Join(newline, lines);
		}
		bool endsWithNewline = lines.Count > 0 && lines[^1].Length == 0;
		if (endsWithNewline) lines.RemoveAt(lines.Count - 1);
		if (lines.Count > 0 && lines[^1].Trim().Length > 0) lines.Add("");
		lines.Add("[" + section + "]");
		lines.Add(key + "=" + value);
		if (endsWithNewline || source.Length == 0) lines.Add("");
		return string.Join(newline, lines);
	}
}
