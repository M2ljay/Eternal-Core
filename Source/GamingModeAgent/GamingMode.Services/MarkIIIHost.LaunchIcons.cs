using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;

namespace GamingMode.Services;

// Eternal Core 3.5.2 (Warp): high-resolution game icons for Warp's crimson ring (rules and parsers in LaunchIcons.cs, the
// executable's own icon in LaunchIcons.Windows.cs). The plugin asks through its backend (main.py core_launch_icon) and
// gets a PNG data URL; Warp shows Core's emblem until it arrives and never waits for it.
//
// - Cache: %LOCALAPPDATA%\Playhub\LaunchIcons\<appid>.png (Core's data folder, AppPaths.LocalDataRoot), plus misses.json
//   (games with no icon anywhere, tried again after LaunchIconPolicy.MissRetry).
// - Background: the plugin sends its recently played and favourite games (core_launch_icons_warm); one is looked up every
//   LaunchIconPolicy.BackgroundGap, never while a game runs.
// - The SteamGridDB key is the one the desktop app stores (%APPDATA%\Playhub\settings.json, SteamGridDbApiKey), read at
//   use; Big Picture can save one there (Settings > Core > Look > Launch screen). It goes only in the Authorization
//   header of requests to SteamGridDB's API (never in a URL), and is never logged or answered back. Images are fetched
//   without it, from SteamGridDB's hosts only.
internal sealed partial class MarkIIIHost
{
	private readonly object _iconSync = new();
	private readonly List<LaunchIconRequest> _iconQueue = new();
	private readonly Dictionary<uint, Task<byte[]?>> _iconWork = new();
	private Dictionary<uint, DateTimeOffset>? _iconMisses;
	private DateTimeOffset _iconNextAt = DateTimeOffset.MinValue;
	private readonly HttpClient _iconHttp = new(new HttpClientHandler { AllowAutoRedirect = false, UseCookies = false }) { Timeout = TimeSpan.FromSeconds(12) };

	private static string IconCacheDirectory => Path.Combine(global::Playhub.Services.AppPaths.LocalDataRoot, LaunchIconPolicy.CacheFolderName);
	private static string IconCachePath(uint appId) => Path.Combine(IconCacheDirectory, LaunchIconPolicy.CacheFileName(appId));
	private static string DesktopSettingsFile => global::Playhub.Services.AppPaths.SettingsFile;

	// ---------- the key ----------

	// The desktop app's key (its settings file, then the backup it keeps), or null. Never logged.
	private static string? SteamGridDbKey()
	{
		foreach (string candidate in new[] { DesktopSettingsFile, DesktopSettingsFile + ".bak" })
		{
			try
			{
				if (!File.Exists(candidate) || new FileInfo(candidate).Length > 4 * 1024 * 1024) continue;
				if (LaunchIconPolicy.ReadKey(File.ReadAllText(candidate)) is { } key) return key;
			}
			catch (Exception error) when (error is IOException or UnauthorizedAccessException) { }
		}
		return null;
	}

	// "ok", "invalid-key" (SteamGridDB refused it) or "unchecked" (SteamGridDB could not be reached).
	private async Task<string> CheckSteamGridDbKeyAsync(string key)
	{
		try
		{
			using var request = new HttpRequestMessage(HttpMethod.Get, LaunchIconPolicy.ApiBase + LaunchIconPolicy.SearchPath("Portal"));
			request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", key);
			using HttpResponseMessage response = await _iconHttp.SendAsync(request, HttpCompletionOption.ResponseHeadersRead).ConfigureAwait(false);
			if (response.StatusCode is HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden) return "invalid-key";
			return response.IsSuccessStatusCode ? "ok" : "unchecked";
		}
		catch (Exception error) when (error is HttpRequestException or TaskCanceledException or IOException) { return "unchecked"; }
	}

	// The key into the desktop app's settings file (everything else in it kept; its backup refreshed as the desktop app
	// does, AppPaths.WriteAtomicAsync). Note: a desktop app left open writes its own copy back on its next save.
	private async Task<bool> SaveSteamGridDbKeyAsync(string key)
	{
		string? current = null;
		foreach (string candidate in new[] { DesktopSettingsFile, DesktopSettingsFile + ".bak" })
		{
			try { if (File.Exists(candidate)) { current = File.ReadAllText(candidate); if (LaunchIconPolicy.WriteKey(current, key) is not null) break; } }
			catch (Exception error) when (error is IOException or UnauthorizedAccessException) { current = null; }
		}
		string? next = LaunchIconPolicy.WriteKey(current, key);
		if (next is null) return false;
		await global::Playhub.Services.AppPaths.WriteAtomicAsync(DesktopSettingsFile, next).ConfigureAwait(false);
		return LaunchIconPolicy.ReadKey(File.ReadAllText(DesktopSettingsFile)) == key.Trim();
	}

	// ---------- the cache ----------

	private static byte[]? CachedIcon(uint appId)
	{
		try
		{
			string path = IconCachePath(appId);
			if (!File.Exists(path) || new FileInfo(path).Length > LaunchIconPolicy.MaxBytes) return null;
			byte[] data = File.ReadAllBytes(path);
			return LaunchIconPolicy.UsablePng(data) ? data : null;
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException) { return null; }
	}

	private static void StoreIcon(uint appId, byte[] png)
	{
		Directory.CreateDirectory(IconCacheDirectory);
		string path = IconCachePath(appId), temporary = path + "." + Guid.NewGuid().ToString("N") + ".tmp";
		File.WriteAllBytes(temporary, png);
		File.Move(temporary, path, overwrite: true);
	}

	private Dictionary<uint, DateTimeOffset> IconMisses()
	{
		lock (_iconSync)
		{
			if (_iconMisses is null)
			{
				string path = Path.Combine(IconCacheDirectory, LaunchIconPolicy.MissesFileName);
				try { _iconMisses = LaunchIconPolicy.ParseMisses(File.Exists(path) ? File.ReadAllText(path) : null); }
				catch (Exception error) when (error is IOException or UnauthorizedAccessException) { _iconMisses = new(); }
			}
			return _iconMisses;
		}
	}

	private void NoteIconMiss(uint appId, bool missed)
	{
		Dictionary<uint, DateTimeOffset> misses = IconMisses();
		string text;
		lock (_iconSync)
		{
			if (missed) misses[appId] = DateTimeOffset.UtcNow;
			else if (!misses.Remove(appId)) return;
			text = LaunchIconPolicy.SerializeMisses(misses);
		}
		try
		{
			Directory.CreateDirectory(IconCacheDirectory);
			global::Playhub.Shared.AtomicFile.WriteAllText(Path.Combine(IconCacheDirectory, LaunchIconPolicy.MissesFileName), text);
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException) { }
	}

	// ---------- resolving ----------

	// One lookup per app at a time; a launch and the background share it.
	private Task<byte[]?> IconTask(uint appId, string name, string why)
	{
		lock (_iconSync)
		{
			if (_iconWork.TryGetValue(appId, out Task<byte[]?>? running)) return running;
			Task<byte[]?> task = Task.Run(() => ResolveIconAsync(appId, name, why));
			_iconWork[appId] = task;
			_ = task.ContinueWith(_ => { lock (_iconSync) _iconWork.Remove(appId); }, TaskScheduler.Default);
			return task;
		}
	}

	private async Task<byte[]?> ResolveIconAsync(uint appId, string name, string why)
	{
		if (CachedIcon(appId) is { } cached) return cached;
		string source = "none";
		string? failure = null;
		bool transient = false;
		byte[]? png = null;
		try
		{
			if (SteamGridDbKey() is { } key)
			{
				(png, failure, transient) = await FromSteamGridDbAsync(key, appId, name).ConfigureAwait(false);
				if (png is not null) source = "SteamGridDB";
			}
			else failure = "no SteamGridDB key";
			if (png is null && !LaunchIconPolicy.IsShortcut(appId))
			{
				png = FromExecutable(appId);
				if (png is not null) source = "the game's executable";
			}
			if (png is not null)
			{
				StoreIcon(appId, png);
				NoteIconMiss(appId, false);
			}
			else if (!transient) NoteIconMiss(appId, true);
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException or HttpRequestException or TaskCanceledException)
		{
			failure = error.GetType().Name;
			png = null;
		}
		(int Width, int Height)? size = png is null ? null : LaunchIconPolicy.PngSize(png);
		_logger.Info($"Launch icons: app {appId} ({why}): {(png is null ? $"none ({failure ?? "no icon of 128 px or more"})" : $"{source}, {size?.Width} px")}.");
		return png;
	}

	private async Task<(byte[]? Png, string? Failure, bool Transient)> FromSteamGridDbAsync(string key, uint appId, string name)
	{
		string path;
		if (LaunchIconPolicy.IsShortcut(appId))
		{
			string search = LaunchIconPolicy.SearchName(name);
			if (search.Length == 0) return (null, "no name to search", false);
			(string? found, string? searchFailure, bool searchTransient) = await GetApiAsync(key, LaunchIconPolicy.SearchPath(search)).ConfigureAwait(false);
			if (found is null) return (null, searchFailure, searchTransient);
			SgdbGame? game = LaunchIconPolicy.ChooseGame(LaunchIconPolicy.ParseGames(found), search);
			if (game is null) return (null, "no matching game on SteamGridDB", false);
			path = LaunchIconPolicy.GameIconsPath(game.Id);
		}
		else path = LaunchIconPolicy.SteamIconsPath(appId);
		(string? json, string? failure, bool transient) = await GetApiAsync(key, path).ConfigureAwait(false);
		if (json is null) return (null, failure, transient);
		SgdbIcon? icon = LaunchIconPolicy.ChooseIcon(LaunchIconPolicy.ParseIcons(json));
		if (icon is null) return (null, "no square PNG icon of 128 px or more on SteamGridDB", false);
		byte[]? png = await DownloadImageAsync(icon.Url).ConfigureAwait(false);
		return png is not null && LaunchIconPolicy.UsablePng(png) ? (png, null, false) : (null, "SteamGridDB's icon could not be read", png is null);
	}

	// A SteamGridDB API answer (at most 1 MB), or why not; transient when trying later may help.
	private async Task<(string? Json, string? Failure, bool Transient)> GetApiAsync(string key, string path)
	{
		try
		{
			using var request = new HttpRequestMessage(HttpMethod.Get, LaunchIconPolicy.ApiBase + path);
			request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", key);
			using HttpResponseMessage response = await _iconHttp.SendAsync(request, HttpCompletionOption.ResponseHeadersRead).ConfigureAwait(false);
			if (response.StatusCode is HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden) return (null, "SteamGridDB refused the key", true);
			if (response.StatusCode == HttpStatusCode.NotFound) return (null, "not on SteamGridDB", false);
			if (!response.IsSuccessStatusCode) return (null, $"SteamGridDB answered {(int)response.StatusCode}", true);
			byte[]? body = await ReadCappedAsync(response, 1024 * 1024).ConfigureAwait(false);
			return body is null ? (null, "SteamGridDB's answer was too large", true) : (System.Text.Encoding.UTF8.GetString(body), null, false);
		}
		catch (Exception error) when (error is HttpRequestException or TaskCanceledException or IOException) { return (null, "SteamGridDB unreachable", true); }
	}

	private async Task<byte[]?> DownloadImageAsync(string url)
	{
		if (!LaunchIconPolicy.TrustedImageUrl(url)) return null;
		try
		{
			using var request = new HttpRequestMessage(HttpMethod.Get, url);
			using HttpResponseMessage response = await _iconHttp.SendAsync(request, HttpCompletionOption.ResponseHeadersRead).ConfigureAwait(false);
			return response.IsSuccessStatusCode ? await ReadCappedAsync(response, LaunchIconPolicy.MaxBytes).ConfigureAwait(false) : null;
		}
		catch (Exception error) when (error is HttpRequestException or TaskCanceledException or IOException) { return null; }
	}

	private static async Task<byte[]?> ReadCappedAsync(HttpResponseMessage response, int maximum)
	{
		if (response.Content.Headers.ContentLength > maximum) return null;
		await using Stream source = await response.Content.ReadAsStreamAsync().ConfigureAwait(false);
		using var buffer = new MemoryStream();
		var chunk = new byte[16384];
		int count;
		while ((count = await source.ReadAsync(chunk).ConfigureAwait(false)) > 0)
		{
			if (buffer.Length + count > maximum) return null;
			buffer.Write(chunk, 0, count);
		}
		return buffer.ToArray();
	}

	// The game's own executable icon: its install folder from Steam's appmanifest (installdir), the executable chosen
	// there (LaunchIconPolicy.ChooseExecutable), its largest icon (ExecutableIconReader). Steam games only.
	private byte[]? FromExecutable(uint appId)
	{
		if (SteamRoot() is not { } steamRoot) return null;
		foreach (string steamApps in SteamAppsRoots(steamRoot))
		{
			string manifest = Path.Combine(steamApps, $"appmanifest_{appId.ToString(CultureInfo.InvariantCulture)}.acf");
			if (!File.Exists(manifest)) continue;
			string text = File.ReadAllText(manifest);
			string? installDir = LaunchIconPolicy.ReadVdfValue(text, "installdir");
			if (string.IsNullOrWhiteSpace(installDir) || installDir.IndexOfAny(Path.GetInvalidPathChars()) >= 0 || installDir.Contains("..", StringComparison.Ordinal)) return null;
			string folder = Path.Combine(steamApps, "common", installDir);
			if (!Directory.Exists(folder)) return null;
			var files = new List<(string, long)>();
			var options = new EnumerationOptions { RecurseSubdirectories = true, MaxRecursionDepth = 3, IgnoreInaccessible = true, AttributesToSkip = FileAttributes.ReparsePoint };
			foreach (string file in Directory.EnumerateFiles(folder, "*.exe", options))
			{
				try { files.Add((Path.GetRelativePath(folder, file), new FileInfo(file).Length)); } catch (IOException) { }
				if (files.Count >= 400) break;
			}
			string? chosen = LaunchIconPolicy.ChooseExecutable(files, LaunchIconPolicy.ReadVdfValue(text, "name"), installDir);
			return chosen is null ? null : ExecutableIconReader.LargestPng(Path.Combine(folder, chosen));
		}
		return null;
	}

	private static IEnumerable<string> SteamAppsRoots(string steamRoot)
	{
		var roots = new List<string>();
		string primary = Path.Combine(steamRoot, "steamapps");
		if (Directory.Exists(primary)) roots.Add(primary);
		string libraries = Path.Combine(primary, "libraryfolders.vdf");
		try
		{
			if (File.Exists(libraries))
				foreach (Match match in Regex.Matches(File.ReadAllText(libraries), "\"path\"\\s+\"(?<path>[^\"]+)\"", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant))
				{
					string candidate = Path.Combine(match.Groups["path"].Value.Replace("\\\\", "\\"), "steamapps");
					if (Directory.Exists(candidate) && !roots.Contains(candidate, StringComparer.OrdinalIgnoreCase)) roots.Add(candidate);
				}
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException) { }
		return roots;
	}

	// ---------- the background fill (every five seconds from the Mark III loop) ----------

	private void CheckLaunchIcons()
	{
		if (DateTimeOffset.Now < _iconNextAt) return;
		LaunchIconRequest next;
		lock (_iconSync)
		{
			if (_iconQueue.Count == 0) return;
			next = _iconQueue[0];
		}
		if (GameRunning()) return;
		lock (_iconSync) _iconQueue.Remove(next);
		_iconNextAt = DateTimeOffset.Now + LaunchIconPolicy.BackgroundGap;
		_ = IconTask(next.AppId, next.Name, "background");
	}

	private static IReadOnlyList<LaunchIconRequest> ReadIconItems(JsonElement? body)
	{
		var items = new List<LaunchIconRequest>();
		if (body is not { } value || !value.TryGetProperty("items", out JsonElement list) || list.ValueKind != JsonValueKind.Array) return items;
		foreach (JsonElement item in list.EnumerateArray().Take(LaunchIconPolicy.MaxWarm * 2))
		{
			if (item.ValueKind != JsonValueKind.Object || !item.TryGetProperty("appid", out JsonElement id) || id.ValueKind != JsonValueKind.Number || !id.TryGetUInt32(out uint appId) || appId == 0) continue;
			string name = item.TryGetProperty("name", out JsonElement text) && text.ValueKind == JsonValueKind.String ? text.GetString() ?? "" : "";
			items.Add(new LaunchIconRequest(appId, name.Length > 200 ? name[..200] : name));
		}
		return items;
	}

	// ---------- HTTP ----------

	private void MapLaunchIcons(WebApplication app)
	{
		app.MapGet("/launch/icon", (Func<HttpContext, Task<IResult>>)(async context =>
		{
			if (!Local(context)) return Results.StatusCode(403);
			if (!uint.TryParse(context.Request.Query["appid"].ToString(), NumberStyles.None, CultureInfo.InvariantCulture, out uint appId) || appId == 0)
				return Results.Json(new { ok = false, error = "bad-request" }, statusCode: 400);
			string name = context.Request.Query["name"].ToString();
			if (name.Length > 200) name = name[..200];
			Task<byte[]?> task = IconTask(appId, name, "launch");
			Task finished = await Task.WhenAny(task, Task.Delay(LaunchIconPolicy.OnDemandWait)).ConfigureAwait(false);
			if (finished != task) return Results.Json(new { ok = false, error = "pending" });
			byte[]? png = await task.ConfigureAwait(false);
			if (png is null || LaunchIconPolicy.PngSize(png) is not { } size) return Results.Json(new { ok = false, error = "none" });
			return Results.Json(new { ok = true, dataUrl = LaunchIconPolicy.DataUrl(png), size = Math.Min(size.Width, size.Height) });
		}));
		app.MapPost("/launch/icons/warm", (Func<HttpContext, Task<IResult>>)(async context =>
		{
			if (!Local(context)) return Results.StatusCode(403);
			IReadOnlyList<LaunchIconRequest> wanted = ReadIconItems(await ReadJarvisBodyAsync(context).ConfigureAwait(false));
			Dictionary<uint, DateTimeOffset> misses = IconMisses();
			IReadOnlyList<LaunchIconRequest> plan;
			lock (_iconSync) plan = LaunchIconPolicy.PlanWarm(wanted, appId => File.Exists(IconCachePath(appId)) || _iconWork.ContainsKey(appId), new Dictionary<uint, DateTimeOffset>(misses), DateTimeOffset.UtcNow);
			lock (_iconSync) { _iconQueue.Clear(); _iconQueue.AddRange(plan); }
			if (plan.Count > 0) _logger.Info($"Launch icons: {plan.Count} of {wanted.Count} recent and favourite games queued for the background fill.");
			return Results.Json(new { ok = true, queued = plan.Count });
		}));
		app.MapGet("/launch/icons/state", (Func<HttpContext, IResult>)(context =>
		{
			if (!Local(context)) return Results.StatusCode(403);
			int cached = 0;
			try { if (Directory.Exists(IconCacheDirectory)) cached = Directory.EnumerateFiles(IconCacheDirectory, "*.png").Count(); } catch (Exception error) when (error is IOException or UnauthorizedAccessException) { }
			int queued;
			lock (_iconSync) queued = _iconQueue.Count;
			// Whether a key is saved, never the key.
			return Results.Json(new { ok = true, keySaved = SteamGridDbKey() is not null, cached, queued });
		}));
		// Big Picture saves the SteamGridDB key typed with Steam's on-screen keyboard where the desktop app keeps it. A key
		// SteamGridDB refuses is not saved; one it cannot check now is. Never answered back, never logged.
		app.MapPost("/launch/icons/key", (Func<HttpContext, Task<IResult>>)(async context =>
		{
			if (!Local(context)) return Results.StatusCode(403);
			string? value = BodyText(await ReadJarvisBodyAsync(context).ConfigureAwait(false), "value")?.Trim();
			if (!LaunchIconPolicy.ValidKey(value)) return Results.Json(new { ok = false, error = "bad-key" });
			string check = await CheckSteamGridDbKeyAsync(value!).ConfigureAwait(false);
			if (check == "invalid-key") { _logger.Info("Launch icons: a SteamGridDB key typed in Big Picture was refused by SteamGridDB; not saved."); return Results.Json(new { ok = false, error = "invalid-key" }); }
			bool saved;
			try { saved = await SaveSteamGridDbKeyAsync(value!).ConfigureAwait(false); }
			catch (Exception error) when (error is IOException or UnauthorizedAccessException)
			{
				_logger.Error("Launch icons: the SteamGridDB key could not be saved.", error);
				return Results.Json(new { ok = false, error = "save-failed" });
			}
			if (!saved) return Results.Json(new { ok = false, error = "save-failed" });
			// A new key: every game is worth another look.
			lock (_iconSync) _iconMisses?.Clear();
			try { File.Delete(Path.Combine(IconCacheDirectory, LaunchIconPolicy.MissesFileName)); } catch (Exception error) when (error is IOException or UnauthorizedAccessException) { }
			_logger.Info($"Launch icons: SteamGridDB key saved from Big Picture ({check}).");
			return Results.Json(new { ok = true, saved = true, check });
		}));
	}
}
