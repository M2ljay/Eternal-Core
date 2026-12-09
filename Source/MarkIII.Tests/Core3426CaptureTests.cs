using System;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using GamingMode.Services;

// Eternal Core 3.4.26 (AR1): Core's screenshot outside games. Where the file goes and what it is called, the game gate
// before and after the capture, the capture call (a fake capture), the safe folder, the CDP target and requests, and the
// agent route's token check and gate (source text: AgentHost and MarkIIIHost are Windows-only).
static class Core3426CaptureTests
{
	internal static async Task Run(Action<bool, string> Check)
	{
		Names(Check);
		await Gate(Check);
		await Saves(Check);
		Cdp(Check);
		Sources(Check);
	}

	static byte[] Png(int width, int height)
	{
		var data = new byte[64];
		new byte[] { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 13, (byte)'I', (byte)'H', (byte)'D', (byte)'R' }.CopyTo(data, 0);
		data[16] = (byte)(width >> 24); data[17] = (byte)(width >> 16); data[18] = (byte)(width >> 8); data[19] = (byte)width;
		data[20] = (byte)(height >> 24); data[21] = (byte)(height >> 16); data[22] = (byte)(height >> 8); data[23] = (byte)height;
		return data;
	}

	static void Names(Action<bool, string> Check)
	{
		string pictures = Path.Combine(Path.GetTempPath(), "Pictures");
		Check(CoreScreenshot.Folder(pictures, "/home/u") == Path.Combine(pictures, "Core Screenshots"), "capture: the Pictures folder's Core Screenshots");
		Check(CoreScreenshot.Folder("", "/home/u") == Path.Combine("/home/u", "Pictures", "Core Screenshots"), "capture: else the profile's Pictures");
		Check(CoreScreenshot.Folder(null, null) is null && CoreScreenshot.Folder("relative", "also") is null, "capture: no rooted folder, none");
		var at = new DateTime(2026, 12, 9, 0, 14, 5);
		Check(CoreScreenshot.FileName(at) == "Core 2026-12-09 00-14-05.png", "capture: Core <yyyy-MM-dd HH-mm-ss>.png");
		Check(CoreScreenshot.FileName(at, 2) == "Core 2026-12-09 00-14-05 (2).png", "capture: a second shot in the same second");
		string first = Path.Combine("F", "Core 2026-12-09 00-14-05.png");
		Check(CoreScreenshot.NextPath("F", at, path => path == first) == Path.Combine("F", "Core 2026-12-09 00-14-05 (2).png"), "capture: never over an existing file");
		Check(CoreScreenshot.NextPath("F", at, _ => true) is null, "capture: gives up rather than overwrite");
		Check(CoreScreenshot.PngSize(Png(3840, 2160)) == (3840, 2160), "capture: the PNG's size from IHDR");
		Check(CoreScreenshot.PngSize(new byte[] { 0xFF, 0xD8, 0xFF, 0 }) == (0, 0) && CoreScreenshot.PngSize(Png(0, 10)) == (0, 0) && CoreScreenshot.PngSize(null) == (0, 0),
			"capture: anything else is not a picture");
	}

	static async Task Gate(Action<bool, string> Check)
	{
		int captures = 0;
		Task<CoreScreenshotShot?> Fake(CancellationToken _) { captures++; return Task.FromResult<CoreScreenshotShot?>(new CoreScreenshotShot(Png(8, 8), null)); }
		string folder = Path.Combine(Path.GetTempPath(), "core3426-" + Guid.NewGuid().ToString("N"), "Core Screenshots");
		var result = await CoreScreenshot.TakeAsync(() => true, Fake, folder, () => DateTime.Now, CancellationToken.None);
		Check(!result.Ok && result.Reason == "gameRunning" && captures == 0, "capture: a game running, nothing is captured (Steam's own capture)");
		Check(!Directory.Exists(Path.GetDirectoryName(folder)!), "capture: and nothing is written");
		int asks = 0;
		result = await CoreScreenshot.TakeAsync(() => ++asks > 1, Fake, folder, () => DateTime.Now, CancellationToken.None);
		Check(!result.Ok && result.Reason == "gameRunning" && captures == 1, "capture: a game that started during the capture, the picture is dropped");
		result = await CoreScreenshot.TakeAsync(() => false, _ => throw new InvalidOperationException("no page"), folder, () => DateTime.Now, CancellationToken.None);
		Check(!result.Ok && result.Reason == "noCapture", "capture: a failed capture is a reason, never a throw");
		result = await CoreScreenshot.TakeAsync(() => false, _ => Task.FromResult<CoreScreenshotShot?>(new CoreScreenshotShot(Encoding.ASCII.GetBytes("not a png at all, really"), null)), folder, () => DateTime.Now, CancellationToken.None);
		Check(!result.Ok && result.Reason == "notPng", "capture: only a PNG is kept");
	}

	static async Task Saves(Action<bool, string> Check)
	{
		string root = Path.Combine(Path.GetTempPath(), "core3426-" + Guid.NewGuid().ToString("N"));
		string folder = Path.Combine(root, "Core Screenshots");
		try
		{
			var at = new DateTime(2026, 12, 9, 0, 14, 5);
			byte[] thumb = { 0xFF, 0xD8, 0xFF, 0xE0, 1, 2, 3 };
			var result = await CoreScreenshot.TakeAsync(() => false, _ => Task.FromResult<CoreScreenshotShot?>(new CoreScreenshotShot(Png(3840, 2160), thumb)), folder, () => at, CancellationToken.None);
			Check(!result.Ok && result.Reason == "folder", "capture: no Pictures folder, nothing is created above it");
			Directory.CreateDirectory(root);
			result = await CoreScreenshot.TakeAsync(() => false, _ => Task.FromResult<CoreScreenshotShot?>(new CoreScreenshotShot(Png(3840, 2160), thumb)), folder, () => at, CancellationToken.None);
			string expected = Path.Combine(folder, "Core 2026-12-09 00-14-05.png");
			Check(result.Ok && result.Path == expected && File.Exists(expected), "capture: saved as Core Screenshots\\Core <stamp>.png");
			Check(result.Width == 3840 && result.Height == 2160 && File.ReadAllBytes(expected).SequenceEqual(Png(3840, 2160)), "capture: the PNG as captured, full size");
			Check(result.Thumb == Convert.ToBase64String(thumb), "capture: the toast's thumbnail rides on the answer");
			Check(!Directory.EnumerateFiles(folder, "*.tmp").Any(), "capture: no temporary file left");
			result = await CoreScreenshot.TakeAsync(() => false, _ => Task.FromResult<CoreScreenshotShot?>(new CoreScreenshotShot(Png(8, 8), new byte[200 * 1024])), folder, () => at, CancellationToken.None);
			Check(result.Ok && result.Name == "Core 2026-12-09 00-14-05 (2).png" && result.Thumb is null, "capture: same second, (2); an oversized or non-JPEG thumbnail is dropped");
			string blocked = Path.Combine(root, "Blocked");
			File.WriteAllText(Path.Combine(root, "Core Screenshots-file"), "");
			Check(!CoreScreenshot.EnsureFolder(Path.Combine(root, "Core Screenshots-file")), "capture: a file where the folder should be is refused");
			Check(CoreScreenshot.EnsureFolder(blocked) && Directory.Exists(blocked), "capture: the last folder is created");
			Check(!CoreScreenshot.EnsureFolder(Path.Combine(root, "missing", "Core Screenshots")), "capture: only the last folder, never its parents");
		}
		finally { try { Directory.Delete(root, true); } catch (Exception) { } }
	}

	static void Cdp(Action<bool, string> Check)
	{
		string json = "[{\"title\":\"SharedJSContext\",\"url\":\"https://steamloopback.host/index.html\",\"webSocketDebuggerUrl\":\"ws://127.0.0.1:8080/devtools/page/A\"},"
			+ "{\"title\":\"QuickAccess\",\"url\":\"https://steamloopback.host/routes/?browserType=3&browserviewpopup=1\",\"webSocketDebuggerUrl\":\"ws://127.0.0.1:8080/devtools/page/B\"},"
			+ "{\"title\":\"Steam Big Picture Mode\",\"url\":\"https://steamloopback.host/routes/library\",\"webSocketDebuggerUrl\":\"ws://127.0.0.1:8080/devtools/page/C\"}]";
		var target = CoreScreenshotCdp.PickTarget(CoreScreenshotCdp.ParseTargets(json));
		Check(target?.WebSocketDebuggerUrl == "ws://127.0.0.1:8080/devtools/page/C", "cdp: Big Picture's page, never a popup or the shared context");
		var remote = CoreScreenshotCdp.ParseTargets("[{\"title\":\"Steam Big Picture Mode\",\"url\":\"\",\"webSocketDebuggerUrl\":\"ws://10.0.0.5:8080/devtools/page/C\"}]");
		Check(CoreScreenshotCdp.PickTarget(remote) is null, "cdp: only a loopback debugger");
		using (JsonDocument full = JsonDocument.Parse(CoreScreenshotCdp.FullRequest(1)))
		{
			JsonElement p = full.RootElement.GetProperty("params");
			Check(full.RootElement.GetProperty("method").GetString() == "Page.captureScreenshot" && p.GetProperty("format").GetString() == "png"
				&& p.GetProperty("fromSurface").GetBoolean() && !p.TryGetProperty("clip", out _), "cdp: a full-size PNG from the surface (no clip, no scale)");
		}
		using (JsonDocument small = JsonDocument.Parse(CoreScreenshotCdp.ThumbRequest(3, 1280, 720)))
		{
			JsonElement clip = small.RootElement.GetProperty("params").GetProperty("clip");
			Check(Math.Abs(clip.GetProperty("scale").GetDouble() * 1280 - CoreScreenshotCdp.ThumbWidth) < 0.001 && clip.GetProperty("height").GetDouble() == 720,
				"cdp: the thumbnail is the same view at 320 px wide");
		}
		using (JsonDocument metrics = JsonDocument.Parse("{\"cssLayoutViewport\":{\"clientWidth\":1280,\"clientHeight\":720},\"layoutViewport\":{\"clientWidth\":3840,\"clientHeight\":2160}}"))
			Check(CoreScreenshotCdp.Viewport(metrics.RootElement) == (1280, 720), "cdp: the CSS viewport for the thumbnail");
		using (JsonDocument none = JsonDocument.Parse("{}"))
			Check(CoreScreenshotCdp.Viewport(none.RootElement) == (0, 0), "cdp: no metrics, no thumbnail");
	}

	static void Sources(Action<bool, string> Check)
	{
		string services = Path.Combine("..", "GamingModeAgent", "GamingMode.Services");
		string host = File.ReadAllText(Path.Combine(services, "AgentHost.cs"));
		int route = host.IndexOf("app.MapPost(\"/capture/screenshot\"", StringComparison.Ordinal);
		Check(route > 0 && host.IndexOf("IsAuthorized", route, StringComparison.Ordinal) - route < 300, "capture: the route is token-checked");
		Check(host.IndexOf("markIII.TakeCoreScreenshotAsync()", route, StringComparison.Ordinal) - route < 600, "capture: the route takes Core's screenshot");
		string capture = File.ReadAllText(Path.Combine(services, "MarkIIIHost.Capture.cs"));
		int take = capture.IndexOf("TakeCoreScreenshotAsync()", StringComparison.Ordinal);
		Check(take > 0 && capture.IndexOf("if (GameRunning()) return new(false, \"gameRunning\")", take, StringComparison.Ordinal) > take, "capture: the agent refuses while a game runs");
		Check(capture.Contains("CoreScreenshot.TakeAsync(GameRunning,") && capture.Contains("CoreScreenshotCdp.CaptureAsync("), "capture: the gate is checked again around the CDP capture");
		Check(!capture.Contains("Thumb}") && !capture.Contains("Convert.ToBase64String"), "capture: the log never carries the picture");
	}
}
