using System;
using System.IO;
using System.Threading.Tasks;
using GamingMode.Services;

// Eternal Core UI Tour: where a tour page's screenshot may go (DiagnosticScreenshotName.cs) and the small grey picture
// the tour compares pages by (DiagnosticScreenshotName.Thumbnail).
static class CoreUiTourTests
{
	internal static async Task Run(Action<bool, string> Check)
	{
		await Task.CompletedTask;
		TourNames(Check);
		Thumbnail(Check);
	}

	static void TourNames(Action<bool, string> Check)
	{
		Check(DiagnosticScreenshotName.ValidTourFolder("ui-tour-3.3.16-20261202-101500"), "tour: a run folder is accepted");
		Check(DiagnosticScreenshotName.ValidTourFolder("ui-tour-3.3.16-20261202-101500-2"), "tour: a second run in the same second too");
		// Mark IV safety net: the Core check keeps its screenshots the same way.
		Check(DiagnosticScreenshotName.ValidTourFolder("core-check-3.4.12-20261205-041500"), "core check: its run folder is accepted");
		Check(!DiagnosticScreenshotName.ValidTourFolder("core-check-3.4.12") && !DiagnosticScreenshotName.ValidTourFolder("core-check-x-20261205-041500")
			&& !DiagnosticScreenshotName.ValidTourFolder("other-3.4.12-20261205-041500"), "core check: nothing else is");
		foreach (string bad in new[] { "", "ui-tour-3.3.16", "../ui-tour-3.3.16-20261202-101500", "ui-tour-3.3.16-20261202-101500\\x", "ui-tour-3.3.16-20261202-101500/x",
			"ui-tour-x.y.z-20261202-101500", "core-ui-snapshot-20261129-192630", "ui-tour-3.3.16-20261202-101500." })
			Check(!DiagnosticScreenshotName.ValidTourFolder(bad), $"tour: refused folder '{bad}'");
		Check(DiagnosticScreenshotName.ValidTourFile("01-home-favorites.png"), "tour: a page file is accepted");
		Check(DiagnosticScreenshotName.ValidTourFile("112-qam-core-look.png"), "tour: three digits too");
		foreach (string bad in new[] { "", "01-home.json", "1-home.png", "01-Home.png", "01-home--x.png", "01-../x.png", "01-home.png.exe", "01-home_x.png", "home.png" })
			Check(!DiagnosticScreenshotName.ValidTourFile(bad), $"tour: refused page file '{bad}'");
		string? path = DiagnosticScreenshotName.TargetPath("APPDATA", "01-home-favorites.png", "ui-tour-3.3.16-20261202-101500");
		Check(path == Path.Combine("APPDATA", "GamingMode", "diagnostics", "ui-tour-3.3.16-20261202-101500", "01-home-favorites.png"), "tour: only inside the diagnostics folder's run folder");
		Check(DiagnosticScreenshotName.TargetPath("APPDATA", "core-ui-snapshot-20261129-192630.png", "ui-tour-3.3.16-20261202-101500") is null, "tour: a snapshot name is not a page name");
		Check(DiagnosticScreenshotName.TargetPath("APPDATA", "01-home-favorites.png", "") is null, "tour: no folder, the snapshot's rule (a page name refused)");
		Check(DiagnosticScreenshotName.TargetPath("APPDATA", "core-ui-snapshot-20261129-192630.png", null) is not null, "tour: no folder, the snapshot's name still works");
		Check(DiagnosticScreenshotName.TargetPath(null, "01-home-favorites.png", "ui-tour-3.3.16-20261202-101500") is null, "tour: no APPDATA, no file");
		string host = File.ReadAllText(Path.Combine("..", "GamingModeAgent", "GamingMode.Services", "AgentHost.cs"));
		int route = host.IndexOf("app.MapPost(\"/diagnostics/screenshot\"", StringComparison.Ordinal);
		Check(route > 0 && host.IndexOf("Query[\"folder\"]", route, StringComparison.Ordinal) > route, "tour: the screenshot route reads the run folder");
		// 3.3.17: the tour's folder said 0.0.0 (Core's version only came through Health); the agent answers it itself.
		int version = host.IndexOf("app.MapPost(\"/diagnostics/version\"", StringComparison.Ordinal);
		Check(version > 0 && host.IndexOf("IsAuthorized", version, StringComparison.Ordinal) - version < 300, "tour: the version route is token-checked");
		int end = host.IndexOf("}));", version, StringComparison.Ordinal);
		Check(end > version && host.Substring(version, end - version).Contains("version = EternalRelease.Version"), "tour: the version route answers EternalRelease.Version");
	}

	static void Thumbnail(Action<bool, string> Check)
	{
		// 128 x 72 BGRA: the left half black, the right half white; one red pixel block in the top left.
		int width = 128, height = 72, stride = width * 4;
		var pixels = new byte[stride * height];
		for (int y = 0; y < height; y++)
			for (int x = width / 2; x < width; x++)
				for (int c = 0; c < 3; c++) pixels[y * stride + x * 4 + c] = 255;
		byte[]? small = DiagnosticScreenshotName.Thumbnail(pixels, width, height, stride);
		Check(small is not null && small.Length == DiagnosticScreenshotName.ThumbWidth * DiagnosticScreenshotName.ThumbHeight, "thumb: 64 x 36 grey bytes");
		Check(small![0] == 0 && small[63] == 255 && small[35 * 64] == 0 && small[35 * 64 + 63] == 255, "thumb: black stays black, white stays white");
		Check(small[31] == 0 && small[32] == 255, "thumb: the edge stays where it was");
		var red = (byte[])pixels.Clone();
		for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) red[y * stride + x * 4 + 2] = 255;
		byte[]? tinted = DiagnosticScreenshotName.Thumbnail(red, width, height, stride);
		Check(tinted![0] > 0 && tinted[0] < 255, "thumb: luminance, not one channel");
		Check(DiagnosticScreenshotName.Thumbnail(new byte[10], width, height, stride) is null, "thumb: too few pixels, no picture");
		Check(DiagnosticScreenshotName.Thumbnail(pixels, width, height, 8) is null, "thumb: a stride shorter than a row, no picture");
		Check(DiagnosticScreenshotName.Thumbnail(null, width, height, stride) is null, "thumb: no pixels, no picture");
		// A 4K-sized frame folds without trouble (every other pixel of large blocks).
		int bw = 3840, bh = 2160;
		var big = new byte[bw * 4 * bh];
		byte[]? folded = DiagnosticScreenshotName.Thumbnail(big, bw, bh, bw * 4);
		Check(folded is not null && folded.Length == 64 * 36, "thumb: a 4K frame folds");
	}
}
