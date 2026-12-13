using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;

namespace GamingMode.Services;

// Eternal Core 3.5.2 (Warp, Vonn's TV: the game icon in Warp's crimson ring looked low resolution). Steam's community icon
// is 32 px (sometimes 64), stretched at 4K; non-Steam shortcuts (ROMs) had none. The agent now keeps a high-resolution
// icon per app id (PNG, 256 px wanted) in %LOCALAPPDATA%\Playhub\LaunchIcons, filled in the background for recently played
// and favourite games at a low rate and on demand at launch (MarkIIIHost.LaunchIcons.cs). Sources, in order: SteamGridDB
// (the API key the desktop app stores, never logged or answered back), then the game's own executable icon at its
// largest size (LaunchIcons.Windows.cs reads the resource), else nothing (Core's emblem stays). Never upscaled: an icon
// under MinShownPx is not shown.
//
// This file is the platform-neutral half (tests: Source/LaunchIcons.Tests): the choices, the parsers, the PNG encoder
// for a 32-bit icon bitmap, the background plan and the desktop settings file's key property.
public sealed record SgdbIcon(int Id, string Url, string Mime, int Width, int Height, bool Nsfw, bool Humor, bool Epilepsy, int Score);
public sealed record SgdbGame(int Id, string Name, bool Verified);
public sealed record IconDirEntry(int Width, int Height, int BitCount, int Bytes, int Id);
public sealed record LaunchIconRequest(uint AppId, string Name);

public static class LaunchIconPolicy
{
	public const int MinShownPx = 128;
	public const int WantedPx = 256;
	public const int MaxBytes = 1_000_000;
	public const int MaxWarm = 64;
	public const int MaxName = 120;
	public const string KeyProperty = "SteamGridDbApiKey";
	public const string ApiBase = "https://www.steamgriddb.com/api/v2/";
	public const string CacheFolderName = "LaunchIcons";
	public const string MissesFileName = "misses.json";
	// A game without an icon anywhere is tried again only after this long (a new SteamGridDB upload, a key saved later
	// clears the book).
	public static readonly TimeSpan MissRetry = TimeSpan.FromDays(7);
	// The background fill: one game at a time, this far apart, and never while a game runs.
	public static readonly TimeSpan BackgroundGap = TimeSpan.FromSeconds(20);
	// How long a launch waits for an icon it has not got yet (Warp shows Core's emblem meanwhile; never blocks the launch).
	public static readonly TimeSpan OnDemandWait = TimeSpan.FromSeconds(8);

	private static readonly byte[] PngSignature = { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A };

	public static bool IsShortcut(uint appId) => appId >= 0x80000000u;

	public static string CacheFileName(uint appId) => appId.ToString(CultureInfo.InvariantCulture) + ".png";

	public static bool Showable(int width, int height) => width > 0 && height > 0 && Math.Min(width, height) >= MinShownPx;

	// A shortcut's display name ("Chrono Trigger (SNES)", "Halo [EU]") as SteamGridDB knows the game: the trailing console
	// or region in brackets gone, trademark signs dropped, spaces collapsed.
	public static string SearchName(string? name)
	{
		string text = (name ?? "").Replace("\u2122", "").Replace("\u00AE", "").Replace("\u00A9", "");
		text = Regex.Replace(text, @"\s+", " ").Trim();
		for (int i = 0; i < 2; i++)
		{
			string stripped = Regex.Replace(text, @"\s*[\(\[][^()\[\]]{1,40}[\)\]]\s*$", "").Trim();
			if (stripped.Length == 0 || stripped == text) break;
			text = stripped;
		}
		return text.Length > MaxName ? text[..MaxName].Trim() : text;
	}

	// Letters and digits only, lower case, single spaces ("Red Dead Redemption 2" -> "red dead redemption 2").
	public static string Normalize(string? name)
	{
		var builder = new StringBuilder();
		foreach (char raw in (name ?? "").Normalize(NormalizationForm.FormKD))
		{
			if (CharUnicodeInfo.GetUnicodeCategory(raw) == UnicodeCategory.NonSpacingMark) continue;
			char ch = char.ToLowerInvariant(raw);
			builder.Append(char.IsLetterOrDigit(ch) ? ch : ' ');
		}
		return Regex.Replace(builder.ToString(), @"\s+", " ").Trim();
	}

	// SteamGridDB keys are 32 hex characters; anything plausible (letters, digits, - and _, 8 to 256) is accepted.
	public static bool ValidKey(string? key) => key is { } value && Regex.IsMatch(value.Trim(), "^[A-Za-z0-9_-]{8,256}$");

	public static bool IsPng(ReadOnlySpan<byte> data) => data.Length >= 24 && data[..8].SequenceEqual(PngSignature);

	// A PNG's size from its IHDR chunk, or null when the bytes are not a PNG.
	public static (int Width, int Height)? PngSize(ReadOnlySpan<byte> data)
	{
		if (!IsPng(data) || data[12] != (byte)'I' || data[13] != (byte)'H' || data[14] != (byte)'D' || data[15] != (byte)'R') return null;
		int width = (data[16] << 24) | (data[17] << 16) | (data[18] << 8) | data[19];
		int height = (data[20] << 24) | (data[21] << 16) | (data[22] << 8) | data[23];
		return width > 0 && height > 0 ? (width, height) : null;
	}

	// An icon file the cache may hold and Warp may show: a PNG, at least MinShownPx, at most MaxBytes.
	public static bool UsablePng(byte[]? data) => data is { Length: > 0 } && data.Length <= MaxBytes && PngSize(data) is { } size && Showable(size.Width, size.Height);

	public static string DataUrl(byte[] png) => "data:image/png;base64," + Convert.ToBase64String(png);

	// ---------- SteamGridDB ----------

	public static string SteamIconsPath(uint appId) =>
		$"icons/steam/{appId.ToString(CultureInfo.InvariantCulture)}?types=static&mimes=image/png&nsfw=false&humor=false&epilepsy=false";

	public static string GameIconsPath(int gameId) =>
		$"icons/game/{gameId.ToString(CultureInfo.InvariantCulture)}?types=static&mimes=image/png&nsfw=false&humor=false&epilepsy=false";

	public static string SearchPath(string name) => "search/autocomplete/" + Uri.EscapeDataString(name);

	// Images are fetched only from SteamGridDB's own hosts over https (no credentials, no other port).
	public static bool TrustedImageUrl(string? url) =>
		Uri.TryCreate(url, UriKind.Absolute, out Uri? uri) && uri.Scheme == Uri.UriSchemeHttps && uri.IsDefaultPort && uri.UserInfo.Length == 0 &&
		(uri.Host.Equals("steamgriddb.com", StringComparison.OrdinalIgnoreCase) || uri.Host.EndsWith(".steamgriddb.com", StringComparison.OrdinalIgnoreCase));

	public static IReadOnlyList<SgdbIcon> ParseIcons(string? json)
	{
		var list = new List<SgdbIcon>();
		foreach (JsonElement item in DataArray(json))
		{
			if (item.ValueKind != JsonValueKind.Object) continue;
			string url = Text(item, "url");
			if (url.Length == 0) continue;
			list.Add(new SgdbIcon(Number(item, "id"), url, Text(item, "mime"), Number(item, "width"), Number(item, "height"),
				Flag(item, "nsfw"), Flag(item, "humor"), Flag(item, "epilepsy"), Number(item, "score") + Number(item, "upvotes") - Number(item, "downvotes")));
			if (list.Count >= 200) break;
		}
		return list;
	}

	// The best icon: a PNG, no NSFW, humor or epilepsy warning, at least MinShownPx; square first, then 256 px or more,
	// then the community's score, then the one closest to 256 px (smaller files for the same look).
	public static SgdbIcon? ChooseIcon(IEnumerable<SgdbIcon> icons) =>
		icons.Where(icon => (icon.Mime.Equals("image/png", StringComparison.OrdinalIgnoreCase) || (icon.Mime.Length == 0 && icon.Url.EndsWith(".png", StringComparison.OrdinalIgnoreCase)))
				&& !icon.Nsfw && !icon.Humor && !icon.Epilepsy && Showable(icon.Width, icon.Height) && TrustedImageUrl(icon.Url))
			.OrderByDescending(icon => icon.Width == icon.Height)
			.ThenByDescending(icon => Math.Min(icon.Width, icon.Height) >= WantedPx)
			.ThenByDescending(icon => icon.Score)
			.ThenBy(icon => Math.Abs(Math.Min(icon.Width, icon.Height) - WantedPx))
			.ThenBy(icon => icon.Id)
			.FirstOrDefault();

	public static IReadOnlyList<SgdbGame> ParseGames(string? json)
	{
		var list = new List<SgdbGame>();
		foreach (JsonElement item in DataArray(json))
		{
			if (item.ValueKind != JsonValueKind.Object) continue;
			int id = Number(item, "id");
			string name = Text(item, "name");
			if (id <= 0 || name.Length == 0) continue;
			list.Add(new SgdbGame(id, name, Flag(item, "verified")));
			if (list.Count >= 50) break;
		}
		return list;
	}

	// A shortcut's game among SteamGridDB's search results: the same name (verified first), else one that begins with
	// the other, else enough words in common; otherwise none (a wrong icon is worse than Core's emblem).
	public static SgdbGame? ChooseGame(IEnumerable<SgdbGame> games, string wanted)
	{
		string target = Normalize(wanted);
		if (target.Length == 0) return null;
		var list = games.ToList();
		SgdbGame? exact = list.Where(game => Normalize(game.Name) == target).OrderByDescending(game => game.Verified).FirstOrDefault();
		if (exact is not null) return exact;
		SgdbGame? prefix = list.FirstOrDefault(game =>
		{
			string name = Normalize(game.Name);
			return name.Length >= 4 && target.Length >= 4 && (name.StartsWith(target + " ", StringComparison.Ordinal) || target.StartsWith(name + " ", StringComparison.Ordinal));
		});
		if (prefix is not null) return prefix;
		var words = target.Split(' ').ToHashSet(StringComparer.Ordinal);
		return list
			.Select(game => (game, score: Overlap(words, Normalize(game.Name).Split(' ').ToHashSet(StringComparer.Ordinal))))
			.Where(pair => pair.score >= 0.6)
			.OrderByDescending(pair => pair.score)
			.Select(pair => pair.game)
			.FirstOrDefault();
	}

	private static double Overlap(HashSet<string> a, HashSet<string> b)
	{
		if (a.Count == 0 || b.Count == 0) return 0;
		int common = a.Count(b.Contains);
		return (double)common / (a.Count + b.Count - common);
	}

	private static IEnumerable<JsonElement> DataArray(string? json)
	{
		if (string.IsNullOrWhiteSpace(json)) return Array.Empty<JsonElement>();
		try
		{
			using JsonDocument document = JsonDocument.Parse(json);
			JsonElement root = document.RootElement;
			if (root.ValueKind != JsonValueKind.Object || !root.TryGetProperty("success", out JsonElement ok) || ok.ValueKind != JsonValueKind.True) return Array.Empty<JsonElement>();
			if (!root.TryGetProperty("data", out JsonElement data) || data.ValueKind != JsonValueKind.Array) return Array.Empty<JsonElement>();
			return data.EnumerateArray().Select(item => item.Clone()).ToList();
		}
		catch (JsonException) { return Array.Empty<JsonElement>(); }
	}

	private static string Text(JsonElement item, string name) => item.TryGetProperty(name, out JsonElement value) && value.ValueKind == JsonValueKind.String ? value.GetString() ?? "" : "";
	private static int Number(JsonElement item, string name) => item.TryGetProperty(name, out JsonElement value) && value.ValueKind == JsonValueKind.Number && value.TryGetInt32(out int number) ? number : 0;
	private static bool Flag(JsonElement item, string name) => item.TryGetProperty(name, out JsonElement value) && value.ValueKind == JsonValueKind.True;

	// ---------- the game's own executable ----------

	public static string? ReadVdfValue(string text, string key)
	{
		Match match = Regex.Match(text, "\"" + Regex.Escape(key) + "\"\\s+\"(?<value>[^\"]*)\"", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
		return match.Success ? match.Groups["value"].Value : null;
	}

	private static readonly string[] SkippedExecutables =
	{
		"unins", "uninstall", "setup", "install", "redist", "vcredist", "vc_redist", "dxsetup", "dxwebsetup", "directx", "dotnet", "crash", "report",
		"helper", "updater", "patcher", "cleanup", "prereq", "ue4prereq", "easyanticheat", "battleye", "beservice", "cefsharp", "touchup", "activation",
		"cleanmem", "quicksfv", "physx", "oalinst", "vcrun",
	};
	private static readonly string[] SkippedFolders =
	{
		"_commonredist", "commonredist", "redist", "redists", "redistributables", "directx", "support", "installer", "installers", "__installer",
		"prereq", "prereqs", "prerequisites", "easyanticheat", "battleye", "dotnet", "vcredist", "engine",
	};

	// The game's executable among the install folder's .exe files (paths relative to it, with their sizes): not an
	// installer, a redistributable, an anti-cheat or a crash reporter; the one named like the game or its folder (or its
	// initials, "RDR2"), shallow and large first. Null when nothing qualifies.
	public static string? ChooseExecutable(IEnumerable<(string RelativePath, long Size)> files, string? gameName, string? installDir)
	{
		string game = Normalize(gameName).Replace(" ", ""), folder = Normalize(installDir).Replace(" ", ""), initials = Initials(gameName);
		(string Path, double Score)? best = null;
		foreach ((string relative, long size) in files)
		{
			string[] parts = relative.Replace('\\', '/').Split('/', StringSplitOptions.RemoveEmptyEntries);
			if (parts.Length == 0 || parts.Length > 4 || !parts[^1].EndsWith(".exe", StringComparison.OrdinalIgnoreCase)) continue;
			if (parts[..^1].Any(part => SkippedFolders.Contains(part.ToLowerInvariant()))) continue;
			string stem = Normalize(Path.GetFileNameWithoutExtension(parts[^1])).Replace(" ", "");
			if (stem.Length == 0 || SkippedExecutables.Any(stem.Contains)) continue;
			double score = 0;
			if (stem == game || stem == folder) score += 100;
			else if ((game.Length >= 3 && stem.Length >= 3 && (game.Contains(stem) || stem.Contains(game))) || (initials.Length >= 2 && stem == initials)) score += 60;
			else if (folder.Length >= 3 && stem.Length >= 3 && (folder.Contains(stem) || stem.Contains(folder))) score += 50;
			score -= 10 * (parts.Length - 1);
			score += Math.Min(30, Math.Max(0, size) / (10.0 * 1024 * 1024));
			if (best is null || score > best.Value.Score) best = (string.Join('\\', parts), score);
		}
		return best?.Path;
	}

	// "Red Dead Redemption 2" -> "rdr2": each word's first letter, numbers kept whole.
	public static string Initials(string? name) =>
		string.Concat(Normalize(name).Split(' ', StringSplitOptions.RemoveEmptyEntries).Select(word => char.IsDigit(word[0]) ? word : word[..1]));

	// A group icon resource (GRPICONDIR: reserved, type 1, count, then 14-byte entries) as its images.
	public static IReadOnlyList<IconDirEntry> ParseGroupIcon(ReadOnlySpan<byte> data)
	{
		var list = new List<IconDirEntry>();
		if (data.Length < 6 || BitConverter.ToUInt16(data[2..4]) != 1) return list;
		int count = BitConverter.ToUInt16(data[4..6]);
		for (int i = 0; i < count && 6 + (i + 1) * 14 <= data.Length; i++)
		{
			ReadOnlySpan<byte> entry = data.Slice(6 + i * 14, 14);
			int width = entry[0] == 0 ? 256 : entry[0], height = entry[1] == 0 ? 256 : entry[1];
			list.Add(new IconDirEntry(width, height, BitConverter.ToUInt16(entry[6..8]), BitConverter.ToInt32(entry[8..12]), BitConverter.ToUInt16(entry[12..14])));
		}
		return list;
	}

	// The largest image (then the deepest colour) of a group icon, if it can be shown at all.
	public static IconDirEntry? LargestEntry(IEnumerable<IconDirEntry> entries) =>
		entries.Where(entry => Showable(entry.Width, entry.Height))
			.OrderByDescending(entry => Math.Min(entry.Width, entry.Height)).ThenByDescending(entry => entry.BitCount).FirstOrDefault();

	// An icon resource's image as a PNG: a PNG as it is, a 32-bit bitmap (BITMAPINFOHEADER, bottom-up BGRA, then the AND
	// mask) encoded; anything else (palette bitmaps) is null. Never scaled.
	public static byte[]? IconImageToPng(byte[]? image)
	{
		if (image is null || image.Length < 40) return null;
		if (IsPng(image)) return UsablePng(image) ? image : null;
		int header = BitConverter.ToInt32(image, 0), width = BitConverter.ToInt32(image, 4), height = BitConverter.ToInt32(image, 8) / 2;
		int bits = BitConverter.ToUInt16(image, 14), compression = BitConverter.ToInt32(image, 16);
		if (header < 40 || bits != 32 || compression != 0 || !Showable(width, height) || width > 1024 || height > 1024) return null;
		int stride = width * 4, maskStride = ((width + 31) / 32) * 4;
		long needed = header + (long)stride * height;
		if (image.Length < needed) return null;
		bool hasMask = image.Length >= needed + (long)maskStride * height;
		var rgba = new byte[width * height * 4];
		bool anyAlpha = false;
		for (int y = 0; y < height; y++)
		{
			int source = header + (height - 1 - y) * stride;
			for (int x = 0; x < width; x++)
			{
				int s = source + x * 4, d = (y * width + x) * 4;
				rgba[d] = image[s + 2]; rgba[d + 1] = image[s + 1]; rgba[d + 2] = image[s]; rgba[d + 3] = image[s + 3];
				if (image[s + 3] != 0) anyAlpha = true;
			}
		}
		if (!anyAlpha)
		{
			for (int y = 0; y < height; y++)
				for (int x = 0; x < width; x++)
				{
					bool transparent = hasMask && (image[needed + (long)(height - 1 - y) * maskStride + x / 8] & (0x80 >> (x % 8))) != 0;
					rgba[(y * width + x) * 4 + 3] = transparent ? (byte)0 : (byte)255;
				}
		}
		return EncodePng(width, height, rgba);
	}

	// A plain RGBA PNG (8 bits a channel, no interlace, filter 0 on every row).
	public static byte[] EncodePng(int width, int height, byte[] rgba)
	{
		if (width <= 0 || height <= 0 || rgba.Length != width * height * 4) throw new ArgumentException("Bad image size.");
		using var output = new MemoryStream();
		output.Write(PngSignature);
		var ihdr = new byte[13];
		WriteBigEndian(ihdr, 0, width); WriteBigEndian(ihdr, 4, height);
		ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
		WriteChunk(output, "IHDR", ihdr);
		using (var raw = new MemoryStream())
		{
			using (var zlib = new ZLibStream(raw, CompressionLevel.Optimal, leaveOpen: true))
			{
				for (int y = 0; y < height; y++)
				{
					zlib.WriteByte(0);
					zlib.Write(rgba, y * width * 4, width * 4);
				}
			}
			WriteChunk(output, "IDAT", raw.ToArray());
		}
		WriteChunk(output, "IEND", Array.Empty<byte>());
		return output.ToArray();
	}

	private static void WriteBigEndian(byte[] target, int offset, int value)
	{
		target[offset] = (byte)(value >> 24); target[offset + 1] = (byte)(value >> 16); target[offset + 2] = (byte)(value >> 8); target[offset + 3] = (byte)value;
	}

	private static void WriteChunk(Stream output, string type, byte[] data)
	{
		var length = new byte[4];
		WriteBigEndian(length, 0, data.Length);
		output.Write(length);
		byte[] name = Encoding.ASCII.GetBytes(type);
		output.Write(name);
		output.Write(data);
		uint crc = Crc32(name, 0xFFFFFFFFu);
		crc = Crc32(data, crc) ^ 0xFFFFFFFFu;
		var tail = new byte[4];
		WriteBigEndian(tail, 0, unchecked((int)crc));
		output.Write(tail);
	}

	private static readonly uint[] CrcTable = Enumerable.Range(0, 256).Select(n =>
	{
		uint c = (uint)n;
		for (int k = 0; k < 8; k++) c = (c & 1) != 0 ? 0xEDB88320u ^ (c >> 1) : c >> 1;
		return c;
	}).ToArray();

	private static uint Crc32(byte[] data, uint crc)
	{
		foreach (byte b in data) crc = CrcTable[(crc ^ b) & 0xFF] ^ (crc >> 8);
		return crc;
	}

	// ---------- the background fill ----------

	// Which of the wanted games (recently played and favourites, in the plugin's order) still need a look: each once, not
	// cached, not missed within MissRetry, at most MaxWarm.
	public static IReadOnlyList<LaunchIconRequest> PlanWarm(IEnumerable<LaunchIconRequest> wanted, Func<uint, bool> cached, IReadOnlyDictionary<uint, DateTimeOffset> misses, DateTimeOffset now)
	{
		var seen = new HashSet<uint>();
		var plan = new List<LaunchIconRequest>();
		foreach (LaunchIconRequest item in wanted)
		{
			if (item.AppId == 0 || !seen.Add(item.AppId)) continue;
			if (cached(item.AppId)) continue;
			if (misses.TryGetValue(item.AppId, out DateTimeOffset missed) && now - missed < MissRetry) continue;
			plan.Add(item with { Name = item.Name.Length > MaxName ? item.Name[..MaxName] : item.Name });
			if (plan.Count >= MaxWarm) break;
		}
		return plan;
	}

	public static Dictionary<uint, DateTimeOffset> ParseMisses(string? json)
	{
		var result = new Dictionary<uint, DateTimeOffset>();
		if (string.IsNullOrWhiteSpace(json)) return result;
		try
		{
			if (JsonNode.Parse(json) is not JsonObject file) return result;
			foreach ((string key, JsonNode? value) in file)
				if (uint.TryParse(key, NumberStyles.None, CultureInfo.InvariantCulture, out uint appId) && value is JsonValue number && number.TryGetValue(out long seconds) && seconds > 0)
					result[appId] = DateTimeOffset.FromUnixTimeSeconds(seconds);
		}
		catch (JsonException) { }
		return result;
	}

	public static string SerializeMisses(IReadOnlyDictionary<uint, DateTimeOffset> misses)
	{
		var file = new JsonObject();
		foreach ((uint appId, DateTimeOffset at) in misses.OrderBy(pair => pair.Key)) file[appId.ToString(CultureInfo.InvariantCulture)] = at.ToUnixTimeSeconds();
		return file.ToJsonString();
	}

	// ---------- the key, where the desktop app keeps it ----------

	// The desktop app's settings (%APPDATA%\Playhub\settings.json, PlayhubSettings.SteamGridDbApiKey, read without regard
	// to case as its SettingsService does). Null when absent, empty or not plausible.
	public static string? ReadKey(string? settingsJson)
	{
		if (string.IsNullOrWhiteSpace(settingsJson)) return null;
		try
		{
			using JsonDocument document = JsonDocument.Parse(settingsJson);
			if (document.RootElement.ValueKind != JsonValueKind.Object) return null;
			foreach (JsonProperty property in document.RootElement.EnumerateObject())
				if (property.Name.Equals(KeyProperty, StringComparison.OrdinalIgnoreCase) && property.Value.ValueKind == JsonValueKind.String)
				{
					string key = (property.Value.GetString() ?? "").Trim();
					return ValidKey(key) ? key : null;
				}
		}
		catch (JsonException) { }
		return null;
	}

	// The same file with the key set and everything else kept (other settings, their order and their names). A file
	// that is not a JSON object is refused (null): the desktop app would read it back from its backup instead.
	public static string? WriteKey(string? settingsJson, string key)
	{
		JsonObject file;
		if (string.IsNullOrWhiteSpace(settingsJson)) file = new JsonObject();
		else
		{
			try { if (JsonNode.Parse(settingsJson) is JsonObject parsed) file = parsed; else return null; }
			catch (JsonException) { return null; }
		}
		string? existing = file.Select(pair => pair.Key).FirstOrDefault(name => name.Equals(KeyProperty, StringComparison.OrdinalIgnoreCase));
		if (existing is not null && existing != KeyProperty) file.Remove(existing);
		file[KeyProperty] = key.Trim();
		return file.ToJsonString(new JsonSerializerOptions { WriteIndented = true });
	}
}
