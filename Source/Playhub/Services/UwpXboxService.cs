using Playhub.Models;
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Text;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using VDFParser.Models;

namespace Playhub.Services;

public sealed record SteamGridArtworkOption(string Url, string PreviewUrl, int Width, int Height,
    string? Provider = null, string? AuthorName = null, string? AuthorSteamId = null);
public sealed record SteamGridGameOption(int Id, string Name, int? ReleaseYear, bool Verified);

/// <summary>
/// Imports games and apps from this PC (any .exe) into Steam, with their artwork.
///
/// Uses UWPHook's VDFParser and retains existing Steam identities. Each shortcut starts
/// Playhub.GameSession.exe --game, which tracks the game's lifetime for Steam. Until Mark IV
/// this also imported Xbox, Game Pass, Epic and GOG games (docs/eternal/STEAM-ONLY.md); the
/// class keeps its name so the import's settings and callers stay unchanged.
/// </summary>
public sealed partial class UwpXboxService
{
    // Timeout esplicito: il default di HttpClient è 100s, troppo per il download
    // di una copertina/icona; 30s evita attese lunghe se SteamGridDB non risponde.
    private readonly HttpClient _http = new() { Timeout = TimeSpan.FromSeconds(30) };

    public UwpXboxService()
    {
        _http.Timeout = TimeSpan.FromSeconds(15);
    }

    /// <summary>Reads the real shortcut ID using the exporter's identity predicate; ambiguity never picks another game.</summary>
    public uint? TryGetSteamShortcutAppId(UwpGameEntry game)
    {
        var steamFolder = UwpHookSteamManager.GetSteamFolder();
        if (steamFolder is null) return null;
        try
        {
            return global::Playhub.Importing.ImportedShortcutIdentity.Resolve(
                UwpHookSteamManager.GetUsers(steamFolder).Select(UwpHookSteamManager.ReadShortcuts), entry => MatchesGame(entry, game));
        }
        catch (IOException) { return null; }
        catch (UnauthorizedAccessException) { return null; }
    }

    /// <summary>Reads exact matching profile locations; never authorizes a different shortcut or writes Steam state.</summary>
    public IReadOnlyList<string> TryGetSteamGridDirectories(UwpGameEntry game)
    {
        var steamFolder = UwpHookSteamManager.GetSteamFolder();
        if (steamFolder is null) return Array.Empty<string>();
        try
        {
            var profiles = UwpHookSteamManager.GetUsers(steamFolder).Select(user => (User:user,Entries:UwpHookSteamManager.ReadShortcuts(user))).ToArray();
            var id = global::Playhub.Importing.ImportedShortcutIdentity.Resolve(profiles.Select(profile=>profile.Entries),entry=>MatchesGame(entry,game));
            if (id is not > 0) return Array.Empty<string>();
            var paths = new List<string>();
            foreach(var profile in profiles)
            {
                if (!Path.GetFileName(profile.User).All(char.IsAsciiDigit)) continue;
                var matches = profile.Entries.Where(entry=>MatchesGame(entry,game)).ToArray();
                if(matches.Length != 1 || unchecked((uint)matches[0].appid) != id.Value) continue;
                var grid = Path.Combine(profile.User,"config","grid");
                global::Playhub.Integrations.ApplicationIntegrationDataStore.GuardPath(grid);
                paths.Add(Path.GetFullPath(grid));
            }
            return paths;
        }
        catch(IOException) { return Array.Empty<string>(); }
        catch(UnauthorizedAccessException) { return Array.Empty<string>(); }
    }

    public void RefreshLibraryState(IEnumerable<UwpGameEntry> games)
    {
        var gameList = games.ToList();
        foreach (var game in gameList)
        {
            game.InSteamLibrary = false;
        }

        var steamFolder = UwpHookSteamManager.GetSteamFolder();
        if (steamFolder is null)
        {
            return;
        }

        foreach (var user in UwpHookSteamManager.GetUsers(steamFolder))
        {
            VDFEntry[] shortcuts;
            try
            {
                shortcuts = UwpHookSteamManager.ReadShortcuts(user);
            }
            catch
            {
                continue;
            }

            foreach (var game in gameList.Where(game => !game.InSteamLibrary))
            {
                var shortcut = shortcuts.FirstOrDefault(entry => MatchesGame(entry, game));
                if (shortcut is null)
                {
                    continue;
                }

                game.InSteamLibrary = true;
                var gridDirectory = Path.Combine(user, "config", "grid");
                var unsignedAppId = unchecked((uint)shortcut.appid);
                var actual = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
                AddSteamArtwork(actual, "cover", FindExistingImage(gridDirectory, unsignedAppId + "p"));
                AddSteamArtwork(actual, "banner", FindExistingImage(gridDirectory, unsignedAppId.ToString()));
                AddSteamArtwork(actual, "hero", FindExistingImage(gridDirectory, unsignedAppId + "_hero"));
                AddSteamArtwork(actual, "logo", FindExistingImage(gridDirectory, unsignedAppId + "_logo"));
                if (File.Exists(shortcut.Icon)) actual["icon"] = shortcut.Icon;
                ImportedArtworkSelection.RefreshSteam(game, actual);
            }
        }
    }

    /// <summary>
    /// Reads the artwork that Steam is actually using for a shortcut. This is
    /// deliberately sourced from Steam's grid directory rather than from the
    /// Playhub cache, so the artwork summary reflects the files Steam ROM
    /// Manager and Steam itself will render.
    /// </summary>
    public IReadOnlyDictionary<string, string> ReadCurrentSteamArtwork(UwpGameEntry game)
    {
        var result = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        var steamFolder = UwpHookSteamManager.GetSteamFolder();
        if (steamFolder is null)
        {
            return result;
        }

        foreach (var user in UwpHookSteamManager.GetUsers(steamFolder))
        {
            VDFEntry[] shortcuts;
            try
            {
                shortcuts = UwpHookSteamManager.ReadShortcuts(user);
            }
            catch
            {
                continue;
            }

            var shortcut = shortcuts.FirstOrDefault(entry => MatchesGame(entry, game));
            if (shortcut is null)
            {
                continue;
            }

            var grid = Path.Combine(user, "config", "grid");
            var appId = unchecked((uint)shortcut.appid);
            AddSteamArtwork(result, "cover", FindExistingImage(grid, appId + "p"));
            AddSteamArtwork(result, "banner", FindExistingImage(grid, appId.ToString()));
            AddSteamArtwork(result, "hero", FindExistingImage(grid, appId + "_hero"));
            AddSteamArtwork(result, "logo", FindExistingImage(grid, appId + "_logo"));
            if (!string.IsNullOrWhiteSpace(shortcut.Icon) && File.Exists(shortcut.Icon))
            {
                result["icon"] = shortcut.Icon;
            }
            return result;
        }

        return result;
    }

    public IReadOnlyDictionary<string, string> ReadSelectedArtwork(UwpGameEntry game)
        => ImportedArtworkSelection.Current(game, ReadCurrentSteamArtwork(game));

    public async Task RemoveArtworkAsync(UwpGameEntry game, string artworkType, CancellationToken ct = default)
    {
        var type = NormalizeArtworkType(artworkType);
        ct.ThrowIfCancellationRequested();
        var steam = UwpHookSteamManager.GetSteamFolder();
        if (steam is not null)
        {
            var users = UwpHookSteamManager.GetUsers(steam);
            var profiles = users.ToDictionary(user => user, UwpHookSteamManager.ReadShortcuts);
            if (XboxSteamShortcut.HasAmbiguousMatches(profiles.Values, entry => MatchesGame(entry, game)))
                throw new IOException("The game's Steam shortcut identity is ambiguous.");
            if (type == "icon" && profiles.Values.Any(entries => entries.Any(entry => MatchesGame(entry, game))))
            {
                await SteamLibraryEditSession.RunAsync(() =>
                {
                    ct.ThrowIfCancellationRequested();
                    foreach (var user in users)
                    {
                        var entries = UwpHookSteamManager.ReadShortcuts(user);
                        var match = entries.SingleOrDefault(entry => MatchesGame(entry, game));
                        if (match is null) continue;
                        // Clear this shortcut's reference, never delete a shared/local source icon.
                        match.Icon = "";
                        UwpHookSteamManager.WriteShortcuts(entries, Path.Combine(user, "config", "shortcuts.vdf"));
                    }
                    return Task.FromResult(true);
                });
            }
            else if (type != "icon")
            {
                foreach (var profile in profiles)
                {
                    var match = profile.Value.SingleOrDefault(entry => MatchesGame(entry, game));
                    if (match is null) continue;
                    ImportedArtworkSelection.RemoveExactFiles(Path.Combine(profile.Key, "config", "grid"), unchecked((uint)match.appid), type,
                        Path.Combine(AppPaths.LocalDataRoot, "backups", "removed-artwork", Guid.NewGuid().ToString("N")), ct);
                }
            }
        }
        ImportedArtworkSelection.Choose(game, type, null);
    }

    private static void AddSteamArtwork(IDictionary<string, string> result, string type, string? path)
    {
        if (!string.IsNullOrWhiteSpace(path))
        {
            result[type] = path;
        }
    }

    // Formato cover scelto in "Importa Giochi" (CoverFormat.Vertical / .Square).
    // Impostato da MainWindow quando si carica o si cambia l'impostazione.
    public string CoverFormat { get; set; } = global::Playhub.Services.CoverFormat.Vertical;

    public async Task PopulateSteamGridDbCoversAsync(IEnumerable<UwpGameEntry> games, string steamGridDbApiKey)
    {
        if (string.IsNullOrWhiteSpace(steamGridDbApiKey))
        {
            return;
        }

        string expectedFormat = global::Playhub.Services.CoverFormat.Normalize(CoverFormat);
        var cacheDirectory = Path.Combine(AppPaths.LocalDataRoot, "cache", "steamgriddb", global::Playhub.Services.CoverFormat.CoverCacheFolder(expectedFormat));
        Directory.CreateDirectory(cacheDirectory);
        using var gate = new SemaphoreSlim(4);
        using var metadataGate = new SemaphoreSlim(4);
        var tasks = games.Select(async game =>
        {
            if (game.SteamGridDbArtworkDisabled || game.ArtworkChoices.ContainsKey("cover"))
            {
                return;
            }

            // Xbox / Store manifests often expose package or internal names.
            // Normalize them to SteamGridDB's canonical title before rendering.
            // A manual Refetch preference already has an id and always wins.
            if (!game.IsLocalExecutable && game.SteamGridDbGameId <= 0)
            {
                await metadataGate.WaitAsync();
                try
                {
                    var sourceCurrent = ImportArtworkDownload.SourceCurrent(game);
                    var matches = await SearchSteamGridDbGamesAsync(game.Name, steamGridDbApiKey);
                    if (!sourceCurrent() || game.SteamGridDbGameId > 0
                        || expectedFormat != global::Playhub.Services.CoverFormat.Normalize(CoverFormat)) return;
                    var best = matches.FirstOrDefault(item => NormalizeTitle(item.Name) == NormalizeTitle(game.Name));
                    if (best is not null)
                    {
                        game.Name = best.Name;
                        game.SteamGridDbGameId = best.Id;
                    }
                }
                catch
                {
                }
                finally
                {
                    metadataGate.Release();
                }
            }

            if (game.SteamGridDbArtworkDisabled || game.ArtworkChoices.ContainsKey("cover")
                || expectedFormat != global::Playhub.Services.CoverFormat.Normalize(CoverFormat)) return;
            string ownedCache = Path.Combine(AppPaths.LocalDataRoot, "cache", "steamgriddb");
            if (ImportArtworkDownload.CoverMatches(game, expectedFormat, ownedCache)) return;
            ImportedArtworkSelection.ClearAutomatic(game, "cover");

            var cacheKey = ImportArtworkDownload.CacheIdentity(game);
            var lease = ImportArtworkDownload.Lease.Begin(game, "cover");
            var cached = ImportArtworkDownload.Cached(cacheDirectory, cacheKey) ?? FindExistingImage(cacheDirectory, cacheKey);
            if (!string.IsNullOrWhiteSpace(cached))
            {
                lease.Apply(() => { if (expectedFormat == global::Playhub.Services.CoverFormat.Normalize(CoverFormat)) game.SteamGridDbCoverPath = cached; });
                return;
            }

            await gate.WaitAsync();
            try
            {
                var downloaded = await TryDownloadSteamGridDbCoverAsync(game.Name, cacheDirectory, cacheKey, steamGridDbApiKey, game.SteamGridDbGameId, expectedFormat);
                if (!string.IsNullOrWhiteSpace(downloaded) && expectedFormat == global::Playhub.Services.CoverFormat.Normalize(CoverFormat))
                {
                    lease.Apply(() => game.SteamGridDbCoverPath = downloaded);
                }
            }
            catch
            {
            }
            finally
            {
                gate.Release();
            }
        });

        await Task.WhenAll(tasks);
    }

    public async Task PopulateApplicationIconsAsync(IEnumerable<UwpGameEntry> games)
    {
        var cacheDirectory = Path.Combine(AppPaths.LocalDataRoot, "cache", "application-icons");
        Directory.CreateDirectory(cacheDirectory);
        using var gate = new SemaphoreSlim(4);
        var tasks = games.Select(async game =>
        {
            if (File.Exists(game.Logo))
            {
                return;
            }

            var logoVariant = FindLogoVariant(game.Logo);
            if (!string.IsNullOrWhiteSpace(logoVariant))
            {
                game.Logo = logoVariant;
                return;
            }

            if (!game.IsLocalExecutable || !File.Exists(game.LocalExecutablePath))
            {
                return;
            }

            await gate.WaitAsync();
            try
            {
                var cacheKey = Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(
                        Encoding.UTF8.GetBytes(game.LocalExecutablePath)))
                    .Substring(0, 24)
                    .ToLowerInvariant();
                var destination = Path.Combine(cacheDirectory, cacheKey + ".png");
                if (!File.Exists(destination))
                {
                    var source = await Windows.Storage.StorageFile.GetFileFromPathAsync(game.LocalExecutablePath);
                    using var thumbnail = await source.GetThumbnailAsync(
                        Windows.Storage.FileProperties.ThumbnailMode.SingleItem,
                        256,
                        Windows.Storage.FileProperties.ThumbnailOptions.UseCurrentScale);
                    if (thumbnail is null || thumbnail.Size == 0)
                    {
                        return;
                    }

                    var folder = await Windows.Storage.StorageFolder.GetFolderFromPathAsync(cacheDirectory);
                    var target = await folder.CreateFileAsync(
                        Path.GetFileName(destination),
                        Windows.Storage.CreationCollisionOption.ReplaceExisting);
                    using var output = await target.OpenAsync(Windows.Storage.FileAccessMode.ReadWrite);
                    output.Size = 0;
                    await Windows.Storage.Streams.RandomAccessStream.CopyAsync(thumbnail, output);
                    await output.FlushAsync();
                }

                game.Logo = destination;
            }
            catch
            {
            }
            finally
            {
                gate.Release();
            }
        });

        await Task.WhenAll(tasks);
    }

    private static string? FindLogoVariant(string? logoPath)
    {
        if (string.IsNullOrWhiteSpace(logoPath))
        {
            return null;
        }

        try
        {
            var directory = Path.GetDirectoryName(logoPath);
            if (string.IsNullOrWhiteSpace(directory) || !Directory.Exists(directory))
            {
                return null;
            }

            var stem = Path.GetFileNameWithoutExtension(logoPath);
            var extension = Path.GetExtension(logoPath);
            return Directory.EnumerateFiles(directory, stem + "*" + extension)
                .Where(path => !Path.GetFileName(path).Contains("contrast-", StringComparison.OrdinalIgnoreCase))
                .OrderByDescending(path => Path.GetFileName(path).Contains("targetsize-256", StringComparison.OrdinalIgnoreCase))
                .ThenByDescending(path => Path.GetFileName(path).Contains("scale-200", StringComparison.OrdinalIgnoreCase))
                .ThenByDescending(path => new FileInfo(path).Length)
                .FirstOrDefault();
        }
        catch
        {
            return null;
        }
    }

    public async Task<IReadOnlyList<SteamGridGameOption>> SearchSteamGridDbGamesAsync(string query, string steamGridDbApiKey)
    {
        if (string.IsNullOrWhiteSpace(query) || string.IsNullOrWhiteSpace(steamGridDbApiKey))
        {
            return Array.Empty<SteamGridGameOption>();
        }

        var searchUrl = $"https://www.steamgriddb.com/api/v2/search/autocomplete/{Uri.EscapeDataString(query.Trim())}";
        using var request = new HttpRequestMessage(HttpMethod.Get, searchUrl);
        request.Headers.Add("Authorization", $"Bearer {steamGridDbApiKey}");
        using var response = await _http.SendAsync(request);
        if (!response.IsSuccessStatusCode)
        {
            return Array.Empty<SteamGridGameOption>();
        }

        using var document = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        if (!document.RootElement.TryGetProperty("data", out var data))
        {
            return Array.Empty<SteamGridGameOption>();
        }

        return data.EnumerateArray()
            .Select(item =>
            {
                if (!item.TryGetProperty("id", out var idProperty) ||
                    !idProperty.TryGetInt32(out var id) ||
                    !item.TryGetProperty("name", out var nameProperty))
                {
                    return null;
                }

                var name = nameProperty.GetString();
                if (string.IsNullOrWhiteSpace(name))
                {
                    return null;
                }

                var verified = item.TryGetProperty("verified", out var verifiedProperty) &&
                    verifiedProperty.ValueKind is JsonValueKind.True;
                return new SteamGridGameOption(id, name, ReadReleaseYear(item), verified);
            })
            .Where(option => option is not null)
            .Cast<SteamGridGameOption>()
            .DistinctBy(option => option.Id)
            .Take(40)
            .ToList();
    }

    public async Task<bool> RefreshSteamGridDbCoverAsync(UwpGameEntry game, string steamGridDbApiKey)
    {
        if (game.SteamGridDbArtworkDisabled || string.IsNullOrWhiteSpace(steamGridDbApiKey)) return false;
        string directory = Path.Combine(AppPaths.LocalDataRoot, "cache", "steamgriddb", global::Playhub.Services.CoverFormat.CoverCacheFolder(CoverFormat));
        Directory.CreateDirectory(directory);
        string key = ImportArtworkDownload.CacheIdentity(game);
        string expectedFormat = global::Playhub.Services.CoverFormat.Normalize(CoverFormat);
        var lease = ImportArtworkDownload.Lease.Begin(game, "cover");
        string? downloaded;
        try { downloaded = await TryDownloadSteamGridDbCoverAsync(game.Name, directory, key, steamGridDbApiKey, game.SteamGridDbGameId, expectedFormat); }
        catch (Exception e) when (e is HttpRequestException or IOException or InvalidDataException or InvalidOperationException or OperationCanceledException or JsonException) { return false; }
        if (string.IsNullOrWhiteSpace(downloaded) || expectedFormat != global::Playhub.Services.CoverFormat.Normalize(CoverFormat)) return false;
        bool applied = false;
        return lease.Apply(() => { ImportedArtworkSelection.Choose(game, "cover", downloaded); applied = ApplyArtworkToExistingSteamShortcuts(game, "cover", downloaded); }) && applied;
    }

    public async Task<IReadOnlyList<SteamGridArtworkOption>> GetSteamGridDbArtworkAsync(
        UwpGameEntry game,
        string artworkType,
        string steamGridDbApiKey, CancellationToken ct = default)
    {
        if (game.SteamGridDbArtworkDisabled || string.IsNullOrWhiteSpace(steamGridDbApiKey))
        {
            return Array.Empty<SteamGridArtworkOption>();
        }

        var sourceCurrent = ImportArtworkDownload.SourceCurrent(game);
        string expectedFormat = global::Playhub.Services.CoverFormat.Normalize(CoverFormat);
        int previousId = game.SteamGridDbGameId;
        var gameId = game.SteamGridDbGameId > 0
            ? game.SteamGridDbGameId
            : await FindSteamGridDbGameIdAsync(game.Name, steamGridDbApiKey, ct);
        if (gameId is null)
        {
            return Array.Empty<SteamGridArtworkOption>();
        }

        if (!sourceCurrent() || game.SteamGridDbGameId != previousId) throw new OperationCanceledException("Artwork source changed.");
        game.SteamGridDbGameId = gameId.Value;
        var coverDimensions = global::Playhub.Services.CoverFormat.GridDimensions(CoverFormat);
        var endpoint = NormalizeArtworkType(artworkType) switch
        {
            "cover" => $"grids/game/{gameId}?dimensions={coverDimensions}",
            "banner" => $"grids/game/{gameId}?dimensions=460x215,920x430",
            "hero" => $"heroes/game/{gameId}",
            "logo" => $"logos/game/{gameId}",
            "icon" => $"icons/game/{gameId}",
            _ => $"grids/game/{gameId}?dimensions={coverDimensions}"
        };

        var raw = await ImportArtworkDownload.ReadAsync(_http, new Uri("https://www.steamgriddb.com/api/v2/" + endpoint), steamGridDbApiKey, ct);
        if (!sourceCurrent() || game.SteamGridDbGameId != gameId.Value
            || NormalizeArtworkType(artworkType) == "cover" && expectedFormat != global::Playhub.Services.CoverFormat.Normalize(CoverFormat)) throw new OperationCanceledException("Artwork source changed.");
        using var document = JsonDocument.Parse(raw);
        if (!document.RootElement.TryGetProperty("data", out var data))
        {
            return Array.Empty<SteamGridArtworkOption>();
        }

        return data.EnumerateArray()
            .Select(item =>
            {
                var url = item.TryGetProperty("url", out var urlProperty) ? urlProperty.GetString() : null;
                var preview = item.TryGetProperty("thumb", out var thumbProperty) ? thumbProperty.GetString() : null;
                var width = item.TryGetProperty("width", out var widthProperty) && widthProperty.TryGetInt32(out var parsedWidth)
                    ? parsedWidth
                    : 0;
                var height = item.TryGetProperty("height", out var heightProperty) && heightProperty.TryGetInt32(out var parsedHeight)
                    ? parsedHeight
                    : 0;
                return string.IsNullOrWhiteSpace(url)
                    ? null
                    : new SteamGridArtworkOption(url, string.IsNullOrWhiteSpace(preview) ? url : preview!, width, height,"steamgriddb",
                        item.TryGetProperty("author",out var author)&&author.ValueKind==JsonValueKind.Object&&author.TryGetProperty("name",out var authorName)&&authorName.ValueKind==JsonValueKind.String?authorName.GetString():null,
                        item.TryGetProperty("author",out var authorId)&&authorId.ValueKind==JsonValueKind.Object&&authorId.TryGetProperty("steam64",out var authorSteamId)?authorSteamId.ToString():null);
            })
            .Where(option => option is not null)
            .Cast<SteamGridArtworkOption>()
            .Where(option => NormalizeArtworkType(artworkType) != "cover" || option.Width > 0 && option.Height > 0
                && (global::Playhub.Services.CoverFormat.IsSquare(CoverFormat) ? option.Width == option.Height : option.Height > option.Width))
            .DistinctBy(option => option.Url, StringComparer.OrdinalIgnoreCase)
            .Take(30)
            .ToList();
    }

    public async Task<IReadOnlyList<SteamGridArtworkOption>> GetOfficialSteamArtworkAsync(
        UwpGameEntry game,
        string artworkType, CancellationToken ct = default)
    {
        var appId = await ResolveSteamAppIdAsync(game, ct);
        if (appId <= 0)
        {
            return Array.Empty<SteamGridArtworkOption>();
        }

        var candidates = NormalizeArtworkType(artworkType) switch
        {
            "cover" => new[]
            {
                ("library_600x900_2x.jpg", 1200, 1800),
                ("library_600x900.jpg", 600, 900)
            },
            "banner" => new[]
            {
                ("header.jpg", 460, 215),
                ("capsule_616x353.jpg", 616, 353)
            },
            "hero" => new[]
            {
                ("library_hero.jpg", 3840, 1240)
            },
            "logo" => new[]
            {
                ("logo.png", 0, 0),
                ("library_logo.png", 0, 0)
            },
            // L'icona di Steam vive nell'appinfo del client, non sul CDN pubblico.
            _ => Array.Empty<(string, int, int)>()
        };

        var options = new List<SteamGridArtworkOption>();
        foreach (var (fileName, width, height) in candidates)
        {
            var url = $"https://cdn.cloudflare.steamstatic.com/steam/apps/{appId}/{fileName}";
            if (await RemoteFileExistsAsync(url, ct))
            {
                options.Add(new SteamGridArtworkOption(url, url, width, height));
            }
        }

        return options;
    }

    private async Task<int> ResolveSteamAppIdAsync(UwpGameEntry game, CancellationToken ct = default)
    {
        if (game.SteamAppId != 0)
        {
            return game.SteamAppId;
        }

        var name = (game.Name ?? "").Trim();
        if (name.Length == 0)
        {
            game.SteamAppId = -1;
            return -1;
        }

        try
        {
            var url = "https://store.steampowered.com/api/storesearch/?l=english&cc=us&term="
                + Uri.EscapeDataString(name);
            using var document = JsonDocument.Parse(await ImportArtworkDownload.ReadAsync(_http, new Uri(url), ct: ct));
            if (!document.RootElement.TryGetProperty("items", out var items) ||
                items.ValueKind != JsonValueKind.Array)
            {
                game.SteamAppId = -1;
                return -1;
            }

            var wanted = NormalizeTitle(name);
            foreach (var item in items.EnumerateArray())
            {
                if (!item.TryGetProperty("id", out var idProperty) || !idProperty.TryGetInt32(out var id))
                {
                    continue;
                }

                var itemName = item.TryGetProperty("name", out var nameProperty) ? nameProperty.GetString() ?? "" : "";
                if (NormalizeTitle(itemName) == wanted)
                {
                    game.SteamAppId = id;
                    return id;
                }
            }

            game.SteamAppId = -1;
            return -1;
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested) { throw; }
        catch { return -1; }
    }

    private static string NormalizeTitle(string value)
    {
        var builder = new StringBuilder(value.Length);
        foreach (var character in value.ToLowerInvariant())
        {
            if (char.IsLetterOrDigit(character))
            {
                builder.Append(character);
            }
        }

        return builder.ToString();
    }

    private async Task<bool> RemoteFileExistsAsync(string url, CancellationToken ct = default)
    {
        try
        {
            using var request = new HttpRequestMessage(HttpMethod.Head, url);
            using var response = await _http.SendAsync(request, ct);
            if (response.IsSuccessStatusCode)
            {
                return true;
            }

            if (response.StatusCode != HttpStatusCode.MethodNotAllowed &&
                response.StatusCode != HttpStatusCode.Forbidden)
            {
                return false;
            }

            using var ranged = new HttpRequestMessage(HttpMethod.Get, url);
            ranged.Headers.Range = new System.Net.Http.Headers.RangeHeaderValue(0, 0);
            using var rangedResponse = await _http.SendAsync(ranged, HttpCompletionOption.ResponseHeadersRead, ct);
            return rangedResponse.IsSuccessStatusCode;
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested) { throw; }
        catch { return false; }
    }

    public async Task<bool> DownloadAndApplySteamGridDbArtworkAsync(
        UwpGameEntry game, string artworkType, SteamGridArtworkOption artwork, CancellationToken ct = default)
    {
        string type = NormalizeArtworkType(artworkType), identity = ImportArtworkDownload.Identity(game);
        string directory = Path.Combine(AppPaths.LocalDataRoot, "cache", "steamgriddb", "selected", identity);
        Directory.CreateDirectory(directory);
        var lease = ImportArtworkDownload.Lease.Begin(game, type);
        string destination;
        if (File.Exists(artwork.Url))
        {
            // Explicit local files retain the existing supported formats, including ICO.
            if (new FileInfo(artwork.Url).Length is < 16 or > 25 * 1024 * 1024) throw new InvalidDataException("Unsupported local artwork size.");
            var bytes = await File.ReadAllBytesAsync(artwork.Url, ct);
            string extension = NormalizeImageExtension(Path.GetExtension(artwork.Url));
            destination = Path.Combine(directory, type + "-" + Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(bytes)).ToLowerInvariant() + extension);
            string temporary = destination + "." + Guid.NewGuid().ToString("N") + ".tmp";
            try { await File.WriteAllBytesAsync(temporary, bytes, ct); ct.ThrowIfCancellationRequested(); File.Move(temporary, destination, true); }
            finally { if (File.Exists(temporary)) File.Delete(temporary); }
        }
        else
        {
            var bytes = await ImportArtworkDownload.ReadAsync(_http, new Uri(artwork.Url), ct: ct);
            destination = await ImportArtworkDownload.SaveAsync(directory, identity, type, bytes, ct);
        }
        ct.ThrowIfCancellationRequested();
        bool applied = false;
        return lease.Apply(() => { ImportedArtworkSelection.Choose(game, type, destination); applied = ApplyArtworkToExistingSteamShortcuts(game, type, destination); }) && applied;
    }

    public async Task<string> ExportSelectedToSteamAsync(IEnumerable<UwpGameEntry> games, string steamGridDbApiKey = "")
    {
        var selected = games.Where(game => game.Selected).ToList();
        if (selected.Count == 0) return "Seleziona almeno un gioco da importare.";
        if (selected.Any(game => game.ArtworkChoices.Values.Any(path => path is not null && !File.Exists(path))))
            return "L'artwork scelto non è più disponibile. Scegli un altro file prima di importare.";
        foreach (var game in selected)
        {
            foreach (var artwork in ReadCurrentSteamArtwork(game))
            {
                if (game.ArtworkChoices.ContainsKey(artwork.Key)) continue;
                var chosen = GetSelectedArtworkPath(game, artwork.Key);
                if (string.IsNullOrWhiteSpace(chosen) || !File.Exists(chosen))
                    SetSelectedArtworkPath(game, artwork.Key, artwork.Value);
            }
        }
        // Network work precedes the short exclusive write phase.
        if (!string.IsNullOrWhiteSpace(steamGridDbApiKey))
        {
            await PopulateSteamGridDbCoversAsync(selected, steamGridDbApiKey);
            await PopulateMissingSteamGridDbArtworkAsync(selected, steamGridDbApiKey);
        }
        return await SteamLibraryEditSession.RunAsync(() => ExportWhileSteamClosedAsync(selected));
    }

    private async Task<string> ExportWhileSteamClosedAsync(IEnumerable<UwpGameEntry> games, string steamGridDbApiKey = "")
    {
        var selected = games.Where(g => g.Selected).ToList();
        if (selected.Count == 0)
        {
            return "Seleziona almeno un gioco da importare.";
        }

        if (selected.Any(game => string.IsNullOrWhiteSpace(game.Name)))
        {
            return "Ogni gioco selezionato deve avere un nome.";
        }

        var steamFolder = UwpHookSteamManager.GetSteamFolder();
        if (steamFolder is null)
        {
            return "Non trovo la cartella di Steam.";
        }

        var users = UwpHookSteamManager.GetUsers(steamFolder);
        if (users.Length == 0)
        {
            return "Non trovo alcun profilo Steam su questo PC.";
        }

        var profiles = new Dictionary<string, VDFEntry[]>();
        try
        {
            foreach (var user in users) profiles[user] = UwpHookSteamManager.ReadShortcuts(user);
        }
        catch (UnauthorizedAccessException)
        {
            return "Sicurezza di Windows impedisce a Core di leggere la libreria Steam.";
        }
        foreach (var game in selected)
        {
            if (XboxSteamShortcut.HasAmbiguousMatches(profiles.Values, entry => MatchesGame(entry, game)))
                return $"Il gioco {game.Name} ha collegamenti Steam duplicati o identità diverse tra i profili. Risolvi il conflitto prima di importarlo.";
        }

        // Mark IV: only games and apps from this PC; nothing else can be launched any more.
        if (selected.Any(game => !game.IsLocalExecutable))
            return "Core aggiunge a Steam solo giochi e app di questo PC.";

        var sessionExe = Path.Combine(AppContext.BaseDirectory, "Playhub.GameSession.exe");
        if (!File.Exists(sessionExe))
            return "Non trovo il componente di avvio Playhub.GameSession. Ripristina l'installazione di Core e riprova.";
        var backupRoot = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "Briano", "UWPHook", "backups");
        Directory.CreateDirectory(backupRoot);

        // A cover is normally fetched while rendering the cards. Fetch every
        // other missing category as well before creating the Steam shortcuts,
        // while preserving anything the user selected manually.
        if (!string.IsNullOrWhiteSpace(steamGridDbApiKey))
        {
            // The import can run before the asynchronous card-cover loader has
            // resolved the canonical SteamGridDB title. Resolve that title and id
            // here so every missing artwork category can be found reliably.
            await PopulateSteamGridDbCoversAsync(selected, steamGridDbApiKey);
            await PopulateMissingSteamGridDbArtworkAsync(selected, steamGridDbApiKey);
        }

        var blockedPaths = new List<string>();
        foreach (var user in users)
        {
            var configDir = Path.Combine(user, "config");
            Directory.CreateDirectory(configDir);
            var shortcutsPath = Path.Combine(configDir, "shortcuts.vdf");

            // Back up the existing file before touching it (same as UWPHook).
            if (File.Exists(shortcutsPath))
            {
                TryBackupShortcuts(shortcutsPath, Path.Combine(backupRoot, $"{Path.GetFileName(user)}_{DateTime.Now:yyyyMMddHHmmss}_shortcuts.vdf"));
            }

            VDFEntry[] shortcuts;
            try
            {
                shortcuts = profiles[user];
            }
            catch (UnauthorizedAccessException)
            {
                blockedPaths.Add(shortcutsPath);
                continue;
            }

            foreach (var game in selected)
            {
                var targetExe = $"\"{Path.GetFullPath(game.LocalExecutablePath)}\"";
                var targetDirectory = LocalStartDirectory(game);
                var appId = XboxSteamShortcut.ResolveAppId(profiles.Values, entry => MatchesGame(entry, game),
                    unchecked((int)Crc32.SteamGridAppId(game.Name, targetExe)));
                var icon = !string.IsNullOrWhiteSpace(game.SteamGridDbIconPath) && File.Exists(game.SteamGridDbIconPath)
                    ? game.SteamGridDbIconPath
                    : game.LocalExecutablePath;

                var existingIndex = Array.FindIndex(shortcuts, s => MatchesGame(s, game));
                var existing = existingIndex >= 0 ? shortcuts[existingIndex] : null;
                // Keep the shortcut identity (and its artwork/collections) when
                // changing the launcher. Steam must keep tracking our session
                // even if a game's bootstrapper exits or registers another AppID.
                var launchOptions = BuildLaunchOptions(game, existing, targetExe);
                var entry = XboxSteamShortcut.Create(existing, appId, game.Name, sessionExe,
                    targetDirectory, icon, launchOptions, (int)DateTimeOffset.UtcNow.ToUnixTimeSeconds());
                if (!string.IsNullOrEmpty(game.SteamIdentity))
                {
                    entry.Tags = (entry.Tags ?? []).Append(game.SteamIdentity).Distinct(StringComparer.Ordinal).ToArray();
                    entry.StartDir = targetDirectory;
                }

                if (existingIndex >= 0)
                {
                    entry.Index = shortcuts[existingIndex].Index;
                    shortcuts[existingIndex] = entry;
                }
                else
                {
                    entry.Index = shortcuts.Length;
                    Array.Resize(ref shortcuts, shortcuts.Length + 1);
                    shortcuts[^1] = entry;
                }
            }

            try
            {
                UwpHookSteamManager.WriteShortcuts(shortcuts, shortcutsPath);
            }
            catch (UnauthorizedAccessException)
            {
                blockedPaths.Add(shortcutsPath);
                continue;
            }

            foreach (var game in selected)
            {
                var imported = shortcuts.First(s => MatchesGame(s, game));
                ApplySelectedArtworkForUser(game, user, unchecked((uint)imported.appid));
            }
        }

        if (blockedPaths.Count > 0)
        {
            Diag.Crash("UwpXboxService.ExportSelectedToSteamAsync", $"Accesso negato: {blockedPaths[0]}");
            return "Sicurezza di Windows impedisce a Core di aggiornare la libreria. Consenti Core in “Accesso alle cartelle controllato”, poi riprova.";
        }

        return $"Ho aggiunto {selected.Count} giochi alla libreria Steam.";
    }

    private static bool MatchesGame(VDFEntry entry, UwpGameEntry game)
    {
        if (!string.IsNullOrEmpty(game.SteamIdentity) && (entry.Tags ?? []).Contains(game.SteamIdentity, StringComparer.Ordinal)) return true;
        if (!game.IsLocalExecutable) return false;
        if (PathsEqual(entry.Exe, game.LocalExecutablePath)) return true;
        if (!IsSessionShortcut(entry)) return false;
        var arguments = CommandLine.Parse(entry.LaunchOptions ?? "");
        return arguments.Count >= 2 && arguments[0] == "--game" &&
               PathsEqual(arguments[1], game.LocalExecutablePath);
    }

    private static bool IsSessionShortcut(VDFEntry entry) =>
        string.Equals(Path.GetFileName((entry.Exe ?? "").Trim().Trim('"')),
            "Playhub.GameSession.exe", StringComparison.OrdinalIgnoreCase);

    internal static string LocalStartDirectory(UwpGameEntry game) =>
        QuotePath(game.SourceWorkingDirectory ?? Path.GetDirectoryName(game.LocalExecutablePath) ?? "");

    internal static string BuildLaunchOptions(UwpGameEntry game, VDFEntry? existing, string targetExe)
    {
        bool preserveExisting = string.IsNullOrEmpty(game.SteamIdentity);
        string arguments = preserveExisting ? existing?.LaunchOptions ?? game.SourceLaunchArguments : game.SourceLaunchArguments;
        if (preserveExisting && existing is not null && IsSessionShortcut(existing)) return arguments;
        return "--game " + targetExe + (arguments.Length > 0 ? " " + arguments : "");
    }

    private static string QuotePath(string path) =>
        string.IsNullOrWhiteSpace(path) ? "" : $"\"{Path.GetFullPath(path)}\"";

    private static bool PathsEqual(string? first, string? second)
    {
        if (string.IsNullOrWhiteSpace(first) || string.IsNullOrWhiteSpace(second))
        {
            return false;
        }

        try
        {
            return string.Equals(
                Path.GetFullPath(first.Trim().Trim('"')),
                Path.GetFullPath(second.Trim().Trim('"')),
                StringComparison.OrdinalIgnoreCase);
        }
        catch
        {
            return string.Equals(first.Trim().Trim('"'), second.Trim().Trim('"'), StringComparison.OrdinalIgnoreCase);
        }
    }

    private async Task<int?> FindSteamGridDbGameIdAsync(string gameName, string apiKey, CancellationToken ct = default)
    {
        var searchUrl = new Uri($"https://www.steamgriddb.com/api/v2/search/autocomplete/{Uri.EscapeDataString(gameName)}");
        using var document = JsonDocument.Parse(await ImportArtworkDownload.ReadAsync(_http, searchUrl, apiKey, ct));
        if (!document.RootElement.TryGetProperty("data", out var data))
        {
            return null;
        }

        foreach (var item in data.EnumerateArray())
            if (item.TryGetProperty("id", out var id) && id.TryGetInt32(out int value) && value > 0
                && item.TryGetProperty("name", out var name) && NormalizeTitle(name.GetString() ?? "") == NormalizeTitle(gameName)) return value;
        return null;
    }

    private static int? ReadReleaseYear(JsonElement item)
    {
        if (!item.TryGetProperty("release_date", out var releaseProperty) ||
            releaseProperty.ValueKind is JsonValueKind.Null or JsonValueKind.Undefined)
        {
            return null;
        }

        long unixTime;
        if (releaseProperty.ValueKind == JsonValueKind.Number && releaseProperty.TryGetInt64(out unixTime))
        {
            try { return DateTimeOffset.FromUnixTimeSeconds(unixTime).Year; } catch { return null; }
        }

        if (releaseProperty.ValueKind == JsonValueKind.String &&
            DateTimeOffset.TryParse(releaseProperty.GetString(), out var parsed))
        {
            return parsed.Year;
        }

        return null;
    }

    private static string NormalizeArtworkType(string? artworkType)
    {
        return artworkType?.Trim().ToLowerInvariant() switch
        {
            "banner" => "banner",
            "hero" => "hero",
            "logo" => "logo",
            "icon" => "icon",
            _ => "cover"
        };
    }

    private static string NormalizeImageExtension(string? extension)
    {
        var normalized = extension?.ToLowerInvariant();
        return normalized is ".png" or ".jpg" or ".jpeg" or ".webp" or ".ico" ? normalized : ".png";
    }

    private static void SetSelectedArtworkPath(UwpGameEntry game, string artworkType, string path)
    {
        switch (NormalizeArtworkType(artworkType))
        {
            case "banner": game.SteamGridDbBannerPath = path; break;
            case "hero": game.SteamGridDbHeroPath = path; break;
            case "logo": game.SteamGridDbLogoPath = path; break;
            case "icon": game.SteamGridDbIconPath = path; break;
            default: game.SteamGridDbCoverPath = path; break;
        }
    }

    private static bool ApplyArtworkToExistingSteamShortcuts(UwpGameEntry game, string artworkType, string sourcePath)
    {
        var steamFolder = UwpHookSteamManager.GetSteamFolder();
        if (steamFolder is null)
        {
            return false;
        }

        var applied = false;
        foreach (var user in UwpHookSteamManager.GetUsers(steamFolder))
        {
            VDFEntry[] shortcuts;
            try
            {
                shortcuts = UwpHookSteamManager.ReadShortcuts(user);
            }
            catch
            {
                continue;
            }

            var index = Array.FindIndex(shortcuts, shortcut => MatchesGame(shortcut, game));
            if (index < 0)
            {
                continue;
            }

            try
            {
                if (NormalizeArtworkType(artworkType) == "icon")
                {
                    shortcuts[index].Icon = sourcePath;
                    UwpHookSteamManager.WriteShortcuts(shortcuts, Path.Combine(user, "config", "shortcuts.vdf"));
                }
                else
                {
                    CopyArtworkToGrid(user, unchecked((uint)shortcuts[index].appid), artworkType, sourcePath);
                }

                applied = true;
            }
            catch
            {
            }
        }

        return applied;
    }

    private static void ApplySelectedArtworkForUser(UwpGameEntry game, string userPath, uint appId)
    {
        if (game.SteamGridDbArtworkDisabled && game.ArtworkChoices.Count == 0) return;
        foreach (var selection in new[]
        {
            (Type: "cover", Path: game.SteamGridDbCoverPath),
            (Type: "banner", Path: game.SteamGridDbBannerPath),
            (Type: "hero", Path: game.SteamGridDbHeroPath),
            (Type: "logo", Path: game.SteamGridDbLogoPath)
        })
        {
            if (game.SteamGridDbArtworkDisabled && !game.ArtworkChoices.ContainsKey(selection.Type)) continue;
            if (game.ArtworkChoices.TryGetValue(selection.Type, out var explicitPath))
            {
                if (explicitPath is null)
                    ImportedArtworkSelection.RemoveExactFiles(Path.Combine(userPath, "config", "grid"), appId, selection.Type,
                        Path.Combine(userPath, "config", "playhub-artwork-backups", Guid.NewGuid().ToString("N")), default);
                else if (File.Exists(explicitPath)) CopyArtworkToGrid(userPath, appId, selection.Type, explicitPath);
                else throw new FileNotFoundException("The selected artwork is no longer available.", explicitPath);
                continue;
            }
            if (!string.IsNullOrWhiteSpace(selection.Path) && File.Exists(selection.Path))
            {
                XboxSteamShortcut.ApplyArtworkIfMissing(userPath, appId, selection.Type, selection.Path, CopyArtworkToGrid);
            }
        }
    }

    private static void CopyArtworkToGrid(string userPath, uint appId, string artworkType, string sourcePath)
    {
        var gridDirectory = Path.Combine(userPath, "config", "grid");
        ImportedArtworkSelection.ReplaceExactFile(gridDirectory, appId, NormalizeArtworkType(artworkType), sourcePath,
            Path.Combine(userPath, "config", "playhub-artwork-backups", Guid.NewGuid().ToString("N")), default);
    }

    private static string? FindExistingImage(string directory, string fileNameWithoutExtension)
    {
        if (!Directory.Exists(directory))
        {
            return null;
        }

        foreach (var extension in new[] { ".png", ".jpg", ".jpeg", ".webp" })
        {
            var candidate = Path.Combine(directory, fileNameWithoutExtension + extension);
            if (File.Exists(candidate))
            {
                return candidate;
            }
        }

        return null;
    }

    private async Task<string?> TryDownloadSteamGridDbCoverAsync(string gameName, string cacheDirectory, string cacheKey, string apiKey, int preferredGameId = 0, string? expectedFormat = null)
    {
        expectedFormat ??= global::Playhub.Services.CoverFormat.Normalize(CoverFormat);
        if (expectedFormat != global::Playhub.Services.CoverFormat.Normalize(CoverFormat)) return null;
        int id = preferredGameId > 0 ? preferredGameId : await FindSteamGridDbGameIdAsync(gameName, apiKey) ?? 0;
        if (id <= 0) return null;
        var source = new UwpGameEntry { Name = gameName, SteamGridDbGameId = id };
        var options = await GetSteamGridDbArtworkAsync(source, "cover", apiKey);
        foreach (var option in options.Take(3))
        {
            try
            {
                var bytes = await ImportArtworkDownload.ReadAsync(_http, new Uri(option.Url));
                string path = await ImportArtworkDownload.SaveAsync(cacheDirectory, cacheKey, "cover", bytes, default);
                await ImportArtworkDownload.RequireCoverShapeAsync(path, expectedFormat, default);
                if (expectedFormat != global::Playhub.Services.CoverFormat.Normalize(CoverFormat)) return null;
                await ImportArtworkDownload.IndexAsync(cacheDirectory, cacheKey, path, default);
                return path;
            }
            catch (Exception e) when (e is HttpRequestException or IOException or InvalidDataException or InvalidOperationException or OperationCanceledException or ArgumentException or System.Runtime.InteropServices.COMException) { }
        }
        return null;
    }

    private static void TryBackupShortcuts(string source, string destination)
    {
        try
        {
            File.Copy(source, destination, overwrite: true);
        }
        catch (UnauthorizedAccessException)
        {
        }
        catch (IOException)
        {
        }
    }

    private async Task PopulateMissingSteamGridDbArtworkAsync(List<UwpGameEntry> games, string steamGridDbApiKey)
    {
        using var gate = new SemaphoreSlim(3);
        await Task.WhenAll(games.Select(async game =>
        {
            await gate.WaitAsync();
            try
            {
                if (game.SteamGridDbArtworkDisabled) return;
                string identity = ImportArtworkDownload.Identity(game);
                string directory = Path.Combine(AppPaths.LocalDataRoot, "cache", "steamgriddb", "auto", identity);
                Directory.CreateDirectory(directory);
                string expectedFormat = global::Playhub.Services.CoverFormat.Normalize(CoverFormat);
                foreach (string type in ImportedArtworkSelection.Types)
                {
                    try
                    {
                        if (type == "cover" && !ImportArtworkDownload.CoverMatches(game, CoverFormat, Path.Combine(AppPaths.LocalDataRoot, "cache", "steamgriddb")))
                            ImportedArtworkSelection.ClearAutomatic(game, "cover");
                        if (game.ArtworkChoices.ContainsKey(type) || File.Exists(GetSelectedArtworkPath(game, type))) continue;
                        string assetDirectory = type == "cover" ? Path.Combine(directory, global::Playhub.Services.CoverFormat.CoverCacheFolder(CoverFormat)) : directory;
                        Directory.CreateDirectory(assetDirectory);
                        var cacheLease = ImportArtworkDownload.Lease.Begin(game, type);
                        string cacheKey = type + "-" + ImportArtworkDownload.CacheIdentity(game);
                        string? cached = ImportArtworkDownload.Cached(assetDirectory, cacheKey);
                        if (cached is not null) { cacheLease.Apply(() => SetSelectedArtworkPath(game, type, cached)); continue; }
                        var options = await GetSteamGridDbArtworkAsync(game, type, steamGridDbApiKey);
                        if (game.SteamGridDbArtworkDisabled || game.ArtworkChoices.ContainsKey(type) || File.Exists(GetSelectedArtworkPath(game, type))) continue;
                        var lease = ImportArtworkDownload.Lease.Begin(game, type);
                        cacheKey = type + "-" + ImportArtworkDownload.CacheIdentity(game);
                        cached = ImportArtworkDownload.Cached(assetDirectory, cacheKey);
                        if (cached is not null) { lease.Apply(() => SetSelectedArtworkPath(game, type, cached)); continue; }
                        foreach (var option in options.Take(3))
                        {
                            try
                            {
                                var bytes = await ImportArtworkDownload.ReadAsync(_http, new Uri(option.Url));
                                string path = await ImportArtworkDownload.SaveAsync(assetDirectory, identity, type, bytes, default);
                                if (type == "cover") await ImportArtworkDownload.RequireCoverShapeAsync(path, expectedFormat, default);
                                if ((type != "cover" || expectedFormat == global::Playhub.Services.CoverFormat.Normalize(CoverFormat))
                                    && lease.Apply(() => SetSelectedArtworkPath(game, type, path)))
                                    await ImportArtworkDownload.IndexAsync(assetDirectory, cacheKey, path, default);
                                break;
                            }
                            catch (Exception e) when (e is HttpRequestException or IOException or InvalidDataException or InvalidOperationException or OperationCanceledException or ArgumentException or System.Runtime.InteropServices.COMException) { }
                        }
                    }
                    catch (Exception e) when (e is HttpRequestException or IOException or InvalidDataException or InvalidOperationException or OperationCanceledException or ArgumentException or JsonException or System.Runtime.InteropServices.COMException) { }
                }
            }
            finally { gate.Release(); }
        }));
    }

    private static string GetSelectedArtworkPath(UwpGameEntry game, string artworkType)
    {
        return NormalizeArtworkType(artworkType) switch
        {
            "banner" => game.SteamGridDbBannerPath,
            "hero" => game.SteamGridDbHeroPath,
            "logo" => game.SteamGridDbLogoPath,
            "icon" => game.SteamGridDbIconPath,
            _ => game.SteamGridDbCoverPath
        };
    }

}

public static class Crc32
{
    private static readonly uint[] Table = CreateTable();

    public static uint SteamGridAppId(string appName, string target)
    {
        var bytes = Encoding.UTF8.GetBytes(target + appName);
        return Compute(bytes) | 0x80000000;
    }

    private static uint Compute(byte[] bytes)
    {
        var crc = 0xffffffffu;
        foreach (var b in bytes)
        {
            crc = Table[(crc ^ b) & 0xff] ^ (crc >> 8);
        }
        return ~crc;
    }

    private static uint[] CreateTable()
    {
        var table = new uint[256];
        for (uint i = 0; i < table.Length; i++)
        {
            var c = i;
            for (var j = 0; j < 8; j++)
            {
                c = (c & 1) != 0 ? 0xedb88320u ^ (c >> 1) : c >> 1;
            }
            table[i] = c;
        }
        return table;
    }
}
