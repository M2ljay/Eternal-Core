using GamingMode.Services;

static class ReleaseTests
{
	// GitHub's /releases/latest answer for OptiScaler 0.9.5 (shape as GitHub sends it; the digest is the hash Decky
	// OptiScaler's manifest records for the official archive).
	internal const string Sha095 = "77e3ed76bed04e1fb32bacb5a72799ff172f3da22ed5231c0cf3e84fe6761662";
	internal static string Release(string tag = "v0.9.5", bool prerelease = false, string? digest = "sha256:" + Sha095, string host = "https://github.com/optiscaler/OptiScaler/releases/download/v0.9.5/",
		string name = "Optiscaler_0.9.5-final.20261116.7z", long size = 70418897) =>
		"{\"tag_name\":\"" + tag + "\",\"draft\":false,\"prerelease\":" + (prerelease ? "true" : "false") + ",\"assets\":[" +
		"{\"name\":\"" + name + "\",\"browser_download_url\":\"" + host + name + "\",\"size\":" + size + (digest is null ? "" : ",\"digest\":\"" + digest + "\"") + "}," +
		"{\"name\":\"README.md\",\"browser_download_url\":\"" + host + "README.md\",\"size\":10}]}";

	internal static void Run(Action<bool, string> check)
	{
		OptiRelease release = OptiScalerSource.ParseRelease(Release())!;
		check(release.Tag == "v0.9.5" && release.Assets.Count == 2, "Release: GitHub's answer parsed");
		OptiAsset asset = OptiScalerSource.PickAsset(release)!;
		check(asset.Name == "Optiscaler_0.9.5-final.20261116.7z", "Release: the OptiScaler archive is picked, not the readme");
		check(OptiScalerSource.PickAsset(OptiScalerSource.ParseRelease(Release(prerelease: true))!) is null, "Release: a prerelease is never offered");
		check(OptiScalerSource.PickAsset(OptiScalerSource.ParseRelease(Release(host: "https://evil.example/optiscaler/"))!) is null, "Release: only GitHub's download host for optiscaler/OptiScaler");
		check(OptiScalerSource.PickAsset(OptiScalerSource.ParseRelease(Release(host: "https://github.com/someone/OptiScaler/releases/download/v0.9.5/"))!) is null, "Release: another repository's asset is refused");
		check(OptiScalerSource.PickAsset(OptiScalerSource.ParseRelease(Release(size: 900L * 1024 * 1024))!) is null, "Release: an implausibly large archive is refused");
		check(OptiScalerSource.ParseRelease("{\"tag_name\":\"v1\",\"draft\":true}") is null && OptiScalerSource.ParseRelease("not json") is null, "Release: drafts and garbage answer nothing");
		check(OptiScalerSource.Version("v0.9.5") == "0.9.5" && OptiScalerSource.Version("nightly") is null, "Release: the version from the tag");
		check(OptiScalerSource.Newer("v0.9.6", "0.9.5") && !OptiScalerSource.Newer("v0.9.5", "0.9.5") && !OptiScalerSource.Newer("v0.9.4", "0.9.5") && OptiScalerSource.Newer("v0.10.0", "0.9.5"), "Release: newer compares numerically");

		OptiVerdict ok = OptiScalerSource.Verify(asset, null, Sha095);
		check(ok.Ok && ok.How == "github-digest+core-known", "Verify: GitHub's digest and Core's known hash agree with the download");
		check(OptiScalerSource.Verify(asset, null, new string('0', 64)) is { Ok: false, Refused: "hash-mismatch" }, "Verify: a download that does not match is refused");
		OptiAsset other = asset with { Name = "Optiscaler_0.9.6.7z", Digest = null };
		check(OptiScalerSource.Verify(other, null, Sha095) is { Ok: false, Refused: "no-published-hash" }, "Verify: no published hash at all is refused (never an unverified DLL)");
		check(OptiScalerSource.Verify(other with { Digest = "sha256:" + new string('a', 64) }, null, new string('a', 64)).Ok, "Verify: GitHub's digest alone is enough for a new release");
		check(OptiScalerSource.Verify(asset with { Digest = "sha256:" + new string('b', 64) }, null, new string('b', 64)) is { Ok: false, Refused: "hash-conflict" }, "Verify: GitHub and Core's table disagreeing is refused");
		check(OptiScalerSource.Verify(other, new string('c', 64), new string('c', 64)) is { Ok: true, How: "project-checksum" }, "Verify: the project's own checksum file counts");
		check(OptiScalerSource.GitHubSha256("sha256:xyz") is null && OptiScalerSource.GitHubSha256("md5:" + new string('a', 64)) is null, "Verify: only a well-formed sha256 digest is read");
		check(OptiScalerSource.ChecksumFor(new string('d', 64) + "  Optiscaler_0.9.6.7z\r\n" + new string('e', 64) + "  other.zip", "Optiscaler_0.9.6.7z", false) == new string('d', 64), "Verify: a SHA256SUMS line for the archive");
		check(OptiScalerSource.ChecksumFor(new string('f', 64), "Optiscaler_0.9.6.7z", false) is null && OptiScalerSource.ChecksumFor(new string('f', 64), "Optiscaler_0.9.6.7z", true) == new string('f', 64), "Verify: a lone hash only in a per-asset file");
	}
}
