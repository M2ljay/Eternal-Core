using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net.Http;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.Win32;

namespace GamingMode.Services;

// Eternal Core 3.5.4 (docs/eternal/GAME-SETTINGS.md, "OptiScaler"): the Windows half. Where things are, the GitHub release
// (read, downloaded, verified, unpacked and cached; never bundled with Core), the game's folder and executable, and the
// display adapter's name for FSR 4. The rules are OptiScaler.cs; the file work OptiScaler.Files.cs.
//   %APPDATA%\GamingMode\optiscaler\games\<appId>.json      what Core installed in that game (the manifest)
//   %APPDATA%\GamingMode\optiscaler\backups\<appId>-<time>\  the game's original files Core replaced
//   %LOCALAPPDATA%\GamingMode\optiscaler-cache\<version>\    the verified, unpacked release (two versions kept)
internal static class OptiScalerWindows
{
	private static readonly HttpClient Http = CreateClient();

	private static HttpClient CreateClient()
	{
		var client = new HttpClient { Timeout = TimeSpan.FromMinutes(10) };
		client.DefaultRequestHeaders.UserAgent.ParseAdd("Core-game-settings/1");
		client.DefaultRequestHeaders.Accept.ParseAdd("application/vnd.github+json");
		return client;
	}

	internal static string Root => Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "GamingMode", "optiscaler");
	internal static string Backups => Path.Combine(Root, "backups");
	internal static string Cache => Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "GamingMode", "optiscaler-cache");
	private static string ManifestPath(uint appId) => Path.Combine(Root, "games", appId + ".json");

	internal static OptiInstall? LoadInstall(uint appId)
	{
		try { return File.Exists(ManifestPath(appId)) ? OptiScalerPolicy.Deserialize(File.ReadAllText(ManifestPath(appId))) : null; }
		catch (Exception error) when (error is IOException or UnauthorizedAccessException) { return null; }
	}

	internal static void SaveInstall(OptiInstall install)
	{
		string path = ManifestPath(install.AppId);
		Directory.CreateDirectory(Path.GetDirectoryName(path)!);
		string temporary = path + ".tmp";
		File.WriteAllText(temporary, OptiScalerPolicy.Serialize(install));
		File.Move(temporary, path, true);
	}

	internal static void ForgetInstall(uint appId)
	{
		try { File.Delete(ManifestPath(appId)); } catch (Exception error) when (error is IOException or UnauthorizedAccessException) { }
	}

	// ---------- the game ----------

	internal static string? InstallFolder(uint appId, string? steamRoot)
	{
		try
		{
			if (steamRoot is null) return null;
			string primary = Path.Combine(steamRoot, "steamapps");
			string vdf = Path.Combine(primary, "libraryfolders.vdf");
			var libraries = new List<string> { primary };
			if (File.Exists(vdf)) libraries.AddRange(SteamLibraryText.LibraryFolders(File.ReadAllText(vdf)).Select(library => Path.Combine(library, "steamapps")));
			foreach (string steamApps in libraries.Distinct(StringComparer.OrdinalIgnoreCase))
			{
				string manifest = Path.Combine(steamApps, $"appmanifest_{appId}.acf");
				if (!File.Exists(manifest) || SteamLibraryText.InstallDir(File.ReadAllText(manifest)) is not { } installDir) continue;
				string folder = Path.Combine(steamApps, "common", installDir);
				if (Directory.Exists(folder)) return folder;
			}
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException or ArgumentException or NotSupportedException) { }
		return null;
	}

	// Executables under the install folder (four levels at most, 400 at most) with their size.
	internal static IReadOnlyList<(string Relative, long Size)> Executables(string folder)
	{
		var found = new List<(string, long)>();
		try
		{
			var options = new EnumerationOptions { RecurseSubdirectories = true, MaxRecursionDepth = 4, IgnoreInaccessible = true, AttributesToSkip = FileAttributes.ReparsePoint };
			foreach (string path in Directory.EnumerateFiles(folder, "*.exe", options).Take(400))
				found.Add((Path.GetRelativePath(folder, path), new FileInfo(path).Length));
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException) { }
		return found;
	}

	internal static IReadOnlyCollection<string>? ListFolder(string folder)
	{
		try { return Directory.EnumerateFileSystemEntries(folder).Take(4096).Select(entry => Path.GetFileName(entry)).ToArray(); }
		catch (Exception error) when (error is IOException or UnauthorizedAccessException or ArgumentException or NotSupportedException) { return null; }
	}

	internal static IReadOnlyCollection<string>? ListSubfolders(string folder)
	{
		try
		{
			return new DirectoryInfo(folder).EnumerateDirectories().Where(info => (info.Attributes & FileAttributes.ReparsePoint) == 0).Take(512).Select(info => info.Name).ToArray();
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException or ArgumentException or NotSupportedException) { return null; }
	}

	// The first AMD display adapter Windows lists (its name and PCI id), for FSR 4 on RDNA 4. No rights needed.
	internal static (string? Name, string? DeviceId) Adapter()
	{
		const string Class = @"SYSTEM\CurrentControlSet\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}";
		try
		{
			using RegistryKey? root = Registry.LocalMachine.OpenSubKey(Class);
			if (root is null) return (null, null);
			(string?, string?) first = (null, null);
			foreach (string sub in root.GetSubKeyNames().Where(name => name.Length == 4 && name.All(char.IsDigit)))
			{
				using RegistryKey? key = root.OpenSubKey(sub);
				string? name = key?.GetValue("DriverDesc") as string;
				string? id = key?.GetValue("MatchingDeviceId") as string;
				if (id is not null && id.Contains("VEN_1002", StringComparison.OrdinalIgnoreCase)) return (name, id);
				if (first.Item1 is null && name is not null) first = (name, id);
			}
			return first;
		}
		catch (Exception error) when (error is System.Security.SecurityException or UnauthorizedAccessException or IOException) { return (null, null); }
	}

	// ---------- the release ----------

	internal static async Task<OptiRelease?> LatestAsync(CancellationToken cancellation)
	{
		using var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancellation);
		timeout.CancelAfter(TimeSpan.FromSeconds(20));
		try
		{
			using HttpResponseMessage response = await Http.GetAsync(OptiScalerSource.LatestUrl, timeout.Token).ConfigureAwait(false);
			if (!response.IsSuccessStatusCode) return null;
			return OptiScalerSource.ParseRelease(await response.Content.ReadAsStringAsync(timeout.Token).ConfigureAwait(false));
		}
		catch (Exception error) when (error is HttpRequestException or TaskCanceledException or IOException) { return null; }
	}

	// The release unpacked in Core's cache, verified: the folder and how it was verified, or why not. A cached version is
	// reused only with its verification record (the archive's SHA-256 and how it was trusted).
	internal static async Task<(string? Folder, OptiVerdict Verdict, string Sha256)> EnsureCachedAsync(OptiRelease release, string version, FileLogger logger, CancellationToken cancellation)
	{
		if (OptiScalerSource.PickAsset(release) is not { } asset) return (null, new OptiVerdict(false, "none", null, "no-archive"), "");
		string folder = Path.Combine(Cache, version);
		string extracted = Path.Combine(folder, "files");
		string record = Path.Combine(folder, "verified.json");
		try
		{
			if (File.Exists(record) && Directory.Exists(extracted))
			{
				using JsonDocument cached = JsonDocument.Parse(File.ReadAllText(record));
				string? sha = cached.RootElement.TryGetProperty("sha256", out JsonElement s) ? s.GetString() : null;
				string? how = cached.RootElement.TryGetProperty("how", out JsonElement h) ? h.GetString() : null;
				string? name = cached.RootElement.TryGetProperty("asset", out JsonElement a) ? a.GetString() : null;
				if (sha is { Length: 64 } && how is not null && name == asset.Name) return (extracted, new OptiVerdict(true, how, sha, null), sha);
			}
			if (Directory.Exists(folder)) Directory.Delete(folder, true);
			Directory.CreateDirectory(folder);
			string archive = Path.Combine(folder, asset.Name);
			string downloaded = await EmulatorUpdater.DownloadAsync(asset.Url, archive, asset.Size, cancellation).ConfigureAwait(false);
			string? project = null;
			if (OptiScalerSource.ChecksumAsset(release, asset) is { } checksum && await EmulatorUpdater.TextAsync(checksum.Url, cancellation).ConfigureAwait(false) is { } text)
				project = OptiScalerSource.ChecksumFor(text, asset.Name, checksum.Name.StartsWith(asset.Name, StringComparison.OrdinalIgnoreCase));
			OptiVerdict verdict = OptiScalerSource.Verify(asset, project, downloaded);
			if (!verdict.Ok)
			{
				logger.Info($"OptiScaler {version}: the download was not trusted ({verdict.Refused}; checked {verdict.How}); deleted.");
				Directory.Delete(folder, true);
				return (null, verdict, downloaded);
			}
			if (!EmulatorUpdater.Extract(archive, extracted, logger)) { Directory.Delete(folder, true); return (null, new OptiVerdict(false, verdict.How, verdict.Expected, "unpack-failed"), downloaded); }
			File.Delete(archive);
			File.WriteAllText(record, JsonSerializer.Serialize(new { asset = asset.Name, sha256 = downloaded, how = verdict.How, version, at = DateTimeOffset.Now }));
			PruneCache(version);
			logger.Info($"OptiScaler {version}: downloaded from GitHub and verified ({verdict.How}).");
			return (extracted, verdict, downloaded);
		}
		catch (Exception error) when (error is HttpRequestException or TaskCanceledException or IOException or UnauthorizedAccessException or InvalidDataException or JsonException or InvalidOperationException)
		{
			logger.Error($"OptiScaler {version}: the release could not be fetched.", error);
			try { if (Directory.Exists(folder) && !File.Exists(record)) Directory.Delete(folder, true); } catch (IOException) { }
			return (null, new OptiVerdict(false, "none", null, "download-failed"), "");
		}
	}

	private static void PruneCache(string keep)
	{
		try
		{
			foreach (DirectoryInfo old in new DirectoryInfo(Cache).EnumerateDirectories().Where(info => info.Name != keep).OrderByDescending(info => info.LastWriteTimeUtc).Skip(1))
				old.Delete(true);
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException) { }
	}
}
