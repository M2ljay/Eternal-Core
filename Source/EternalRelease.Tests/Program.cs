using System.Net;
using System.Reflection;
using System.Security.Cryptography;
using System.Text.Json;
using EternalTests;
using Playhub.Services;
using Playhub.Shared;

var failures = 0;
async Task Test(string name, Func<Task> body)
{
    try { await body(); Console.WriteLine("PASS " + name); }
    catch (Exception ex) { failures++; Console.WriteLine("FAIL " + name + ": " + ex.GetBaseException().Message); }
}
void Require(bool value, string reason) { if (!value) throw new Exception(reason); }

var installer = new byte[70000];
installer[0] = (byte)'M'; installer[1] = (byte)'Z';
var digest = Convert.ToHexString(SHA256.HashData(installer)).ToLowerInvariant();
const string Fork = "M2ljay/Eternal-Core";

string Release(string tag, string assetName, string? assetDigest) => JsonSerializer.Serialize(new
{
    tag_name = tag,
    html_url = $"https://github.com/{Fork}/releases/tag/{tag}",
    body = "notes",
    assets = assetName.Split('|').Select(name =>
        new { name, browser_download_url = $"https://github.com/{Fork}/releases/download/{tag}/{name}", size = (long)installer.Length, digest = assetDigest }).ToArray()
});


var requested = new List<Uri>();
void Serve(string tag, string assetName = "Core-Setup.exe", string? assetDigest = null)
{
    assetDigest ??= "sha256:" + digest;
    State.Reply = request =>
    {
        requested.Add(request.RequestUri!);
        var path = request.RequestUri!.AbsolutePath;
        if (request.RequestUri.Host == "api.github.com" && path == $"/repos/{Fork}/releases/latest")
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent(Release(tag, assetName, assetDigest)) });
        if (request.RequestUri.Host == "github.com" && assetName.Split('|').Any(name => path == $"/{Fork}/releases/download/{tag}/{name}"))
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new ByteArrayContent(installer) });
        return Task.FromResult(new HttpResponseMessage(HttpStatusCode.NotFound));
    };
}

try
{
    await Test("one version source: constants, display name and compiled assembly version agree", () =>
    {
        var version = Version.Parse(EternalRelease.Version);
        Require(version.Major == 3 && version.Minor >= 1, "fork releases must sort above upstream 3.0.0");
        Require(EternalRelease.AssemblyVersion == EternalRelease.Version + ".0", "assembly version drifted");
        Require(EternalRelease.DisplayVersion == EternalRelease.MarkName + " (" + EternalRelease.Version + ")", "display version drifted");
        Require(EternalRelease.MarkName.StartsWith("Mark ", StringComparison.Ordinal), "Mark name expected");
        Require(typeof(EternalRelease).Assembly.GetName().Version == Version.Parse(EternalRelease.AssemblyVersion),
            "EternalRelease.props did not apply the constant to <Version>");
        Require(EternalRelease.UpdateRepository == Fork, "update repository is not the fork");
        return Task.CompletedTask;
    });

    await Test("rebrand: the user sees Core by Eternal; upgrade identifiers keep Playhub", () =>
    {
        Require(EternalRelease.DisplayName == "Core", "display name");
        Require(EternalRelease.MakerName == "Eternal", "maker name");
        Require(EternalRelease.UpstreamUpdateRepository == "LoZazaMastro/Playhub", "legacy update repository must stay mapped");
        var props = File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "..", "..", "..", "..", "EternalRelease.props"));
        Require(props.Contains("const string DisplayName = \"([^\"]+)\";"), "EternalRelease.props no longer reads DisplayName for the file metadata");
        return Task.CompletedTask;
    });

    await Test("persisted upstream or empty repository resolves to the fork; custom ones are kept", () =>
    {
        Require(!PlayhubUpdatePolicy.IsPreview, "test expects the public build");
        foreach (var legacy in new[] { "LoZazaMastro/Playhub", "lozazamastro/playhub", " LoZazaMastro/Playhub/ ", "", "  " })
            Require(PlayhubUpdatePolicy.Repository(legacy) == Fork, $"'{legacy}' did not resolve to the fork");
        Require(PlayhubUpdatePolicy.Repository("someone/else") == "someone/else", "custom repository overridden");
        Require(PlayhubUpdatePolicy.Repository("LoZazaMastro/Playhub-Artworks") == "LoZazaMastro/Playhub-Artworks", "prefix match is too loose");
        return Task.CompletedTask;
    });

    await Test("Mark IV: the persisted upstream repository is rewritten once to the fork; nothing else is", () =>
    {
        foreach (var legacy in new[] { "LoZazaMastro/Playhub", "lozazamastro/playhub", " LoZazaMastro/Playhub/ " })
            Require(PlayhubUpdatePolicy.MigratePersisted(legacy) == Fork, $"'{legacy}' was not rewritten");
        foreach (var kept in new[] { null, "", "  ", Fork, "someone/else", "LoZazaMastro/Playhub-Artworks" })
            Require(PlayhubUpdatePolicy.MigratePersisted(kept) is null, $"'{kept}' was rewritten");
        Require(PlayhubUpdatePolicy.MigratePersisted(PlayhubUpdatePolicy.MigratePersisted("LoZazaMastro/Playhub")) is null, "rewrite is not one-time");
        Require(PlayhubUpdatePolicy.Repository(PlayhubUpdatePolicy.MigratePersisted("LoZazaMastro/Playhub")!) == Fork, "rewritten value does not resolve to the fork");
        return Task.CompletedTask;
    });

    await Test("an installed upstream 3.0.0 sees the fork release as newer, from the fork's API", async () =>
    {
        Serve("v" + EternalRelease.Version);
        requested.Clear();
        var info = await new PlayhubUpdateService().CheckAsync(PlayhubUpdatePolicy.Repository("LoZazaMastro/Playhub"), "3.0.0");
        Require(requested.Count == 1 && requested[0].AbsoluteUri == $"https://api.github.com/repos/{Fork}/releases/latest", "wrong endpoint");
        Require(info is { IsNewer: true, AssetName: "Core-Setup.exe" } && info.LatestVersion == EternalRelease.Version, "fork release not offered");
        Require(PlayhubUpdatePolicy.ShouldOffer(info), "policy refused a newer release");
    });

    await Test("Mark IV releases: only Core-Setup.exe is an installer; a Playhub-Setup.exe name is not", async () =>
    {
        Serve("v" + EternalRelease.Version, "Playhub-Setup.exe|Core-Setup.exe");
        var info = await new PlayhubUpdateService().CheckAsync(Fork, "3.2.0");
        Require(info is { IsNewer: true, AssetName: "Core-Setup.exe" }, $"picked {info?.AssetName}");
        Serve("v" + EternalRelease.Version, "Core-Setup.exe");
        Require((await new PlayhubUpdateService().CheckAsync(Fork, "3.2.0"))?.AssetName == "Core-Setup.exe", "Core-only release not offered");
        Serve("v" + EternalRelease.Version, "Playhub-Setup.exe");
        var legacyOnly = await new PlayhubUpdateService().CheckAsync(Fork, "3.2.0");
        Require(legacyOnly is not null && legacyOnly.AssetName is null && legacyOnly.DownloadUrl is null, $"accepted {legacyOnly?.AssetName}");
    });

    await Test("Mark IV door: Core's install folder and uninstall key, Playhub's as the fallback", () =>
    {
        const string local = @"C:\Users\v\AppData\Local";
        string core = @"C:\Users\v\AppData\Local\Programs\Eternal\Core", playhub = @"C:\Users\v\AppData\Local\Programs\Playhub";
        Require(CoreInstallLocation.Normalize(CoreInstallLocation.DefaultDirectory(local)) == core, "Core's default folder");
        Require(CoreInstallLocation.Normalize(CoreInstallLocation.LegacyDefaultDirectory(local)) == playhub, "Playhub's default folder");
        Require(CoreInstallLocation.UninstallKey == @"Software\Microsoft\Windows\CurrentVersion\Uninstall\EternalCore", "Core's uninstall key");
        Require(CoreInstallLocation.LegacyUninstallKey == @"Software\Microsoft\Windows\CurrentVersion\Uninstall\Playhub", "Playhub's uninstall key");
        Require(CoreInstallLocation.AppExeName == "Playhub.exe", "the executable is renamed in a later layer");

        Require(CoreInstallLocation.Candidates(null, null, local).SequenceEqual(new[] { core, playhub }), "defaults: Core first");
        Require(CoreInstallLocation.Candidates(@"D:\Games\Core\", @"E:\Playhub", local)
            .SequenceEqual(new[] { @"D:\Games\Core", core, @"E:\Playhub", playhub }), "registered folders lead their defaults");
        // An update made while the folder move is off: Core's key names the old folder.
        Require(CoreInstallLocation.Candidates(playhub, null, local).SequenceEqual(new[] { playhub, core }), "duplicates are dropped");
        foreach (var bad in new[] { "", "   ", "relative\\Core", @"\\server\share\Core", "C:\\a\"b", @"C:\a\..\Windows", "C:x" })
            Require(CoreInstallLocation.Normalize(bad) is null, $"accepted '{bad}'");

        var installed = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { playhub };
        Require(CoreInstallLocation.FindRoot(null, null, local, installed.Contains) == playhub, "pre-Mark IV install not found");
        installed.Add(core);
        Require(CoreInstallLocation.FindRoot(null, playhub, local, installed.Contains) == core, "Core's folder is not preferred");
        Require(CoreInstallLocation.FindRoot(null, null, local, _ => throw new IOException("locked")) is null, "a failing probe must not throw");
        Require(CoreInstallLocation.FindRoot(null, null, local, _ => false) is null, "nothing installed");
        return Task.CompletedTask;
    });

    await Test("Mark IV door: moving launchers maps only paths inside the old folder", () =>
    {
        string from = @"C:\Users\v\AppData\Local\Programs\Playhub", to = @"C:\Users\v\AppData\Local\Programs\Eternal\Core";
        Require(CoreInstallLocation.MapIntoNewRoot(from + @"\Playhub.exe", from, to) == to + @"\Playhub.exe", "main executable");
        Require(CoreInstallLocation.MapIntoNewRoot(@"c:\users\V\appdata\local\programs\PLAYHUB\Assets\Brand\Playhub.ico", from, to)
            == to + @"\Assets\Brand\Playhub.ico", "case-insensitive, relative part kept");
        Require(CoreInstallLocation.MapIntoNewRoot(from, from, to) == to, "working directory");
        Require(CoreInstallLocation.MapIntoNewRoot(from + "\\", from, to) == to, "trailing separator");
        Require(CoreInstallLocation.MapIntoNewRoot(from + @"Old\Playhub.exe", from, to) is null, "a sibling with the same prefix is not inside");
        Require(CoreInstallLocation.MapIntoNewRoot(@"C:\Windows\notepad.exe", from, to) is null, "outside the old folder");
        Require(CoreInstallLocation.MapIntoNewRoot(from + @"\Playhub.exe", from, from) is null, "same folder: nothing to move");

        Require(CoreInstallLocation.RetargetCommand("\"" + from + "\\Playhub.exe\" --minimized", from, to) == "\"" + to + "\\Playhub.exe\" --minimized", "quoted command");
        Require(CoreInstallLocation.RetargetCommand(@"C:\Old\Playhub.exe --x", @"C:\Old", @"C:\Program Files\Core") == "\"C:\\Program Files\\Core\\Playhub.exe\" --x",
            "a path with spaces gets quotes");
        Require(CoreInstallLocation.RetargetCommand(@"C:\Old\Playhub.exe", @"C:\Old", @"C:\New") == @"C:\New\Playhub.exe", "unquoted, no arguments");
        foreach (var other in new[] { "", "powershell.exe -File \"" + from + "\\x.ps1\"", "\"" + from + "\\readme.txt\"", "\"" + from, @"C:\Other\Playhub.exe" })
            Require(CoreInstallLocation.RetargetCommand(other, from, to) is null, $"rewrote '{other}'");
        return Task.CompletedTask;
    });

    await Test("the running Mark is not re-offered; the next Mark is", async () =>
    {
        Serve("v" + EternalRelease.Version);
        Require((await new PlayhubUpdateService().CheckAsync(Fork, EternalRelease.Version))?.IsNewer == false, "same version offered again");
        var next = new Version(EternalRelease.Version);
        var nextTag = $"v{next.Major}.{next.Minor + 1}.0";
        Serve(nextTag);
        Require((await new PlayhubUpdateService().CheckAsync(Fork, EternalRelease.Version))?.IsNewer == true, "next Mark not offered");
    });

    await Test("a non-numeric tag is never offered", async () =>
    {
        Serve("mark-ii");
        Require((await new PlayhubUpdateService().CheckAsync(Fork, "3.0.0"))?.IsNewer != true, "non-numeric tag offered");
    });

    await Test("download keeps SHA-256 verification against the release digest", async () =>
    {
        Serve("v" + EternalRelease.Version);
        var service = new PlayhubUpdateService();
        var info = await service.CheckAsync(Fork, "3.0.0");
        var path = await service.DownloadInstallerAsync(info!);
        Require(File.ReadAllBytes(path).AsSpan().SequenceEqual(installer), "downloaded bytes differ");

        Serve("v" + EternalRelease.Version, assetDigest: "sha256:" + new string('0', 64));
        var tampered = await service.CheckAsync(Fork, "3.0.0");
        try { await service.DownloadInstallerAsync(tampered!); throw new Exception("digest mismatch accepted"); }
        catch (InvalidDataException) { }
    });
}
finally
{
    try { Directory.Delete(State.Root, true); } catch { }
}

Console.WriteLine(failures == 0 ? "ALL PASS" : failures + " FAILED");
return failures == 0 ? 0 : 1;
