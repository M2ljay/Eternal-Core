using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net.Http;
using System.Net.WebSockets;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;

namespace GamingMode.Services;

// Eternal Core 3.4.26 (AR1): Big Picture's page as a full-resolution PNG, read through Steam's DevTools port (the one
// Decky turns on, 127.0.0.1:8080), plus a 320 px JPEG for the "Screenshot saved" toast. Page.captureScreenshot with
// fromSurface reads Chromium's own composited frame in sRGB, before Windows' HDR composition, so the picture keeps the
// colours Core draws (the GDI copy the UI Tour uses, DiagnosticScreenshot.cs, is taken after Windows' HDR composition
// and can come out lifted while HDR art is on screen). It sees only Big Picture's page: Core's own windows (the toast
// window, the notice overlay) and any desktop window are not in it, which is fine outside games, where Big Picture is
// the whole screen. Platform-neutral (HttpClient and ClientWebSocket only); the target choice and the requests are
// tested in MarkIII.Tests.
internal static class CoreScreenshotCdp
{
	internal const string DevToolsList = "http://127.0.0.1:8080/json";
	internal const int ThumbWidth = 320;
	private const int MaxMessageBytes = 96 * 1024 * 1024;

	internal sealed record Target(string Title, string Url, string WebSocketDebuggerUrl);

	// Big Picture's page: its title, else Steam's gamepad UI browser (browserType=3) that is not a popup. Only a loopback
	// debugger address is accepted.
	internal static Target? PickTarget(IEnumerable<Target>? targets) => targets?.FirstOrDefault(item =>
		(item.Title.Contains("Big Picture", StringComparison.OrdinalIgnoreCase)
			|| (item.Url.Contains("browserType=3", StringComparison.OrdinalIgnoreCase)
				&& !item.Url.Contains("browserviewpopup", StringComparison.OrdinalIgnoreCase)))
		&& LoopbackSocket(item.WebSocketDebuggerUrl));

	internal static bool LoopbackSocket(string? url) =>
		Uri.TryCreate(url, UriKind.Absolute, out Uri? uri) && uri.Scheme == "ws" && (uri.Host == "127.0.0.1" || uri.Host == "localhost");

	internal static List<Target> ParseTargets(string json)
	{
		var list = new List<Target>();
		using JsonDocument document = JsonDocument.Parse(json);
		if (document.RootElement.ValueKind != JsonValueKind.Array) return list;
		foreach (JsonElement item in document.RootElement.EnumerateArray())
		{
			if (item.ValueKind != JsonValueKind.Object) continue;
			string Text(string name) => item.TryGetProperty(name, out JsonElement value) && value.ValueKind == JsonValueKind.String ? value.GetString() ?? "" : "";
			list.Add(new Target(Text("title"), Text("url"), Text("webSocketDebuggerUrl")));
		}
		return list;
	}

	// The full picture: PNG (lossless), from the surface at its device pixels, nothing beyond the viewport.
	internal static byte[] FullRequest(int id) => JsonSerializer.SerializeToUtf8Bytes(new
	{
		id,
		method = "Page.captureScreenshot",
		@params = new { format = "png", fromSurface = true, captureBeyondViewport = false },
	});

	internal static byte[] MetricsRequest(int id) => JsonSerializer.SerializeToUtf8Bytes(new { id, method = "Page.getLayoutMetrics" });

	// The toast's picture: the same viewport scaled to ThumbWidth px wide, JPEG.
	internal static byte[] ThumbRequest(int id, double cssWidth, double cssHeight) => JsonSerializer.SerializeToUtf8Bytes(new
	{
		id,
		method = "Page.captureScreenshot",
		@params = new
		{
			format = "jpeg",
			quality = 72,
			fromSurface = true,
			captureBeyondViewport = false,
			clip = new { x = 0, y = 0, width = cssWidth, height = cssHeight, scale = ThumbWidth / cssWidth },
		},
	});

	// The CSS viewport from Page.getLayoutMetrics (cssLayoutViewport on current Chromium, layoutViewport on older).
	internal static (double width, double height) Viewport(JsonElement result)
	{
		foreach (string name in new[] { "cssLayoutViewport", "layoutViewport", "cssVisualViewport" })
		{
			if (!result.TryGetProperty(name, out JsonElement viewport)) continue;
			if (viewport.TryGetProperty("clientWidth", out JsonElement w) && viewport.TryGetProperty("clientHeight", out JsonElement h)
				&& w.TryGetDouble(out double width) && h.TryGetDouble(out double height) && width >= 64 && height >= 64 && width <= 16384 && height <= 16384)
				return (width, height);
		}
		return (0, 0);
	}

	internal static async Task<CoreScreenshotShot?> CaptureAsync(HttpClient http, CancellationToken cancel)
	{
		string payload = await http.GetStringAsync(DevToolsList, cancel).ConfigureAwait(false);
		Target? target = PickTarget(ParseTargets(payload));
		if (target is null) return null;
		using ClientWebSocket socket = new();
		await socket.ConnectAsync(new Uri(target.WebSocketDebuggerUrl), cancel).ConfigureAwait(false);

		// The moment the chord was pressed matters most: the full picture first.
		JsonElement? full = await RoundTripAsync(socket, 1, FullRequest(1), cancel).ConfigureAwait(false);
		byte[]? png = Data(full);
		if (png is null) return null;

		byte[]? thumb = null;
		try
		{
			JsonElement? metrics = await RoundTripAsync(socket, 2, MetricsRequest(2), cancel).ConfigureAwait(false);
			(double width, double height) = metrics is { } m ? Viewport(m) : (0, 0);
			if (width > 0)
				thumb = Data(await RoundTripAsync(socket, 3, ThumbRequest(3, width, height), cancel).ConfigureAwait(false));
		}
		catch (Exception) when (!cancel.IsCancellationRequested) { thumb = null; /* The toast then shows no picture. */ }
		try { await socket.CloseAsync(WebSocketCloseStatus.NormalClosure, "", CancellationToken.None).ConfigureAwait(false); }
		catch (Exception) { /* Steam closes it with the page. */ }
		return new CoreScreenshotShot(png, thumb);
	}

	private static byte[]? Data(JsonElement? result)
	{
		if (result is not { } value || !value.TryGetProperty("data", out JsonElement data) || data.ValueKind != JsonValueKind.String) return null;
		try { return Convert.FromBase64String(data.GetString() ?? ""); }
		catch (FormatException) { return null; }
	}

	// Sends one command and answers its "result" (events and other answers are skipped); null on an error answer.
	private static async Task<JsonElement?> RoundTripAsync(ClientWebSocket socket, int id, byte[] request, CancellationToken cancel)
	{
		await socket.SendAsync(request, WebSocketMessageType.Text, true, cancel).ConfigureAwait(false);
		byte[] buffer = new byte[256 * 1024];
		while (socket.State == WebSocketState.Open)
		{
			using MemoryStream message = new();
			WebSocketReceiveResult received;
			do
			{
				received = await socket.ReceiveAsync(buffer, cancel).ConfigureAwait(false);
				if (received.MessageType == WebSocketMessageType.Close) return null;
				if (message.Length + received.Count > MaxMessageBytes) return null;
				message.Write(buffer, 0, received.Count);
			}
			while (!received.EndOfMessage);
			using JsonDocument response = JsonDocument.Parse(message.ToArray());
			if (!response.RootElement.TryGetProperty("id", out JsonElement answered) || !answered.TryGetInt32(out int value) || value != id) continue;
			return response.RootElement.TryGetProperty("result", out JsonElement result) ? result.Clone() : null;
		}
		return null;
	}
}
