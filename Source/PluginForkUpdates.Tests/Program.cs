// Eternal Core 3.4.2 (docs/eternal/PLUGIN-UPDATES.md), Linux-runnable: the forks' release contract, the update check
// against fake GitHub answers (no network), the download checks and the transactional install with real folders.
using System.IO.Compression;
using System.Net;
using System.Security.Cryptography;
using System.Text;
using Playhub.Shared;

int passed = 0;
void Check(bool condition, string name)
{
	if (!condition) throw new Exception("FAIL " + name);
	passed++;
	Console.WriteLine("PASS " + name);
}

var forks = PluginForkProtection.Forks;
ProtectedPluginFork Fork(string id) => forks.Single(fork => fork.Id == id);
string root = Path.Combine(Path.GetTempPath(), "core-fork-updates-" + Guid.NewGuid().ToString("N"));
Directory.CreateDirectory(root);
try
{
	// ---------- the fork list ----------
	var expected = new Dictionary<string, (string Repository, string Folder, string Name, string Asset, string[] Legacy)>
	{
		["eternal-collector"] = ("M2ljay/Eternal-Collector", "eternal-collector", "The Collector", "Eternal-Collector", new[] { "romm-dock" }),
		["eternal-mix"] = ("M2ljay/Eternal-Mix", "eternal-mix", "Awesome Mix", "Eternal-Mix", new[] { "Awesome Mix" }),
		["eternal-forge"] = ("M2ljay/Eternal-Forge", "eternal-forge", "Forge", "Eternal-Forge", new[] { "Nexus Mods" }),
		["eternal-assemble"] = ("M2ljay/Eternal-Assemble", "eternal-assemble", "Assemble", "Eternal-Assemble", new[] { "Discord", "playhub-discord" }),
		["eternal-armory"] = ("M2ljay/Eternal-Armory", "eternal-armory", "Armory", "Eternal-Armory", Array.Empty<string>()),
	};
	foreach (var (id, want) in expected)
	{
		var fork = Fork(id);
		Check(fork.HasReleaseChannel && fork.Repository == want.Repository && fork.Folder == want.Folder && fork.PluginName == want.Name
			&& fork.ReleaseAsset == want.Asset && fork.LegacyFolders.SequenceEqual(want.Legacy)
			&& fork.Folders.Contains(want.Folder) && want.Legacy.All(fork.Folders.Contains) && fork.PluginNames.Contains(want.Name),
			$"forks: {id} follows the release contract (repository, folder, name, asset, old folders)");
		Check(fork.MigrationMarker == "." + want.Folder + "-migration.json", $"forks: {id}'s migration marker is settings\\{want.Folder}\\.{want.Folder}-migration.json");
	}
	Check(Fork("eternal-forge").RepositoryAliases.Contains("M2ljay/vibe-nexus"), "forks: Forge's old repository name (vibe-nexus, renamed to Eternal-Forge) stays an alias");
	Check(Fork("eternal-assemble").DisplayName == "Assemble", "forks: Eternal-Assemble is shown as Assemble");

	string Json(string fork) => "{\"schemaVersion\":1,\"forks\":[" + fork + "]}";
	const string Base = "\"id\":\"x\",\"displayName\":\"X\",\"repository\":\"o/x\",\"folders\":[\"x\",\"old\"],\"pluginNames\":[\"X\"]";
	Check(PluginForkProtection.Parse(Encoding.UTF8.GetBytes(Json("{" + Base + ",\"folder\":\"x\",\"pluginName\":\"X\",\"releaseAsset\":\"Eternal-X\",\"legacyFolders\":[\"old\"]}"))).Single().HasReleaseChannel,
		"schema: a full release channel parses");
	Check(!PluginForkProtection.Parse(Encoding.UTF8.GetBytes(Json("{" + Base + "}"))).Single().HasReleaseChannel, "schema: a fork without the new fields still parses (no release channel)");
	foreach (var bad in new[]
	{
		",\"folder\":\"x\"", // a part of a channel
		",\"folder\":\"y\",\"pluginName\":\"X\",\"releaseAsset\":\"E\"", // folder not one of the fork's
		",\"folder\":\"x\",\"pluginName\":\"Y\",\"releaseAsset\":\"E\"", // name not one of the fork's
		",\"folder\":\"x\",\"pluginName\":\"X\",\"releaseAsset\":\"E/../a\"", // asset stem with a path
		",\"folder\":\"x\",\"pluginName\":\"X\",\"releaseAsset\":\"E\",\"legacyFolders\":[\"x\"]", // old folder = new folder
		",\"folder\":\"x\",\"pluginName\":\"X\",\"releaseAsset\":\"E\",\"legacyFolders\":[\"elsewhere\"]", // old folder not listed
		",\"folder\":\"..\",\"pluginName\":\"X\",\"releaseAsset\":\"E\"",
	})
	{
		bool rejected;
		try { PluginForkProtection.Parse(Encoding.UTF8.GetBytes(Json("{" + Base + bad + "}"))); rejected = false; }
		catch (InvalidDataException) { rejected = true; }
		Check(rejected, "schema: rejected " + bad);
	}

	// ---------- identity: the new folder and name need no version marker ----------
	string Plugin(string plugins, string folder, string name, string version, string? author = "Vonn")
	{
		string path = Path.Combine(plugins, folder);
		Directory.CreateDirectory(path);
		File.WriteAllText(Path.Combine(path, "plugin.json"), "{\"name\":\"" + name + "\",\"author\":\"" + author + "\",\"flags\":[],\"version\":\"" + version + "\"}");
		return path;
	}
	string identity = Path.Combine(root, "identity");
	Check(PluginForkProtection.Identify(Plugin(identity, "eternal-collector", "The Collector", "1.0.0"))?.Fork.Id == "eternal-collector", "identity: eternal-collector at 1.0.0 (no -win.) is the fork");
	Check(PluginForkProtection.Identify(Plugin(identity, "somewhere", "The Collector", "1.0.0"))?.Fork.Id == "eternal-collector", "identity: a plugin named The Collector is the fork");
	Check(PluginForkProtection.Identify(Plugin(identity, "romm-dock", "RomM-Dock", "0.33.0"))?.Fork is null, "identity: an upstream RomM-Dock (no -win.) is still not the fork");
	Check(PluginForkProtection.Identify(Plugin(identity, "romm-dock-2", "RomM-Dock", "0.33.0-win.17"))?.Fork.Id == "eternal-collector", "identity: the old RomM-Dock fork (-win.) still is");
	Check(PluginForkProtection.Identify(Plugin(identity, "Nexus Mods", "Nexus Mods", "1.21.40"))?.Fork is null, "identity: an upstream decky-nexus is not Forge");
	Check(PluginForkProtection.Identify(Plugin(identity, "eternal-forge", "Forge", "1.0.0"))?.Fork.Id == "eternal-forge", "identity: eternal-forge is Forge");
	Check(PluginForkProtection.Identify(Plugin(identity, "eternal-assemble", "Assemble", "1.0.0"))?.Fork.Id == "eternal-assemble", "identity: eternal-assemble is Assemble");
	Check(PluginForkProtection.ForReleaseFolder("ETERNAL-MIX")?.Id == "eternal-mix" && PluginForkProtection.ForReleaseFolder("Awesome Mix") is null, "identity: release folders map to their fork");

	// ---------- versions ----------
	Check(ForkVersion.FromTag("v1.2.0") == "1.2.0" && ForkVersion.FromTag("1.2.0") is null && ForkVersion.FromTag("v1.2.0-beta") is null
		&& ForkVersion.FromTag("v1.2") is null && ForkVersion.FromTag("v01.2.0") is null, "versions: only vX.Y.Z tags");
	Check(ForkVersion.Compare("0.33.0-win.17", "0.33.0") < 0 && ForkVersion.Compare("0.33.1", "0.33.0-win.99") > 0
		&& ForkVersion.Compare("1.21.32-anygame.57", "1.21.32-anygame.9") > 0 && ForkVersion.Compare("1.0.10", "1.0.9") > 0
		&& ForkVersion.Compare("1.0", "1.0.0") == 0 && ForkVersion.Compare("junk", "0.0.1") < 0, "versions: SemVer order (a prerelease below its release, numbers as numbers)");

	// ---------- the release answer ----------
	var mix = Fork("eternal-mix");
	string Release(string tag, string repository = "M2ljay/Eternal-Mix", bool draft = false, bool pre = false, string asset = "Eternal-Mix", bool sha = true, string? digest = null)
	{
		string version = tag.TrimStart('v');
		string zip = $"{asset}-{version}.zip";
		string assets = $"{{\"name\":\"{zip}\",\"size\":0,\"browser_download_url\":\"https://github.com/{repository}/releases/download/{tag}/{zip}\"" + (digest is null ? "" : $",\"digest\":\"{digest}\"") + "}";
		if (sha) assets += $",{{\"name\":\"{zip}.sha256\",\"browser_download_url\":\"https://github.com/{repository}/releases/download/{tag}/{zip}.sha256\"}}";
		return $"{{\"tag_name\":\"{tag}\",\"draft\":{draft.ToString().ToLowerInvariant()},\"prerelease\":{pre.ToString().ToLowerInvariant()},\"html_url\":\"https://github.com/{repository}/releases/tag/{tag}\",\"published_at\":\"2026-12-04T10:00:00Z\",\"assets\":[{assets}]}}";
	}
	var parsed = PluginForkUpdates.ParseRelease(Release("v1.2.0"), mix, out _);
	Check(parsed is { Version: "1.2.0", ZipName: "Eternal-Mix-1.2.0.zip" } && parsed.ShaUrl.EndsWith("Eternal-Mix-1.2.0.zip.sha256"), "release: the contract's release parses");
	// 3.4.5: the release body as plain text for "What's new".
	var withNotes = PluginForkUpdates.ParseRelease(Release("v1.2.0").Replace("\"assets\":", "\"body\":\"## What's new\\r\\n- **Podcasts** resume [where you left](https://x)\\n<!-- hidden -->\",\"assets\":"), mix, out _);
	Check(withNotes?.Notes == "What's new\n- Podcasts resume where you left" && parsed!.Notes is null, "release: notes are the body as plain text; none without a body");
	Check(PluginForkUpdates.ReleaseNotes(new string('x', 5000))!.Length == PluginForkUpdates.MaxNotes && PluginForkUpdates.ReleaseNotes("  ") is null
		&& PluginForkUpdates.ReleaseNotes("a\u0007b\n\n\n\n\nc") == "ab\n\n\nc", "release: notes are capped and cleaned");
	foreach (var (json, why) in new[]
	{
		(Release("v1.2.0", draft: true), "a draft"), (Release("v1.2.0", pre: true), "a prerelease"), (Release("1.2.0"), "a tag without v"),
		(Release("v1.2.0-rc.1"), "a prerelease tag"), (Release("v1.2.0", asset: "Awesome-Mix"), "another asset name"), (Release("v1.2.0", sha: false), "no .sha256"),
		(Release("v1.2.0", repository: "someone/else"), "assets from another repository"), ("not json", "not JSON"),
	})
		Check(PluginForkUpdates.ParseRelease(json, mix, out var reason) is null && reason.Length > 0, "release: refused: " + why);
	Check(PluginForkUpdates.ParseRelease(Release("v2.0.0", repository: "M2ljay/vibe-nexus", asset: "Eternal-Forge"), Fork("eternal-forge"), out _) is not null,
		"release: an alias repository's download URL counts (vibe-nexus redirects to Eternal-Forge)");
	string hex = new('a', 64);
	Check(PluginForkUpdates.ParseRelease(Release("v1.2.0", digest: "sha256:" + hex.ToUpperInvariant()), mix, out _)?.Digest == hex, "release: GitHub's asset digest is read");
	Check(PluginForkUpdates.ParseSha256File(hex, "a.zip") == hex && PluginForkUpdates.ParseSha256File(hex.ToUpperInvariant() + "  a.zip\n", "a.zip") == hex
		&& PluginForkUpdates.ParseSha256File(hex + " *a.zip", "a.zip") == hex && PluginForkUpdates.ParseSha256File(hex + "  b.zip", "a.zip") is null
		&& PluginForkUpdates.ParseSha256File("abc", "a.zip") is null && PluginForkUpdates.ParseSha256File("", "a.zip") is null, "release: .sha256 file forms");

	// ---------- the zip layout ----------
	byte[] Zip(params (string Name, string Text)[] entries)
	{
		using var buffer = new MemoryStream();
		using (var archive = new ZipArchive(buffer, ZipArchiveMode.Create, leaveOpen: true))
			foreach (var (name, text) in entries)
			{
				var entry = archive.CreateEntry(name);
				if (!name.EndsWith('/')) using (var writer = new StreamWriter(entry.Open())) writer.Write(text);
			}
		return buffer.ToArray();
	}
	string Manifest(string name, bool author = true, bool flags = true) =>
		"{\"name\":\"" + name + "\"" + (author ? ",\"author\":\"Vonn\"" : "") + (flags ? ",\"flags\":[]" : "") + ",\"version\":\"1.2.0\"}";
	string? Layout(byte[] zip, ProtectedPluginFork fork) { using var stream = new MemoryStream(zip); return PluginForkUpdates.CheckLayout(stream, fork); }
	byte[] good = Zip(("eternal-mix/", ""), ("eternal-mix/plugin.json", Manifest("Awesome Mix")), ("eternal-mix/main.py", "print(1)"), ("eternal-mix/dist/index.js", "x"));
	Check(Layout(good, mix) is null, "zip: one top folder eternal-mix with plugin.json naming Awesome Mix");
	foreach (var (zip, why) in new[]
	{
		(Zip(("eternal-mix/plugin.json", Manifest("Awesome Mix")), ("other/a.txt", "x")), "two top folders"),
		(Zip(("Awesome Mix/plugin.json", Manifest("Awesome Mix"))), "the old folder name"),
		(Zip(("plugin.json", Manifest("Awesome Mix"))), "files at the root"),
		(Zip(("eternal-mix/plugin.json", Manifest("Awesome Mix")), ("eternal-mix/../evil.py", "x")), "a path that escapes"),
		(Zip(("eternal-mix/plugin.json", Manifest("Awesome Mix")), ("/abs/evil.py", "x")), "an absolute path"),
		(Zip(("eternal-mix/main.py", "x")), "no plugin.json"),
		(Zip(("eternal-mix/plugin.json", Manifest("Now Playing"))), "another plugin name"),
		(Zip(("eternal-mix/plugin.json", Manifest("Awesome Mix", author: false))), "no author"),
		(Zip(("eternal-mix/plugin.json", Manifest("Awesome Mix", flags: false))), "no flags"),
		(Zip(("eternal-mix/sub/plugin.json", Manifest("Awesome Mix"))), "plugin.json not at the folder's top"),
		(Encoding.UTF8.GetBytes("not a zip"), "not a zip"),
	})
		Check(Layout(zip, mix) is not null, "zip: refused: " + why);

	// ---------- the decision ----------
	ForkCheck Available(string version) => new("M2ljay/Eternal-Mix", "available", "2026-12-04T00:00:00Z",
		new ForkRelease(version, "v" + version, $"Eternal-Mix-{version}.zip", "", 0, "", null, "", ""), null, null);
	ProtectedForkInstall Installed(string folder, string version) => new(mix, Path.Combine(root, folder), "Awesome Mix", version);
	Check(PluginForkUpdates.Decide(mix, null, Available("1.2.0")) == "not-installed", "decide: not installed");
	Check(PluginForkUpdates.Decide(mix, Installed("eternal-mix", "1.1.7"), null) == "unknown", "decide: not checked yet");
	Check(PluginForkUpdates.Decide(mix, Installed("eternal-mix", "1.1.7"), new ForkCheck("M2ljay/Eternal-Mix", "no-release", "", null, null, "404")) == "no-release", "decide: no release yet");
	Check(PluginForkUpdates.Decide(mix, Installed("eternal-mix", "1.1.7"), Available("1.2.0")) == "update", "decide: a newer release");
	Check(PluginForkUpdates.Decide(mix, Installed("eternal-mix", "1.2.0"), Available("1.2.0")) == "up-to-date", "decide: the same version");
	Check(PluginForkUpdates.Decide(mix, Installed("Awesome Mix", "1.2.0"), Available("1.2.0")) == "update", "decide: the same version in the old folder moves to the new one");
	Check(PluginForkUpdates.Decide(Fork("eternal-collector"), new ProtectedForkInstall(Fork("eternal-collector"), Path.Combine(root, "romm-dock"), "RomM-Dock", "0.33.0-win.17"),
		new ForkCheck("M2ljay/Eternal-Collector", "available", "", new ForkRelease("0.33.0", "v0.33.0", "", "", 0, "", null, "", ""), null, null)) == "update",
		"decide: romm-dock 0.33.0-win.17 moves with release 0.33.0");
	Check(PluginForkUpdates.Decide(mix, Installed("Awesome Mix", "1.3.0"), Available("1.2.0")) == "up-to-date", "decide: an old folder newer than the release stays");

	// ---------- the check (fake GitHub) ----------
	string home = Path.Combine(root, "check");
	string plugins = Path.Combine(home, "plugins");
	Plugin(plugins, "eternal-mix", "Awesome Mix", "1.1.7");
	Plugin(plugins, "romm-dock", "RomM-Dock", "0.33.0-win.17");
	string cache = Path.Combine(home, "cache.json");
	var now = new DateTimeOffset(2026, 12, 4, 12, 0, 0, TimeSpan.Zero);
	var http = new FakeHttp();
	var checker = new PluginForkUpdateChecker(http, cache, () => now);
	http.Answer = request => request.RequestUri!.AbsolutePath switch
	{
		"/repos/M2ljay/Eternal-Mix/releases/latest" => Text(HttpStatusCode.OK, Release("v1.2.0"), etag: "\"mix-1\""),
		_ => Text(HttpStatusCode.NotFound, "{\"message\":\"Not Found\"}"),
	};
	var statuses = await checker.RefreshAsync(plugins);
	Check(http.Requests.Select(request => request.RequestUri!.AbsolutePath).OrderBy(path => path).SequenceEqual(new[]
		{ "/repos/M2ljay/Eternal-Collector/releases/latest", "/repos/M2ljay/Eternal-Mix/releases/latest" }), "check: only installed forks are asked, once each");
	Check(http.Requests.All(request => request.Headers.Authorization is null), "check: no token is sent");
	Check(statuses.Single(status => status.Fork.Id == "eternal-mix") is { State: "update", Release.Version: "1.2.0" }, "check: Awesome Mix 1.1.7 -> 1.2.0 offered");
	Check(statuses.Single(status => status.Fork.Id == "eternal-collector").State == "no-release", "check: a repository without a release is 'no release yet'");
	Check(statuses.Single(status => status.Fork.Id == "eternal-forge").State == "not-installed", "check: an uninstalled fork is not asked");
	http.Requests.Clear();
	now = now.AddMinutes(10);
	await checker.RefreshAsync(plugins);
	Check(http.Requests.Count == 0, "check: within the check interval nothing is asked again");
	Check(PluginForkUpdates.CheckInterval == TimeSpan.FromMinutes(15), "check: forks are asked again every 15 minutes");
	Check(new PluginForkUpdateChecker(new FakeHttp(), cache, () => now).Status(plugins).Single(status => status.Fork.Id == "eternal-mix").State == "update",
		"check: another process (the app or the agent) reads the shared cache");
	now = now.AddMinutes(5);
	http.Answer = request => request.Headers.IfNoneMatch.ToString() == "\"mix-1\"" ? Text(HttpStatusCode.NotModified, "") : Text(HttpStatusCode.NotFound, "{}");
	statuses = await checker.RefreshAsync(plugins, force: true);
	Check(http.Requests.Any(request => request.Headers.IfNoneMatch.ToString() == "\"mix-1\"") && statuses.Single(status => status.Fork.Id == "eternal-mix").State == "update",
		"check: Check now sends the ETag; 304 keeps the release");
	http.Requests.Clear();
	await checker.RefreshAsync(plugins, force: true);
	Check(http.Requests.Count == 0, "check: Check now again within two minutes asks nothing");
	now = now.AddHours(7);
	http.Answer = _ =>
	{
		var limited = Text(HttpStatusCode.Forbidden, "{\"message\":\"API rate limit exceeded\"}");
		limited.Headers.Add("X-RateLimit-Remaining", "0");
		limited.Headers.Add("X-RateLimit-Reset", now.AddMinutes(30).ToUnixTimeSeconds().ToString());
		return limited;
	};
	statuses = await checker.RefreshAsync(plugins);
	Check(http.Requests.Count == 1 && statuses.Single(status => status.Fork.Id == "eternal-mix").State == "update",
		"check: GitHub's rate limit stops the round after one request and keeps what was known");
	http.Requests.Clear();
	now = now.AddMinutes(10);
	await checker.RefreshAsync(plugins, force: true);
	Check(http.Requests.Count == 0, "check: no request at all until the rate limit resets");
	now = now.AddMinutes(25);
	http.Answer = _ => throw new HttpRequestException("offline");
	statuses = await checker.RefreshAsync(plugins);
	Check(http.Requests.Count > 0 && statuses.Single(status => status.Fork.Id == "eternal-mix").State == "update"
		&& statuses.Single(status => status.Fork.Id == "eternal-collector").State == "no-release", "check: offline keeps what was known, never an error");
	var fresh = new PluginForkUpdateChecker(new FakeHttp { Answer = _ => throw new HttpRequestException("offline") }, Path.Combine(home, "fresh.json"), () => now);
	Check((await fresh.RefreshAsync(plugins)).Where(status => status.Installed is not null).All(status => status.State == "unknown"), "check: offline with nothing known is 'not checked yet'");

	// ---------- the download ----------
	string downloads = Path.Combine(home, "downloads");
	string goodHash = Convert.ToHexString(SHA256.HashData(good)).ToLowerInvariant();
	var release = PluginForkUpdates.ParseRelease(Release("v1.2.0"), mix, out _)!;
	var files = new FakeHttp();
	var downloader = new PluginForkUpdateChecker(files, cache, () => now);
	byte[] served = good;
	string sha = goodHash + "  Eternal-Mix-1.2.0.zip\n";
	files.Answer = request => request.RequestUri!.AbsolutePath.EndsWith(".sha256") ? Text(HttpStatusCode.OK, sha) : new HttpResponseMessage(HttpStatusCode.OK) { Content = new ByteArrayContent(served) };
	var download = await downloader.DownloadAsync(mix, release, downloads);
	Check(download.Sha256 == goodHash && File.ReadAllBytes(download.Path).SequenceEqual(good) && Path.GetFileName(download.Path) == "Eternal-Mix-1.2.0.zip",
		"download: checked against its .sha256 and kept as Eternal-Mix-1.2.0.zip");
	Check(!Directory.EnumerateFiles(downloads, "*.part").Any(), "download: no partial file left");
	async Task<string> Fails(ProtectedPluginFork fork, ForkRelease what)
	{
		try { await downloader.DownloadAsync(fork, what, Path.Combine(home, "downloads-" + Guid.NewGuid().ToString("N"))); return "none"; }
		catch (ForkUpdateException error) { return error.Code; }
	}
	served = Zip(("eternal-mix/plugin.json", Manifest("Awesome Mix")), ("eternal-mix/extra.txt", "tampered"));
	Check(await Fails(mix, release) == "sha256-mismatch", "download: bytes that do not match the .sha256 are refused");
	served = Zip(("Awesome Mix/plugin.json", Manifest("Awesome Mix")));
	sha = Convert.ToHexString(SHA256.HashData(served)).ToLowerInvariant();
	Check(await Fails(mix, release) == "layout", "download: a zip with the wrong top folder is refused even when its hash matches");
	sha = "not a hash";
	Check(await Fails(mix, release) == "sha256-missing", "download: an unreadable .sha256 file is refused");
	served = good; sha = goodHash;
	Check(await Fails(mix, release with { Digest = new string('b', 64) }) == "digest-mismatch", "download: GitHub's digest must agree with the .sha256");
	Check(await Fails(mix, release with { ZipUrl = "https://example.com/Eternal-Mix-1.2.0.zip" }) == "no-release", "download: only this repository's release download");
	files.Requests.Clear();
	var again = await downloader.DownloadAsync(mix, release, downloads);
	Check(again.Path == download.Path && files.Requests.Count(request => request.RequestUri!.AbsolutePath.EndsWith(".zip")) == 0, "download: a checked file already there is used as it is");

	// ---------- the transactional install ----------
	string tx = Path.Combine(root, "install");
	string txPlugins = Path.Combine(tx, "plugins");
	string Version(string folder) => File.ReadAllText(Path.Combine(txPlugins, folder, "plugin.json")).Contains("1.2.0") ? "1.2.0" : "old";
	Plugin(txPlugins, "Awesome Mix", "Awesome Mix", "1.1.7");
	Plugin(txPlugins, "romm-dock", "RomM-Dock", "0.33.0-win.17");
	var stopped = new List<string>();
	var result = PluginForkInstaller.Install(download.Path, download.Sha256, mix, txPlugins, folder => stopped.Add(Path.GetFileName(folder)));
	Check(result.Folder == "eternal-mix" && Version("eternal-mix") == "1.2.0" && !Directory.Exists(Path.Combine(txPlugins, "Awesome Mix"))
		&& result.Replaced.SequenceEqual(new[] { "Awesome Mix" }) && stopped.SequenceEqual(new[] { "Awesome Mix" }),
		"install: Awesome Mix's old folder (same plugin name, as Decky finds it) is stopped and replaced by eternal-mix");
	Check(Directory.Exists(Path.Combine(txPlugins, "romm-dock")), "install: another plugin is never touched");
	Check(!Directory.Exists(PluginForkInstaller.StagingRoot(txPlugins)), "install: Gauntlet's staging folder is gone afterwards");
	Check(File.Exists(Path.Combine(txPlugins, "eternal-mix", "dist", "index.js")), "install: the whole plugin folder is in place");

	// A failure while moving aside puts everything back.
	string rollback = Path.Combine(root, "rollback", "plugins");
	Plugin(rollback, "Awesome Mix", "Awesome Mix", "1.1.6");
	Plugin(rollback, "eternal-mix", "Awesome Mix", "1.1.7");
	string? failure = null;
	try { PluginForkInstaller.Install(download.Path, download.Sha256, mix, rollback, folder => { if (Path.GetFileName(folder) == "eternal-mix") throw new IOException("in use"); }); }
	catch (ForkUpdateException error) { failure = error.Code; }
	Check(failure == "install" && File.ReadAllText(Path.Combine(rollback, "Awesome Mix", "plugin.json")).Contains("1.1.6")
		&& File.ReadAllText(Path.Combine(rollback, "eternal-mix", "plugin.json")).Contains("1.1.7") && !Directory.Exists(PluginForkInstaller.StagingRoot(rollback)),
		"install: a file in use while swapping puts every moved folder back, nothing half-installed");

	// The target folder belongs to another plugin: refused before anything moves.
	string foreign = Path.Combine(root, "foreign", "plugins");
	Plugin(foreign, "eternal-mix", "Something Else", "9.0.0");
	failure = null;
	try { PluginForkInstaller.Install(download.Path, download.Sha256, mix, foreign); }
	catch (ForkUpdateException error) { failure = error.Code; }
	Check(failure == "install" && File.ReadAllText(Path.Combine(foreign, "eternal-mix", "plugin.json")).Contains("Something Else"), "install: a folder that belongs to another plugin is refused");
	failure = null;
	try { PluginForkInstaller.Install(download.Path, new string('0', 64), mix, foreign); }
	catch (ForkUpdateException error) { failure = error.Code; }
	Check(failure == "sha256-mismatch", "install: a zip that changed since its check is refused");

	// A renamed fork installs beside its old folder (The Collector beside romm-dock).
	var collector = Fork("eternal-collector");
	byte[] collectorZip = Zip(("eternal-collector/plugin.json", Manifest("The Collector")), ("eternal-collector/main.py", "x"));
	string collectorPath = Path.Combine(root, "Eternal-Collector-1.0.0.zip");
	File.WriteAllBytes(collectorPath, collectorZip);
	result = PluginForkInstaller.Install(collectorPath, Convert.ToHexString(SHA256.HashData(collectorZip)), collector, txPlugins);
	Check(result.Replaced.Count == 0 && Directory.Exists(Path.Combine(txPlugins, "eternal-collector")) && Directory.Exists(Path.Combine(txPlugins, "romm-dock")),
		"install: The Collector goes into eternal-collector; romm-dock stays for Core Health's rename row");
}
finally
{
	try { Directory.Delete(root, true); } catch { }
}
Console.WriteLine($"PluginForkUpdates.Tests: {passed} checks passed.");
return 0;

static HttpResponseMessage Text(HttpStatusCode status, string body, string? etag = null)
{
	var response = new HttpResponseMessage(status) { Content = new StringContent(body, Encoding.UTF8, "application/json") };
	if (etag is not null) response.Headers.ETag = new System.Net.Http.Headers.EntityTagHeaderValue(etag);
	return response;
}

sealed class FakeHttp : HttpMessageHandler
{
	public Func<HttpRequestMessage, HttpResponseMessage> Answer { get; set; } = _ => new HttpResponseMessage(HttpStatusCode.NotFound);
	public List<HttpRequestMessage> Requests { get; } = new();

	protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
	{
		Requests.Add(request);
		return Task.FromResult(Answer(request));
	}
}
