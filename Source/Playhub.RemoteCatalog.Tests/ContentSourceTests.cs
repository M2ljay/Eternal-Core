using Playhub.Models;
using Playhub.Services;
using Playhub.Shared;
using System.Net;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;

// Eternal Core: the Plugin Store catalog is served from the fork (Shared/CoreContentSources.json, the file the Decky
// plugin reads too). Upstream's copy is asked only while the fork's is missing, and that is logged once.
internal static class ContentSourceTests
{
    private const string Commit = "025cf97e92b31bfa83a7ddf9f012397270f62be2";

    public static async Task RunAsync()
    {
        Urls();
        Malformed();
        Owners();
        await ForkFirst();
        await MissingForkFallsBackOnce();
        await OtherFailuresDoNotFallBack();
    }

    private static void Urls()
    {
        var shared = JsonNode.Parse(File.ReadAllText(Path.Combine(BundledManifest.Root, "Source/Shared/CoreContentSources.json")))!;
        var forkRef = shared["fork"]!["ref"]!.GetValue<string>();
        var urls = CoreContentSources.Urls;
        Check(urls.PluginCatalog == $"https://raw.githubusercontent.com/M2ljay/Eternal-Core/{forkRef}/catalog/plugins.json", "Fork catalog URL.");
        Check(urls.UpstreamPluginCatalog == "https://raw.githubusercontent.com/LoZazaMastro/Playhub/main/catalog/plugins.json", "Upstream catalog URL.");
        Check(urls.OnThisDay == $"https://raw.githubusercontent.com/M2ljay/Eternal-Core/{forkRef}/catalog/on-this-day.json", "Fork feed URL.");
        Check(urls.UpstreamOnThisDay == "https://raw.githubusercontent.com/LoZazaMastro/Playhub/main/catalog/on-this-day.json", "Upstream feed URL.");
        Check(urls.OnThisDayImageBase == $"https://raw.githubusercontent.com/M2ljay/Eternal-Core/{Commit}/assets/on-this-day/v1/", "Photo base URL.");
        Check(RemotePluginCatalogService.CatalogUrl == urls.PluginCatalog &&
              RemotePluginCatalogService.UpstreamCatalogUrl == urls.UpstreamPluginCatalog, "Service URLs do not come from the shared file.");
        // One fact, one place: the fork and upstream repositories are the update repositories.
        Check(urls.PluginCatalog.StartsWith("https://raw.githubusercontent.com/" + EternalRelease.UpdateRepository + "/", StringComparison.Ordinal) &&
              urls.UpstreamPluginCatalog.StartsWith("https://raw.githubusercontent.com/" + EternalRelease.UpstreamUpdateRepository + "/", StringComparison.Ordinal),
            "Content repositories differ from EternalRelease.");
        Check(forkRef != "main" && !forkRef.StartsWith("m4", StringComparison.Ordinal), "Content must not follow the upstream mirror or a release branch.");
    }

    private static void Malformed()
    {
        var good = File.ReadAllText(Path.Combine(BundledManifest.Root, "Source/Shared/CoreContentSources.json"));
        CoreContentSources.Parse(Encoding.UTF8.GetBytes(good));
        foreach (var mutate in new Action<JsonNode>[]
        {
            n => n["host"] = "https://evil.example/",
            n => n["fork"]!["repository"] = "M2ljay",
            n => n["fork"]!["ref"] = "a/b",
            n => n["upstream"] = null,
            n => n["pluginCatalog"] = "catalog/../plugins.json",
            n => n["onThisDay"] = "../on-this-day.json",
            n => n["onThisDayImages"]!["commit"] = "main",
            n => n["onThisDayImages"]!["path"] = "assets/on-this-day/v1",
            n => n["schemaVersion"] = 2,
            n => n.AsObject().Remove("pluginCatalog"),
        })
        {
            var node = JsonNode.Parse(good)!;
            mutate(node);
            try { CoreContentSources.Parse(Encoding.UTF8.GetBytes(node.ToJsonString())); throw new InvalidOperationException("Malformed sources accepted: " + node.ToJsonString()); }
            catch (InvalidDataException) { }
        }
    }

    private static void Owners()
    {
        Check(CoreContentSources.IsCatalogOwner("M2ljay") && CoreContentSources.IsCatalogOwner("m2ljay") &&
              CoreContentSources.IsCatalogOwner("LoZazaMastro"), "Catalog owners.");
        Check(!CoreContentSources.IsCatalogOwner("someone") && !CoreContentSources.IsCatalogOwner("M2ljay2"), "Stray catalog owner.");
        foreach (var owner in new[] { "M2ljay", "LoZazaMastro" })
            RemotePluginCatalogService.Parse(Document(owner));
        try { RemotePluginCatalogService.Parse(Document("someone")); throw new InvalidOperationException("A third party entered the Core catalog as playhub."); }
        catch (InvalidDataException) { }
    }

    private static async Task ForkFirst()
    {
        var log = new List<string>();
        using var fixture = new SourceFixture(log, (url) => url == RemotePluginCatalogService.CatalogUrl ? HttpStatusCode.OK : HttpStatusCode.ServiceUnavailable);
        var result = await fixture.Service.RefreshAsync(Local());
        Check(result.Origin == "remote" && result.Catalog.Plugins.Any(p => p.Repository == "M2ljay/remote"), "Fork catalog was not used.");
        Check(fixture.Asked.SequenceEqual(new[] { RemotePluginCatalogService.CatalogUrl }) && log.Count == 0, "Upstream was asked while the fork answered.");
    }

    private static async Task MissingForkFallsBackOnce()
    {
        var log = new List<string>();
        using var fixture = new SourceFixture(log, (url) => url == RemotePluginCatalogService.CatalogUrl ? HttpStatusCode.NotFound : HttpStatusCode.OK);
        var first = await fixture.Service.RefreshAsync(Local());
        await fixture.Service.RefreshAsync(Local(), forceRefresh: true);
        Check(first.Origin == "remote" && first.Catalog.Plugins.Any(p => p.Repository == "M2ljay/remote"), "Upstream fallback was not used.");
        Check(fixture.Asked.SequenceEqual(new[] { RemotePluginCatalogService.CatalogUrl, RemotePluginCatalogService.UpstreamCatalogUrl,
            RemotePluginCatalogService.CatalogUrl, RemotePluginCatalogService.UpstreamCatalogUrl }), "Fallback order.");
        Check(log.Count == 1 && log[0].Contains(RemotePluginCatalogService.CatalogUrl, StringComparison.Ordinal), "Fallback must be logged exactly once.");
    }

    private static async Task OtherFailuresDoNotFallBack()
    {
        var log = new List<string>();
        using var fixture = new SourceFixture(log, (url) => url == RemotePluginCatalogService.CatalogUrl ? HttpStatusCode.InternalServerError : HttpStatusCode.OK);
        var result = await fixture.Service.RefreshAsync(Local());
        Check(result.Origin == "local" && result.Error is not null, "A failing fork must keep the local catalog.");
        Check(fixture.Asked.SequenceEqual(new[] { RemotePluginCatalogService.CatalogUrl }) && log.Count == 0, "Only a missing fork copy falls back.");
    }

    private static RemotePluginCatalog Local() => new()
    {
        CatalogRevision = 0,
        Plugins = new[] { new RemotePluginCatalogEntry { Name = "bundled", InstallFolder = "bundled", Repository = "LoZazaMastro/bundled",
            Author = "LoZazaMastro", Version = "1.0.0", Category = "Playhub", ShortDescription = "Short", LongDescription = "Long",
            CatalogStatus = "playhub", CatalogSource = "playhub" } }
    };

    private static byte[] Document(string owner) => Encoding.UTF8.GetBytes(
        "{\"schemaVersion\":3,\"catalogRevision\":1,\"plugins\":[{\"name\":\"remote\",\"installFolder\":\"remote\",\"author\":\"" + owner +
        "\",\"repository\":\"" + owner + "/remote\",\"version\":\"1.0.0\",\"category\":\"Playhub\",\"shortDescription\":\"Short\"," +
        "\"longDescription\":\"Long\",\"catalogSource\":\"playhub\",\"catalogStatus\":\"playhub\"}]}");

    private static void Check(bool value, string message)
    {
        if (!value) throw new InvalidOperationException(message);
    }

    private sealed class SourceFixture : HttpMessageHandler
    {
        private readonly string _directory = Path.Combine(Path.GetTempPath(), "core-content-" + Guid.NewGuid().ToString("N"));
        private readonly Func<string, HttpStatusCode> _status;
        private readonly HttpClient _client;
        public List<string> Asked { get; } = new();
        public RemotePluginCatalogService Service { get; }

        public SourceFixture(List<string> log, Func<string, HttpStatusCode> status)
        {
            Directory.CreateDirectory(_directory);
            _status = status;
            _client = new HttpClient(this, disposeHandler: false);
            Service = new RemotePluginCatalogService(_client, Path.Combine(_directory, "catalog.json"),
                () => new DateTimeOffset(2030, 1, 1, 0, 0, 0, TimeSpan.Zero), TimeSpan.FromSeconds(2),
                officialTimeout: TimeSpan.FromMilliseconds(50), log: log.Add);
        }

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            var url = request.RequestUri!.AbsoluteUri;
            if (url == RemotePluginCatalogService.OfficialCatalogUrl)
                return Task.FromResult(new HttpResponseMessage(HttpStatusCode.ServiceUnavailable));
            lock (Asked) Asked.Add(url);
            var status = _status(url);
            var response = new HttpResponseMessage(status);
            if (status == HttpStatusCode.OK) response.Content = new ByteArrayContent(Document("M2ljay"));
            return Task.FromResult(response);
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing) { _client.Dispose(); Directory.Delete(_directory, recursive: true); }
            base.Dispose(disposing);
        }
    }
}
