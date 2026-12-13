using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Playhub.Shared;

// Eternal Core Mark IV: one bundled Eternal-Gauntlet line, Assets\DeckyRuntime\Gauntlet-<major>\ (docs/eternal/GAUNTLET.md).
// The release workflow builds it from source and writes, beside the two loaders:
//   SOURCE.json            what was built: repository, branch, commit, version, the source archive and its SHA-256;
//   LICENSE, NOTICE.txt    GPLv2 and the source pointer;
//   sources\Eternal-Gauntlet-<commit>.zip   the corresponding source (git archive of that commit);
//   PACKAGE-MANIFEST.json  every other file of the folder with its size and SHA-256 (written last).
// The digests are not pinned in Core's source (each CI build differs); they bind the files to each other, the setup's
// payload check binds the folder to the setup, and the app checks every byte against them before installing.
public sealed record GauntletPackageFile(string Path, long Size, string Sha256);

public sealed record GauntletPackage(int Major, string Version, string Commit, string Repository, string Branch,
	DateTimeOffset BuiltAt, IReadOnlyList<GauntletPackageFile> Files)
{
	public const string ManifestName = "PACKAGE-MANIFEST.json";
	public const string SourceName = "SOURCE.json";
	public const string ConsoleName = "PluginLoader.exe";
	public const string BackgroundName = "PluginLoader_noconsole.exe";
	public const int Schema = 1;
	internal const long MaxFileSize = 64L * 1024 * 1024;

	public static string FolderName(int major) => "Gauntlet-" + major.ToString(System.Globalization.CultureInfo.InvariantCulture);

	// "v3.3.1+eternal.3": what Core's Decky screens and the pairing rule read (DeckySteamPairing.TryParseDeckyVersion).
	public string Tag => "v" + Version;

	public GauntletPackageFile? File(string path) => Files.FirstOrDefault(file => file.Path == path);

	private static readonly Regex Sha = new("^[0-9a-f]{64}$", RegexOptions.CultureInvariant);
	private static readonly Regex Commit40 = new("^[0-9a-f]{40}$", RegexOptions.CultureInvariant);
	private static readonly Regex SafePath = new(@"^(?:[A-Za-z0-9._+-]+/)?[A-Za-z0-9._+-]+$", RegexOptions.CultureInvariant);

	// Null unless the manifest is complete, consistent with the folder's major, and lists both loaders, LICENSE,
	// NOTICE.txt, SOURCE.json and exactly one source archive. `expected` (the version the release pinned) is optional.
	public static GauntletPackage? Parse(string? manifestJson, int folderMajor, string? expectedVersion = null)
	{
		try
		{
			using JsonDocument document = JsonDocument.Parse(manifestJson ?? "");
			JsonElement root = document.RootElement;
			if (root.ValueKind != JsonValueKind.Object || Int(root, "schema") != Schema) return null;
			string version = Text(root, "version") ?? "";
			if (!DeckySteamPairing.TryParseDeckyVersion(version, out Version parsed) || parsed.Major != folderMajor || Int(root, "major") != folderMajor) return null;
			if (!version.Contains("+eternal.", StringComparison.Ordinal)) return null;
			if (expectedVersion is not null && !string.Equals(version, expectedVersion, StringComparison.Ordinal)) return null;
			string commit = Text(root, "commit") ?? "";
			string repository = Text(root, "repository") ?? "";
			// Mark V moves Eternal-Gauntlet to M2Eternity (docs/eternal/M2ETERNITY-MOVE.md): its builds may carry either owner.
			if (!Commit40.IsMatch(commit) || (repository != "M2ljay/Eternal-Gauntlet" && repository != "M2Eternity/Eternal-Gauntlet")) return null;
			string branch = Text(root, "branch") ?? "";
			if (!Regex.IsMatch(branch, "^eternal/[a-z0-9.-]{1,40}$", RegexOptions.CultureInvariant)) return null;
			if (!root.TryGetProperty("builtAt", out JsonElement built) || built.ValueKind != JsonValueKind.String || !built.TryGetDateTimeOffset(out DateTimeOffset builtAt)) return null;
			if (!root.TryGetProperty("files", out JsonElement list) || list.ValueKind != JsonValueKind.Array) return null;
			var files = new List<GauntletPackageFile>();
			var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
			foreach (JsonElement item in list.EnumerateArray())
			{
				if (item.ValueKind != JsonValueKind.Object) return null;
				string path = Text(item, "path") ?? "";
				string sha = Text(item, "sha256") ?? "";
				if (!SafePath.IsMatch(path) || path.Split('/').Any(part => part is "." or "..") || !seen.Add(path) || !Sha.IsMatch(sha)) return null;
				if (!item.TryGetProperty("size", out JsonElement size) || size.ValueKind != JsonValueKind.Number || !size.TryGetInt64(out long bytes) || bytes <= 0 || bytes > MaxFileSize) return null;
				if (path.Equals(ManifestName, StringComparison.OrdinalIgnoreCase)) return null;
				files.Add(new(path, bytes, sha));
			}
			foreach (string required in new[] { ConsoleName, BackgroundName, "LICENSE", "NOTICE.txt", SourceName })
				if (!files.Any(file => file.Path == required)) return null;
			var sources = files.Where(file => file.Path.StartsWith("sources/", StringComparison.Ordinal)).ToList();
			if (sources.Count != 1 || sources[0].Path != $"sources/Eternal-Gauntlet-{commit}.zip") return null;
			if (files.Count != 6) return null;
			return new(folderMajor, version, commit, repository, branch, builtAt, files);
		}
		catch (Exception error) when (error is JsonException or InvalidOperationException or FormatException) { return null; }
	}

	private static int? Int(JsonElement element, string name) =>
		element.TryGetProperty(name, out JsonElement value) && value.ValueKind == JsonValueKind.Number && value.TryGetInt32(out int number) ? number : null;

	private static string? Text(JsonElement element, string name) =>
		element.TryGetProperty(name, out JsonElement value) && value.ValueKind == JsonValueKind.String ? value.GetString() : null;
}
