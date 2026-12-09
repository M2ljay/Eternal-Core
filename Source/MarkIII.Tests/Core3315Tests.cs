using System;
using System.IO;
using System.Threading.Tasks;
using GamingMode.Services;

// Eternal Core 3.3.15: the Core UI snapshot's screenshot (DiagnosticScreenshotName.cs, DiagnosticScreenshot.cs).
static class Core3315Tests
{
	internal static async Task Run(Action<bool, string> Check)
	{
		await Task.CompletedTask;
		ScreenshotName(Check);
	}

	static void ScreenshotName(Action<bool, string> Check)
	{
		Check(DiagnosticScreenshotName.Valid("core-ui-snapshot-20261129-192630.png"), "screenshot: the snapshot's own name is accepted");
		Check(DiagnosticScreenshotName.Valid("core-ui-snapshot-20261129-192630-2.png"), "screenshot: a second capture in the same second too");
		Check(DiagnosticScreenshotName.Valid("core-ui-snapshot-ingame-20261209-233334.png"), "screenshot: 3.4.26 (AN9) the game overlay's snapshot");
		foreach (string bad in new[] { "", "core-ui-snapshot-20261129-192630.json", "core-ui-snapshot-ingame-.png", "core-ui-snapshot-other-20261209-233334.png", "../core-ui-snapshot-20261129-192630.png", "C:\\x\\core-ui-snapshot-20261129-192630.png",
			"core-ui-snapshot-2026112-192630.png", "core-ui-snapshot-20261129-192630.png.exe", "screenshot.png" })
			Check(!DiagnosticScreenshotName.Valid(bad), $"screenshot: refused name '{bad}'");
		string? path = DiagnosticScreenshotName.TargetPath("APPDATA", "core-ui-snapshot-20261129-192630.png");
		Check(path == Path.Combine("APPDATA", "GamingMode", "diagnostics", "core-ui-snapshot-20261129-192630.png"), "screenshot: only the agent's own diagnostics folder");
		Check(DiagnosticScreenshotName.TargetPath(null, "core-ui-snapshot-20261129-192630.png") is null, "screenshot: no APPDATA, no file");
		string host = File.ReadAllText(Path.Combine("..", "GamingModeAgent", "GamingMode.Services", "AgentHost.cs"));
		int route = host.IndexOf("app.MapPost(\"/diagnostics/screenshot\"", StringComparison.Ordinal);
		Check(route > 0 && host.IndexOf("IsAuthorized", route, StringComparison.Ordinal) - route < 300, "screenshot: the route is token-checked");
	}
}
