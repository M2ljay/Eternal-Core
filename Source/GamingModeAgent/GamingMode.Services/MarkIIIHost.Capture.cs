using System;
using System.Net.Http;
using System.Threading;
using System.Threading.Tasks;

namespace GamingMode.Services;

// Eternal Core 3.4.26 (AR1): Core's screenshot outside games (CoreScreenshot.cs). The route (POST /capture/screenshot,
// AgentHost.cs) is token-checked; here the game gate (a game running or anti-cheat safe mode: Steam's own capture is in
// charge, so Core never takes a second one), one shot at a time, and the log line (file name and size only).
internal sealed partial class MarkIIIHost
{
	private readonly SemaphoreSlim _captureGate = new(1, 1);
	private static readonly HttpClient CaptureHttp = new(new HttpClientHandler { UseProxy = false }) { Timeout = TimeSpan.FromSeconds(2) };

	internal async Task<CoreScreenshotResult> TakeCoreScreenshotAsync()
	{
		if (GameRunning()) return new(false, "gameRunning");
		if (!await _captureGate.WaitAsync(0).ConfigureAwait(false)) return new(false, "busy");
		try
		{
			using CancellationTokenSource timeout = new(TimeSpan.FromSeconds(10));
			string? folder = CoreScreenshot.Folder(Environment.GetFolderPath(Environment.SpecialFolder.MyPictures),
				Environment.GetFolderPath(Environment.SpecialFolder.UserProfile));
			CoreScreenshotResult result = await CoreScreenshot.TakeAsync(GameRunning, cancel => CoreScreenshotCdp.CaptureAsync(CaptureHttp, cancel),
				folder, () => DateTime.Now, timeout.Token).ConfigureAwait(false);
			_logger.Info(result.Ok ? $"Core screenshot: saved {result.Name} ({result.Width} x {result.Height})." : $"Core screenshot: not taken ({result.Reason}).");
			return result;
		}
		catch (Exception error)
		{
			_logger.Error("Core screenshot: failed.", error);
			return new(false, "failed");
		}
		finally { _captureGate.Release(); }
	}
}
