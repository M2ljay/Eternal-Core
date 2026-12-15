using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Playhub.Shared;

// Core 3.5.1 (Mark V, docs/eternal/UPDATES.md "Smaller updates"): Core's own Big Picture plugin (Core's Decky plugin, the
// screensaver inside it) updates on its own, from Core's release, without the full installer. The app and the agent
// still update only through Core-Setup.exe. 3.5.1 ships this verified core switched OFF (console-backup.json
// "componentUpdates": false): what is not proven yet is how Decky takes a plugin folder replaced under it on the TV.
//
// The release contract (CI, .github/workflows/eternal-release.yml, Source/tools/package_core_plugin.py):
// - Core's own release vX.Y.Z (either owner, EternalRelease.ReleaseOwners), not a draft or prerelease;
// - asset core-plugin-X.Y.Z.zip: component.json (schema 1, component "core-plugin", the version, the plugin/agent API
//   level, every file with its size and SHA-256) and the files under gaming-mode/, taken byte for byte from that
//   release's own Core-Setup.exe payload (Assets/GamingModeDeckyPlugin/gaming-mode), nothing else;
// - asset core-plugin-X.Y.Z.zip.sha256 beside it.
//
// What may install: the zip's SHA-256 equal to the .sha256 file and to GitHub's own digest (both required: nobody
// watches this download), its size within bounds, every entry inside gaming-mode/ and listed with the right size and
// hash, plugin.json, main.py and dist/index.js present; the same Mark as the running Core (3.N), newer than the plugin
// installed now, and the same plugin/agent API level (AgentApi: raise it whenever the plugin needs something only a
// newer agent has, and such a release then needs the full installer). Nothing of the agent is ever in a component, so
// GamingModePayloadSync's rule (the agent's file version gates startup payload sync, never lowered) is untouched.
//
// 3.5.7 (schema 2, "carried" files): the large files that do not change from one release to the next (the Quick Settings
// helper exe, content-hashed images, the bundled "On this day" data) are not in the zip. component.json lists each one
// with its size and SHA-256 under "carried", and the install takes it from the payload installed now, byte for byte;
// if any differs or is missing the component answers "needs-full" and the payload is untouched. An agent before 3.5.7
// knows only schema 1 and refuses a schema 2 zip ("layout"), so a slim component can never install a payload with
// files missing. Every file of the plugin stays pinned by SHA-256, shipped or carried.
//
// Pure apart from the zip and folder helpers, all tested on Linux with temporary folders (Source/ConsoleBackup.Tests).
internal sealed record ComponentRelease(string Version, string Tag, string ZipName, string ZipUrl, long ZipSize, string ShaUrl, string? Digest);

internal sealed record ComponentFile(string Path, long Size, string Sha256);

internal sealed record ComponentManifest(int Schema, string Component, string Version, int AgentApi, IReadOnlyList<ComponentFile> Files, IReadOnlyList<ComponentFile>? Carried = null);

// What a component install did to Core's plugin payload (written beside it as core-component.json).
internal sealed record ComponentMarker(string Version, string Sha256, DateTimeOffset At);

internal static class CoreComponentUpdate
{
	// The plugin/agent API level this agent serves. A component built with another level needs the full installer.
	internal const int AgentApi = 1;
	internal const string Component = "core-plugin";
	internal const string ManifestName = "component.json";
	internal const string PluginFolder = "gaming-mode";
	internal const string MarkerName = "core-component.json";
	internal const int Schema = 2;
	// Schema 1 (3.5.1-3.5.6): every file in the zip. Schema 2 (3.5.7): plus the "carried" list. Both are read.
	internal const int MinimumSchema = 1;
	internal const long MinimumZipBytes = 1024;
	internal const long MaximumZipBytes = 512L * 1024 * 1024;
	internal const long MaximumUnpackedBytes = 1024L * 1024 * 1024;
	internal const int MaximumEntries = 20000;
	internal static readonly string[] RequiredFiles = { "plugin.json", "main.py", "dist/index.js" };
	// Codes: why a component is not offered or did not install.
	internal static readonly string[] Codes = { "off", "no-release", "not-newer", "needs-full", "no-digest", "size", "sha256", "layout", "api", "game-running", "busy", "download", "files-in-use", "unexpected", "undone", "no-previous" };
	// 3.5.5: the marker of the payload kept as <payload>.previous, and the version the user undid (never offered again).
	internal const string PreviousMarkerName = "core-component.previous.json";
	internal const string UndoneName = "core-component-undone.json";

	private static readonly Regex Version3 = new(@"^(\d{1,5})\.(\d{1,5})\.(\d{1,5})$", RegexOptions.CultureInvariant);
	private static readonly Regex Hex64 = new("^[0-9a-f]{64}$", RegexOptions.CultureInvariant);

	internal static string ZipName(string version) => $"core-plugin-{version}.zip";

	// ---------- the release ----------

	// GitHub's releases/latest answer for Core's repository; null (with the reason) when it carries no component that
	// follows the contract.
	internal static ComponentRelease? ParseRelease(string json, string repository, out string reason)
	{
		reason = "";
		try
		{
			using JsonDocument document = JsonDocument.Parse(json);
			JsonElement root = document.RootElement;
			if (root.ValueKind != JsonValueKind.Object) { reason = "not a release"; return null; }
			if (Bool(root, "draft") || Bool(root, "prerelease")) { reason = "draft or prerelease"; return null; }
			string tag = Text(root, "tag_name");
			string? version = tag.StartsWith('v') && Version3.IsMatch(tag[1..]) ? CoreRollback.Normalize(tag) : null;
			if (version is null || "v" + version != tag) { reason = "tag is not vX.Y.Z"; return null; }
			string zipName = ZipName(version), shaName = zipName + ".sha256";
			JsonElement? zip = null, sha = null;
			if (root.TryGetProperty("assets", out JsonElement assets) && assets.ValueKind == JsonValueKind.Array)
				foreach (JsonElement asset in assets.EnumerateArray())
				{
					string name = Text(asset, "name");
					if (name == zipName) zip = asset;
					else if (name == shaName) sha = asset;
				}
			if (zip is null || sha is null) { reason = "no component"; return null; }
			string zipUrl = Text(zip.Value, "browser_download_url"), shaUrl = Text(sha.Value, "browser_download_url");
			if (!IsReleaseDownload(zipUrl, repository, tag, zipName) || !IsReleaseDownload(shaUrl, repository, tag, shaName)) { reason = "not this repository's download"; return null; }
			long size = zip.Value.TryGetProperty("size", out JsonElement bytes) && bytes.TryGetInt64(out long value) ? value : 0;
			return new ComponentRelease(version, tag, zipName, zipUrl, size, shaUrl, CoreUpdateFlow.Digest(Text(zip.Value, "digest")));
		}
		catch (JsonException) { reason = "not JSON"; return null; }
	}

	// https://github.com/<Core's repository, either owner>/releases/download/<tag>/<name>, nothing else.
	internal static bool IsReleaseDownload(string url, string repository, string tag, string name)
	{
		if (!Uri.TryCreate(url, UriKind.Absolute, out Uri? uri) || uri.Scheme != Uri.UriSchemeHttps || !string.Equals(uri.Host, "github.com", StringComparison.OrdinalIgnoreCase)
			|| !uri.IsDefaultPort || uri.UserInfo.Length > 0 || uri.Query.Length > 0 || uri.Fragment.Length > 0) return false;
		string path = Uri.UnescapeDataString(uri.AbsolutePath);
		return EternalRelease.ReleaseOwners(repository).Any(owner => string.Equals(path, $"/{owner}/releases/download/{tag}/{name}", StringComparison.OrdinalIgnoreCase));
	}

	// The .sha256 file: 64 hex digits, optionally followed by the zip's name.
	internal static string? ParseSha256File(string? text, string zipName)
	{
		string[] tokens = (text ?? "").Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries);
		if (tokens.Length is 0 or > 2) return null;
		string hash = tokens[0].ToLowerInvariant();
		if (!Hex64.IsMatch(hash)) return null;
		if (tokens.Length == 2 && tokens[1].TrimStart('*') != zipName) return null;
		return hash;
	}

	// ---------- what may install ----------

	// The plugin version installed now: Core's own version, or a newer component applied since (the marker).
	internal static string PayloadVersion(string coreVersion, ComponentMarker? marker) =>
		marker is not null && CoreRollback.Compare(marker.Version, coreVersion) is > 0 ? marker.Version : coreVersion;

	// Null when `release` may install over the plugin installed now, else the code: "off" (the switch), "not-newer",
	// "needs-full" (another Mark: the app and agent change with it, so only Core-Setup.exe may bring it), "no-digest"
	// (GitHub gave no SHA-256 of the asset), "size".
	// 3.5.5: "undone" for the version the user went back from (Undo update after the update check): it is not offered
	// again; a newer one is.
	internal static string? CanInstall(bool enabled, ComponentRelease? release, string coreVersion, string payloadVersion, string? undone = null)
	{
		if (!enabled) return "off";
		if (release is null) return "no-release";
		if (CoreRollback.Compare(release.Version, payloadVersion) is not > 0) return "not-newer";
		if (undone is not null && string.Equals(release.Version, undone, StringComparison.Ordinal)) return "undone";
		if (Mark(release.Version) != Mark(coreVersion)) return "needs-full";
		if (release.Digest is null) return "no-digest";
		if (release.ZipSize < MinimumZipBytes || release.ZipSize > MaximumZipBytes) return "size";
		return null;
	}

	// "3.5" of "3.5.1".
	internal static string? Mark(string? version) => Version3.Match(version ?? "") is { Success: true } match ? match.Groups[1].Value + "." + match.Groups[2].Value : null;

	// ---------- the zip ----------

	// The downloaded zip, before anything is unpacked: its SHA-256 equal to the .sha256 file and to GitHub's digest, then
	// its manifest and every entry (VerifyLayout). Null when it may install, else the code.
	internal static string? Verify(string zipPath, ComponentRelease release, string? sha256File, out ComponentManifest? manifest)
	{
		manifest = null;
		string? expected = ParseSha256File(sha256File, release.ZipName);
		if (expected is null || release.Digest is null) return "no-digest";
		if (!string.Equals(expected, release.Digest, StringComparison.Ordinal)) return "sha256";
		try
		{
			var info = new FileInfo(zipPath);
			if (!info.Exists || info.Length != release.ZipSize || info.Length < MinimumZipBytes || info.Length > MaximumZipBytes) return "size";
			if (HashFile(zipPath) != expected) return "sha256";
			using ZipArchive archive = ZipFile.OpenRead(zipPath);
			return VerifyLayout(archive, release.Version, out manifest);
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException or InvalidDataException) { return "layout"; }
	}

	// component.json, then every entry: inside gaming-mode/, a safe relative path, listed once with its size and SHA-256,
	// and every listed file present; plugin.json, main.py and dist/index.js required; the version and API level right.
	internal static string? VerifyLayout(ZipArchive archive, string version, out ComponentManifest? manifest)
	{
		manifest = null;
		if (archive.Entries.Count > MaximumEntries) return "layout";
		ZipArchiveEntry? manifestEntry = archive.Entries.FirstOrDefault(entry => entry.FullName == ManifestName);
		if (manifestEntry is null || manifestEntry.Length > 4 * 1024 * 1024) return "layout";
		ComponentManifest? read;
		try
		{
			using Stream stream = manifestEntry.Open();
			read = JsonSerializer.Deserialize<ComponentManifest>(stream, Json);
		}
		catch (JsonException) { return "layout"; }
		if (read is null || read.Schema < MinimumSchema || read.Schema > Schema || read.Component != Component || read.Files is null || read.Files.Count == 0) return "layout";
		if (read.Schema == 1 && read.Carried is { Count: > 0 }) return "layout";
		if (read.Version != version) return "layout";
		if (read.AgentApi != AgentApi) return "api";
		var listed = new Dictionary<string, ComponentFile>(StringComparer.Ordinal);
		long total = 0;
		foreach (ComponentFile file in read.Files)
		{
			if (Relative(file.Path) is not { } relative || file.Sha256 is null || !Hex64.IsMatch(file.Sha256) || file.Size < 0 || !listed.TryAdd(relative, file)) return "layout";
			total += file.Size;
		}
		// Carried files: listed once, never also shipped, never one of the required files (those always come in the zip).
		var carried = new HashSet<string>(StringComparer.Ordinal);
		foreach (ComponentFile file in read.Carried ?? Array.Empty<ComponentFile>())
		{
			if (Relative(file.Path) is not { } relative || file.Sha256 is null || !Hex64.IsMatch(file.Sha256) || file.Size < 0 || listed.ContainsKey(relative) || RequiredFiles.Contains(relative) || !carried.Add(relative)) return "layout";
			total += file.Size;
		}
		if (total > MaximumUnpackedBytes) return "layout";
		if (RequiredFiles.Any(required => !listed.ContainsKey(required))) return "layout";
		var seen = new HashSet<string>(StringComparer.Ordinal);
		foreach (ZipArchiveEntry entry in archive.Entries)
		{
			if (entry.FullName == ManifestName) continue;
			if (entry.FullName.EndsWith('/') && entry.Length == 0) continue; // a folder entry
			if (Relative(entry.FullName) is not { } relative || !listed.TryGetValue(relative, out ComponentFile? file) || !seen.Add(relative)) return "layout";
			if (entry.Length != file.Size) return "layout";
			using Stream stream = entry.Open();
			if (Convert.ToHexString(SHA256.HashData(stream)).ToLowerInvariant() != file.Sha256) return "layout";
		}
		if (seen.Count != listed.Count) return "layout";
		manifest = read;
		return null;
	}

	// "gaming-mode/dist/index.js" -> "dist/index.js"; null for anything outside gaming-mode/ or not a plain relative path.
	internal static string? Relative(string? fullName)
	{
		if (string.IsNullOrEmpty(fullName) || fullName.Contains('\\') || fullName.Contains(':') || fullName.Contains('\0') || fullName.StartsWith('/')) return null;
		string prefix = PluginFolder + "/";
		if (!fullName.StartsWith(prefix, StringComparison.Ordinal)) return null;
		string relative = fullName[prefix.Length..];
		string[] parts = relative.Split('/');
		if (relative.Length == 0 || parts.Any(part => part.Length == 0 || part is "." or "..")) return null;
		return relative;
	}

	// ---------- applying it ----------

	// Unpacks a verified zip into a new folder beside Core's plugin payload (every file hashed again as it is written),
	// copies the carried files from the payload installed now (each must match its size and SHA-256, else "needs-full"),
	// then swaps it in: the current payload is kept as <payload>.previous (one), the new one takes its name, and
	// core-component.json records what was applied. Returns null on success, else "files-in-use", "layout" or
	// "needs-full"; on any failure the payload is as it was.
	internal static string? ApplyToPayload(string zipPath, ComponentManifest manifest, string payloadFolder, string zipSha256, DateTimeOffset now)
	{
		string parent = Path.GetDirectoryName(Path.TrimEndingDirectorySeparator(payloadFolder))!;
		string staging = Path.Combine(parent, ".component-" + Guid.NewGuid().ToString("N"));
		string previous = payloadFolder.TrimEnd('/', '\\') + ".previous";
		try
		{
			using (ZipArchive archive = ZipFile.OpenRead(zipPath))
			{
				var files = manifest.Files.ToDictionary(file => Relative(file.Path)!, StringComparer.Ordinal);
				foreach (ZipArchiveEntry entry in archive.Entries)
				{
					if (entry.FullName == ManifestName || entry.FullName.EndsWith('/')) continue;
					string relative = Relative(entry.FullName) ?? throw new InvalidDataException("outside");
					string target = Path.Combine(new[] { staging }.Concat(relative.Split('/')).ToArray());
					Directory.CreateDirectory(Path.GetDirectoryName(target)!);
					using (Stream input = entry.Open())
					using (var output = new FileStream(target, FileMode.CreateNew, FileAccess.Write, FileShare.None))
						input.CopyTo(output);
					if (HashFile(target) != files[relative].Sha256) return "layout";
				}
			}
			if (CarryInto(manifest, payloadFolder, staging) is { } carryFailure) return carryFailure;
			if (Directory.Exists(previous)) Directory.Delete(previous, recursive: true);
			bool moved = false;
			try
			{
				if (Directory.Exists(payloadFolder)) { Directory.Move(payloadFolder, previous); moved = true; }
				Directory.Move(staging, payloadFolder);
			}
			catch (Exception error) when (error is IOException or UnauthorizedAccessException)
			{
				if (moved && !Directory.Exists(payloadFolder)) Directory.Move(previous, payloadFolder);
				return "files-in-use";
			}
			// 3.5.5: the marker that described the payload now kept as .previous goes with it (Undo puts both back).
			string marker = Path.Combine(parent, MarkerName), previousMarker = Path.Combine(parent, PreviousMarkerName);
			if (File.Exists(marker)) File.Copy(marker, previousMarker, overwrite: true);
			else if (File.Exists(previousMarker)) File.Delete(previousMarker);
			AtomicFile.WriteAllText(marker, JsonSerializer.Serialize(new ComponentMarker(manifest.Version, zipSha256, now), Json));
			return null;
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException) { return "files-in-use"; }
		catch (InvalidDataException) { return "layout"; }
		finally
		{
			try { if (Directory.Exists(staging)) Directory.Delete(staging, recursive: true); }
			catch (Exception error) when (error is IOException or UnauthorizedAccessException) { }
		}
	}

	// 3.5.7: null when every carried file is in `payloadFolder` with its listed size and SHA-256, else "needs-full" (the
	// release changed a file it did not ship, so only Core-Setup.exe can bring it). Reads only.
	internal static string? CarriedReady(ComponentManifest manifest, string payloadFolder)
	{
		foreach (ComponentFile file in manifest.Carried ?? Array.Empty<ComponentFile>())
		{
			string? relative = Relative(file.Path);
			if (relative is null) return "layout";
			string source = Path.Combine(new[] { payloadFolder }.Concat(relative.Split('/')).ToArray());
			try
			{
				var info = new FileInfo(source);
				if (!info.Exists || info.Length != file.Size || HashFile(source) != file.Sha256) return "needs-full";
			}
			catch (Exception error) when (error is IOException or UnauthorizedAccessException) { return "needs-full"; }
		}
		return null;
	}

	// Copies each carried file from the installed payload into the staging folder and checks the copy's SHA-256.
	private static string? CarryInto(ComponentManifest manifest, string payloadFolder, string staging)
	{
		if (CarriedReady(manifest, payloadFolder) is { } notReady) return notReady;
		foreach (ComponentFile file in manifest.Carried ?? Array.Empty<ComponentFile>())
		{
			string[] parts = Relative(file.Path)!.Split('/');
			string source = Path.Combine(new[] { payloadFolder }.Concat(parts).ToArray());
			string target = Path.Combine(new[] { staging }.Concat(parts).ToArray());
			Directory.CreateDirectory(Path.GetDirectoryName(target)!);
			File.Copy(source, target, overwrite: false);
			if (HashFile(target) != file.Sha256) return "needs-full";
		}
		return null;
	}

	// The files of the new payload that differ from the installed plugin folder (by size, then SHA-256): what the copy into
	// Decky's plugin folder writes. Identical files are never touched (a running helper's exe stays as it is).
	internal static IReadOnlyList<string> ChangedFiles(string payloadFolder, string installedFolder)
	{
		var changed = new List<string>();
		foreach (string file in Directory.EnumerateFiles(payloadFolder, "*", SearchOption.AllDirectories))
		{
			string relative = Path.GetRelativePath(payloadFolder, file);
			string target = Path.Combine(installedFolder, relative);
			try
			{
				var source = new FileInfo(file);
				var installed = new FileInfo(target);
				if (!installed.Exists || installed.Length != source.Length || HashFile(file) != HashFile(target)) changed.Add(relative.Replace('\\', '/'));
			}
			catch (Exception error) when (error is IOException or UnauthorizedAccessException) { changed.Add(relative.Replace('\\', '/')); }
		}
		changed.Sort(StringComparer.Ordinal);
		return changed;
	}

	// Copies the changed files into Decky's plugin folder (each staged beside its target, then moved over it); null on
	// success, else "files-in-use" with what was written so far left in place (the startup sync finishes it later).
	internal static string? CopyChanged(string payloadFolder, string installedFolder, IReadOnlyList<string> changed)
	{
		foreach (string relative in changed)
		{
			string source = Path.Combine(new[] { payloadFolder }.Concat(relative.Split('/')).ToArray());
			string target = Path.Combine(new[] { installedFolder }.Concat(relative.Split('/')).ToArray());
			string temporary = target + ".core-component-" + Guid.NewGuid().ToString("N") + ".tmp";
			try
			{
				Directory.CreateDirectory(Path.GetDirectoryName(target)!);
				File.Copy(source, temporary, overwrite: false);
				File.Move(temporary, target, overwrite: true);
			}
			catch (Exception error) when (error is IOException or UnauthorizedAccessException) { return "files-in-use"; }
			finally { try { if (File.Exists(temporary)) File.Delete(temporary); } catch (Exception error) when (error is IOException or UnauthorizedAccessException) { } }
		}
		return null;
	}

	// 3.5.5 (Undo update after a smaller update; docs/eternal/UPDATES.md): puts <payload>.previous back as the payload and
	// its marker with it (none: the payload is Core's own again), and records `undoneVersion` so the same component is not
	// offered again. Null on success, else "no-previous" (nothing kept) or "files-in-use"; on failure the payload is as it
	// was. The copy into Decky's plugin folder (ChangedFiles, CopyChanged) is the caller's next step, as after an install.
	internal static string? RollbackPayload(string payloadFolder, string? undoneVersion, DateTimeOffset now)
	{
		string trimmed = payloadFolder.TrimEnd('/', '\\');
		string parent = Path.GetDirectoryName(trimmed)!;
		string previous = trimmed + ".previous";
		if (!Directory.Exists(previous) || !File.Exists(Path.Combine(previous, "main.py"))) return "no-previous";
		string undo = Path.Combine(parent, ".component-undo-" + Guid.NewGuid().ToString("N"));
		bool moved = false;
		try
		{
			if (Directory.Exists(trimmed)) { Directory.Move(trimmed, undo); moved = true; }
			Directory.Move(previous, trimmed);
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException)
		{
			try { if (moved && !Directory.Exists(trimmed)) Directory.Move(undo, trimmed); }
			catch (Exception again) when (again is IOException or UnauthorizedAccessException) { }
			return "files-in-use";
		}
		try
		{
			string marker = Path.Combine(parent, MarkerName), previousMarker = Path.Combine(parent, PreviousMarkerName);
			if (File.Exists(previousMarker)) File.Move(previousMarker, marker, overwrite: true);
			else if (File.Exists(marker)) File.Delete(marker);
			if (undoneVersion is not null && CoreRollback.Normalize(undoneVersion) == undoneVersion)
				AtomicFile.WriteAllText(Path.Combine(parent, UndoneName), JsonSerializer.Serialize(new { version = undoneVersion, at = now }, Json));
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException) { }
		try { if (Directory.Exists(undo)) Directory.Delete(undo, recursive: true); }
		catch (Exception error) when (error is IOException or UnauthorizedAccessException) { }
		return null;
	}

	// The version the user undid, or null.
	internal static string? ReadUndone(string payloadParent)
	{
		try
		{
			string path = Path.Combine(payloadParent, UndoneName);
			if (!File.Exists(path) || new FileInfo(path).Length > 4096) return null;
			using JsonDocument document = JsonDocument.Parse(File.ReadAllText(path));
			string? version = document.RootElement.ValueKind == JsonValueKind.Object && document.RootElement.TryGetProperty("version", out JsonElement value) && value.ValueKind == JsonValueKind.String ? value.GetString() : null;
			return version is not null && CoreRollback.Normalize(version) == version ? version : null;
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException or JsonException) { return null; }
	}

	internal static ComponentMarker? ReadMarker(string payloadParent)
	{
		try
		{
			string path = Path.Combine(payloadParent, MarkerName);
			if (!File.Exists(path) || new FileInfo(path).Length > 4096) return null;
			var marker = JsonSerializer.Deserialize<ComponentMarker>(File.ReadAllText(path), Json);
			return marker is not null && CoreRollback.Normalize(marker.Version) == marker.Version && Hex64.IsMatch(marker.Sha256 ?? "") ? marker : null;
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException or JsonException or NotSupportedException) { return null; }
	}

	internal static string HashFile(string path)
	{
		using var stream = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read);
		return Convert.ToHexString(SHA256.HashData(stream)).ToLowerInvariant();
	}

	private static bool Bool(JsonElement element, string name) => element.TryGetProperty(name, out JsonElement value) && value.ValueKind == JsonValueKind.True;

	private static string Text(JsonElement element, string name) => element.TryGetProperty(name, out JsonElement value) && value.ValueKind == JsonValueKind.String ? value.GetString() ?? "" : "";

	private static readonly JsonSerializerOptions Json = new() { WriteIndented = true, PropertyNamingPolicy = JsonNamingPolicy.CamelCase };
}
