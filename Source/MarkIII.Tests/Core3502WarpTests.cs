using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Text;
using System.Text.Json;
using System.Threading.Tasks;
using GamingMode.Services;

// Eternal Core 3.5.2 (Warp, Vonn's TV: the game icon in Warp's crimson ring looked low resolution): the agent's icon
// resolver (LaunchIcons.cs; the host's routes and the Windows resource reader are compiled by the agent build). Which
// SteamGridDB icon, which search result for a ROM, which executable, never an upscaled icon, the PNG encoder for a
// 32-bit icon bitmap, the background plan, and the desktop app's key property kept intact.
static class Core3502WarpTests
{
	internal static Task Run(Action<bool, string> Check)
	{
		Names(Check);
		SteamGridDb(Check);
		Images(Check);
		Executables(Check);
		Background(Check);
		Key(Check);
		Sources(Check);
		return Task.CompletedTask;
	}

	static void Names(Action<bool, string> Check)
	{
		Check(LaunchIconPolicy.SearchName("Chrono Trigger (SNES)") == "Chrono Trigger", "3.5.2 icons: a ROM's console in brackets is not searched");
		Check(LaunchIconPolicy.SearchName("Halo™  [EU] (Xbox)") == "Halo", "3.5.2 icons: region and console gone, trademark dropped, spaces collapsed");
		Check(LaunchIconPolicy.SearchName("(Untitled)") == "(Untitled)", "3.5.2 icons: a name that is only brackets stays");
		Check(LaunchIconPolicy.Normalize("Pokémon: Red & Blue") == "pokemon red blue", "3.5.2 icons: names compared as plain words");
		Check(LaunchIconPolicy.Initials("Red Dead Redemption 2") == "rdr2", "3.5.2 icons: initials keep numbers whole");
		Check(LaunchIconPolicy.IsShortcut(0x80000001u) && !LaunchIconPolicy.IsShortcut(1174180), "3.5.2 icons: shortcut app ids from 2^31");
		Check(LaunchIconPolicy.CacheFileName(1174180) == "1174180.png", "3.5.2 icons: one PNG per app id");
	}

	static string Icons(params object[] items) => JsonSerializer.Serialize(new { success = true, data = items });

	static void SteamGridDb(Action<bool, string> Check)
	{
		string cdn = "https://cdn2.steamgriddb.com/icon/";
		string json = Icons(
			new { id = 1, url = cdn + "a.png", mime = "image/png", width = 512, height = 512, nsfw = true, humor = false, epilepsy = false, score = 9 },
			new { id = 2, url = cdn + "b.png", mime = "image/png", width = 256, height = 256, nsfw = false, humor = true, epilepsy = false, score = 9 },
			new { id = 3, url = cdn + "c.ico", mime = "image/vnd.microsoft.icon", width = 256, height = 256, nsfw = false, humor = false, epilepsy = false, score = 9 },
			new { id = 4, url = cdn + "d.png", mime = "image/png", width = 64, height = 64, nsfw = false, humor = false, epilepsy = false, score = 50 },
			new { id = 5, url = cdn + "e.png", mime = "image/png", width = 300, height = 256, nsfw = false, humor = false, epilepsy = false, score = 50 },
			new { id = 6, url = cdn + "f.png", mime = "image/png", width = 1024, height = 1024, nsfw = false, humor = false, epilepsy = false, score = 1 },
			new { id = 7, url = cdn + "g.png", mime = "image/png", width = 256, height = 256, nsfw = false, humor = false, epilepsy = false, score = 1 },
			new { id = 8, url = "https://evil.example/h.png", mime = "image/png", width = 256, height = 256, nsfw = false, humor = false, epilepsy = false, score = 99 });
		IReadOnlyList<SgdbIcon> icons = LaunchIconPolicy.ParseIcons(json);
		Check(icons.Count == 8, "3.5.2 icons: SteamGridDB's icon list read");
		Check(LaunchIconPolicy.ChooseIcon(icons)?.Id == 7, "3.5.2 icons: a square PNG of 256 px, no NSFW or humor, from SteamGridDB's own host; closest to 256 px on a tie");
		Check(LaunchIconPolicy.ChooseIcon(icons.Where(icon => icon.Id is 4 or 5))?.Id == 5, "3.5.2 icons: never under 128 px; a non-square one only when no square one qualifies");
		Check(LaunchIconPolicy.ChooseIcon(icons.Where(icon => icon.Id is 1 or 2 or 3 or 4 or 8)) is null, "3.5.2 icons: nothing usable, no icon (Core's emblem stays)");
		foreach (string bad in new[] { "", "[]", "{\"success\":false,\"data\":[]}", "{\"success\":true,\"data\":{}}", "<html>" })
			Check(LaunchIconPolicy.ParseIcons(bad).Count == 0, $"3.5.2 icons: an unexpected answer reads as no icons ({bad})");
		Check(LaunchIconPolicy.TrustedImageUrl("https://cdn2.steamgriddb.com/icon/x.png") && !LaunchIconPolicy.TrustedImageUrl("http://cdn2.steamgriddb.com/x.png")
			&& !LaunchIconPolicy.TrustedImageUrl("https://user:pw@cdn2.steamgriddb.com/x.png") && !LaunchIconPolicy.TrustedImageUrl("https://cdn2.steamgriddb.com:8443/x.png")
			&& !LaunchIconPolicy.TrustedImageUrl("https://steamgriddb.com.evil.example/x.png"), "3.5.2 icons: images only over https from SteamGridDB's hosts");
		Check(LaunchIconPolicy.SteamIconsPath(1174180).StartsWith("icons/steam/1174180?", StringComparison.Ordinal) && LaunchIconPolicy.SteamIconsPath(1).Contains("nsfw=false") && LaunchIconPolicy.SteamIconsPath(1).Contains("humor=false") && LaunchIconPolicy.SteamIconsPath(1).Contains("mimes=image/png"),
			"3.5.2 icons: Steam games by app id, PNG only, no NSFW or humor");
		Check(LaunchIconPolicy.SearchPath("Chrono Trigger") == "search/autocomplete/Chrono%20Trigger", "3.5.2 icons: the search term escaped");

		string games = JsonSerializer.Serialize(new { success = true, data = new object[] {
			new { id = 10, name = "Chrono Trigger: Remastered", verified = false },
			new { id = 11, name = "Chrono Trigger", verified = false },
			new { id = 12, name = "Chrono Trigger", verified = true },
			new { id = 13, name = "Chrono Cross", verified = true } } });
		IReadOnlyList<SgdbGame> found = LaunchIconPolicy.ParseGames(games);
		Check(LaunchIconPolicy.ChooseGame(found, "Chrono Trigger")?.Id == 12, "3.5.2 icons: a ROM's game by the same name, verified first");
		Check(LaunchIconPolicy.ChooseGame(found.Where(game => game.Id is 10 or 13), "Chrono Trigger")?.Id == 10, "3.5.2 icons: else one that begins with the name");
		Check(LaunchIconPolicy.ChooseGame(found.Where(game => game.Id == 13), "Chrono Trigger") is null, "3.5.2 icons: a different game is never taken");
		Check(LaunchIconPolicy.ChooseGame(new[] { new SgdbGame(20, "The Legend of Zelda: A Link to the Past", true) }, "Legend of Zelda A Link to the Past")?.Id == 20, "3.5.2 icons: enough words in common");
	}

	static byte[] Bitmap32(int size, bool alpha, int bits = 32)
	{
		int stride = size * 4, mask = ((size + 31) / 32) * 4;
		var data = new byte[40 + stride * size + mask * size];
		BitConverter.GetBytes(40).CopyTo(data, 0); BitConverter.GetBytes(size).CopyTo(data, 4); BitConverter.GetBytes(size * 2).CopyTo(data, 8);
		BitConverter.GetBytes((ushort)1).CopyTo(data, 12); BitConverter.GetBytes((ushort)bits).CopyTo(data, 14);
		for (int i = 0; i < size * size; i++) { data[40 + i * 4] = 0x4A; data[41 + i * 4] = 0x31; data[42 + i * 4] = 0xE0; data[43 + i * 4] = alpha ? (byte)255 : (byte)0; }
		// The AND mask's first row (the image's bottom row) transparent.
		for (int i = 0; i < mask; i++) data[40 + stride * size + i] = 0xFF;
		return data;
	}

	static (int Width, int Height, byte[] Pixels, bool Ended) Decode(byte[] png)
	{
		int offset = 8, width = 0, height = 0; var idat = new MemoryStream(); bool ended = false;
		while (offset + 8 <= png.Length)
		{
			int length = (png[offset] << 24) | (png[offset + 1] << 16) | (png[offset + 2] << 8) | png[offset + 3];
			string type = Encoding.ASCII.GetString(png, offset + 4, 4);
			if (type == "IHDR") { width = (png[offset + 8] << 24) | (png[offset + 9] << 16) | (png[offset + 10] << 8) | png[offset + 11]; height = (png[offset + 12] << 24) | (png[offset + 13] << 16) | (png[offset + 14] << 8) | png[offset + 15]; }
			if (type == "IDAT") idat.Write(png, offset + 8, length);
			if (type == "IEND") ended = true;
			offset += 12 + length;
		}
		using var inflate = new ZLibStream(new MemoryStream(idat.ToArray()), CompressionMode.Decompress);
		using var raw = new MemoryStream(); inflate.CopyTo(raw);
		return (width, height, raw.ToArray(), ended);
	}

	static void Images(Action<bool, string> Check)
	{
		byte[] big = LaunchIconPolicy.EncodePng(256, 256, new byte[256 * 256 * 4]);
		Check(LaunchIconPolicy.PngSize(big) == (256, 256) && LaunchIconPolicy.UsablePng(big), "3.5.2 icons: a 256 px PNG is shown");
		byte[] small = LaunchIconPolicy.EncodePng(64, 64, new byte[64 * 64 * 4]);
		Check(!LaunchIconPolicy.UsablePng(small) && LaunchIconPolicy.Showable(128, 128) && !LaunchIconPolicy.Showable(127, 256), "3.5.2 icons: never upscaled: under 128 px is not shown");
		Check(LaunchIconPolicy.PngSize(Encoding.ASCII.GetBytes("GIF89a-not-a-png-at-all-really")) is null, "3.5.2 icons: only a PNG reads as one");
		Check(LaunchIconPolicy.DataUrl(new byte[] { 1, 2, 3 }) == "data:image/png;base64,AQID", "3.5.2 icons: the plugin gets a PNG data URL");

		byte[]? converted = LaunchIconPolicy.IconImageToPng(Bitmap32(128, alpha: true));
		Check(converted is not null && LaunchIconPolicy.PngSize(converted) == (128, 128), "3.5.2 icons: a 128 px 32-bit icon bitmap becomes a 128 px PNG (never scaled)");
		var decoded = Decode(converted!);
		Check(decoded.Ended && decoded.Pixels.Length == 128 * (1 + 128 * 4) && decoded.Pixels[1] == 0xE0 && decoded.Pixels[2] == 0x31 && decoded.Pixels[3] == 0x4A && decoded.Pixels[4] == 255,
			"3.5.2 icons: BGRA turned to RGBA, rows filtered 0, the stream closes with IEND");
		var masked = Decode(LaunchIconPolicy.IconImageToPng(Bitmap32(128, alpha: false))!);
		int lastRow = 127 * (1 + 128 * 4);
		Check(masked.Pixels[4] == 255 && masked.Pixels[lastRow + 4] == 0, "3.5.2 icons: without alpha the AND mask decides transparency (bottom-up rows)");
		Check(LaunchIconPolicy.IconImageToPng(Bitmap32(48, alpha: true)) is null && LaunchIconPolicy.IconImageToPng(Bitmap32(128, alpha: true, bits: 8)) is null,
			"3.5.2 icons: a small or palette bitmap gives no icon");
		Check(LaunchIconPolicy.IconImageToPng(big) == big && LaunchIconPolicy.IconImageToPng(small) is null, "3.5.2 icons: a PNG resource is kept as it is, if big enough");

		var group = new List<byte> { 0, 0, 1, 0, 3, 0 };
		foreach ((byte size, ushort bits, ushort id) in new (byte, ushort, ushort)[] { (16, 32, 1), (0, 32, 7), (48, 32, 3) })
		{
			group.AddRange(new byte[] { size, size, 0, 0, 1, 0 }); group.AddRange(BitConverter.GetBytes(bits)); group.AddRange(BitConverter.GetBytes(1234)); group.AddRange(BitConverter.GetBytes(id));
		}
		IReadOnlyList<IconDirEntry> entries = LaunchIconPolicy.ParseGroupIcon(group.ToArray());
		Check(entries.Count == 3 && entries[1].Width == 256 && entries[1].Id == 7, "3.5.2 icons: a group icon's entries (0 means 256 px)");
		Check(LaunchIconPolicy.LargestEntry(entries)?.Id == 7 && LaunchIconPolicy.LargestEntry(entries.Where(entry => entry.Id != 7)) is null, "3.5.2 icons: the largest image, none under 128 px");
	}

	static void Executables(Action<bool, string> Check)
	{
		const long MB = 1024 * 1024;
		var rdr2 = new (string, long)[] { ("PlayRDR2.exe", 2 * MB), ("RDR2.exe", 90 * MB), ("Redistributables\\vcredist_x64.exe", 14 * MB), ("uninstall.exe", 1 * MB), ("_CommonRedist\\DirectX\\DXSETUP.exe", 1 * MB), ("x64\\data\\big.exe", 300 * MB) };
		Check(LaunchIconPolicy.ChooseExecutable(rdr2, "Red Dead Redemption 2", "Red Dead Redemption 2") == "RDR2.exe", "3.5.2 icons: RDR2.exe by the game's initials, not the redistributables or the uninstaller");
		var unreal = new (string, long)[] { ("Hades.exe", 1 * MB), ("Engine\\Binaries\\Win64\\CrashReportClient.exe", 20 * MB), ("x64\\Hades.exe", 40 * MB) };
		Check(LaunchIconPolicy.ChooseExecutable(unreal, "Hades", "Hades") == "Hades.exe", "3.5.2 icons: the game's own name, shallow first; never a crash reporter");
		var none = new (string, long)[] { ("setup.exe", MB), ("unins000.exe", MB), ("a\\b\\c\\d\\game.exe", MB), ("readme.txt", MB) };
		Check(LaunchIconPolicy.ChooseExecutable(none, "Game", "Game") is null, "3.5.2 icons: no executable qualifies, no icon");
		string manifest = "\"AppState\"\n{\n\t\"appid\"\t\t\"1174180\"\n\t\"name\"\t\t\"Red Dead Redemption 2\"\n\t\"installdir\"\t\t\"Red Dead Redemption 2\"\n}";
		Check(LaunchIconPolicy.ReadVdfValue(manifest, "installdir") == "Red Dead Redemption 2" && LaunchIconPolicy.ReadVdfValue(manifest, "missing") is null, "3.5.2 icons: Steam's appmanifest gives the install folder");
	}

	static void Background(Action<bool, string> Check)
	{
		DateTimeOffset now = new(2026, 12, 13, 12, 0, 0, TimeSpan.Zero);
		var misses = new Dictionary<uint, DateTimeOffset> { [30] = now.AddDays(-1), [40] = now.AddDays(-8) };
		var wanted = new[] { new LaunchIconRequest(10, "A"), new LaunchIconRequest(10, "A again"), new LaunchIconRequest(20, "Cached"), new LaunchIconRequest(30, "Missed yesterday"),
			new LaunchIconRequest(40, "Missed last week"), new LaunchIconRequest(0, "Bad"), new LaunchIconRequest(0x80000005u, "Chrono Trigger (SNES)") };
		IReadOnlyList<LaunchIconRequest> plan = LaunchIconPolicy.PlanWarm(wanted, appId => appId == 20, misses, now);
		Check(string.Join(",", plan.Select(item => item.AppId)) == "10,40,2147483653", "3.5.2 icons: each game once, cached and recently missed games skipped, the plugin's order kept");
		Check(LaunchIconPolicy.PlanWarm(Enumerable.Range(1, 200).Select(i => new LaunchIconRequest((uint)i, "G")), _ => false, misses, now).Count == LaunchIconPolicy.MaxWarm, "3.5.2 icons: at most MaxWarm a round");
		Check(LaunchIconPolicy.BackgroundGap >= TimeSpan.FromSeconds(10) && LaunchIconPolicy.OnDemandWait <= TimeSpan.FromSeconds(10), "3.5.2 icons: a low background rate; a launch never waits long");
		Dictionary<uint, DateTimeOffset> back = LaunchIconPolicy.ParseMisses(LaunchIconPolicy.SerializeMisses(misses));
		Check(back.Count == 2 && back[40].ToUnixTimeSeconds() == misses[40].ToUnixTimeSeconds() && LaunchIconPolicy.ParseMisses("not json").Count == 0, "3.5.2 icons: the miss book round-trips and survives a bad file");
	}

	static void Key(Action<bool, string> Check)
	{
		const string key = "0123456789abcdef0123456789abcdef";
		string settings = "{\n  \"Theme\": \"Sistema\",\n  \"steamGridDbApiKey\": \"\",\n  \"PluginStoreLayouts\": { \"a\": \"b\" },\n  \"WindowWidth\": 1200\n}";
		Check(LaunchIconPolicy.ReadKey(settings) is null, "3.5.2 icons: an empty key reads as none");
		string? written = LaunchIconPolicy.WriteKey(settings, " " + key + " ");
		Check(written is not null && LaunchIconPolicy.ReadKey(written) == key, "3.5.2 icons: the key saved where the desktop app keeps it, trimmed");
		using JsonDocument document = JsonDocument.Parse(written!);
		JsonElement root = document.RootElement;
		Check(root.GetProperty("Theme").GetString() == "Sistema" && root.GetProperty("WindowWidth").GetInt32() == 1200 && root.GetProperty("PluginStoreLayouts").GetProperty("a").GetString() == "b",
			"3.5.2 icons: every other desktop setting kept");
		Check(root.EnumerateObject().Count(property => property.Name.Equals(LaunchIconPolicy.KeyProperty, StringComparison.OrdinalIgnoreCase)) == 1 && root.TryGetProperty("SteamGridDbApiKey", out _),
			"3.5.2 icons: one key property, in the desktop app's own spelling");
		Check(LaunchIconPolicy.WriteKey("[1,2]", key) is null && LaunchIconPolicy.WriteKey("{broken", key) is null, "3.5.2 icons: a settings file that is not an object is never overwritten");
		Check(LaunchIconPolicy.ReadKey(LaunchIconPolicy.WriteKey(null, key)) == key, "3.5.2 icons: no settings file yet: one is started");
		Check(LaunchIconPolicy.ValidKey(key) && !LaunchIconPolicy.ValidKey("a b c d e f") && !LaunchIconPolicy.ValidKey("short") && !LaunchIconPolicy.ValidKey(new string('a', 257)) && !LaunchIconPolicy.ValidKey(null),
			"3.5.2 icons: only plausible keys");
	}

	static void Sources(Action<bool, string> Check)
	{
		string host = File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "MarkIIIHost.LaunchIcons.cs.txt"));
		string main = File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "MarkIIIHost.cs.txt"));
		Check(main.Contains("MapLaunchIcons(app);") && main.Contains("CheckLaunchIcons();") && main.Contains("_iconHttp.Dispose()"), "3.5.2 icons: the routes, the background fill and the client wired into Mark III");
		string[] logLines = host.Split('\n').Where(line => line.Contains("_logger.")).ToArray();
		Check(logLines.Length > 0 && logLines.All(line => !line.Contains("{key") && !line.Contains("{value") && !line.Contains("{name") && !line.Contains("{url") && !line.Contains("{path")),
			"3.5.2 icons: no log line carries the key, a name, a URL or a path");
		Check(host.Contains("new AuthenticationHeaderValue(\"Bearer\", key)") && !host.Contains("?key=") && !host.Contains("+ key") && !host.Contains("{key}"), "3.5.2 icons: the key only in the Authorization header");
		Check(host.Contains("keySaved = SteamGridDbKey() is not null") && !host.Contains("key = SteamGridDbKey()") && !System.Text.RegularExpressions.Regex.IsMatch(host, @"Results\.Json\(new \{[^}]*\bkey\b\s*="),
			"3.5.2 icons: the plugin learns whether a key is saved, never the key");
		Check(host.Contains("GameRunning()") && host.Contains("LaunchIconPolicy.BackgroundGap"), "3.5.2 icons: the background fill pauses while a game runs");
		Check(host.Contains("if (!Local(context)) return Results.StatusCode(403);"), "3.5.2 icons: loopback only");
	}
}
