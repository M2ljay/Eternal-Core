using System;
using System.Net.Http;
using System.Net.Sockets;
using System.Threading;
using System.Threading.Tasks;

namespace GamingMode.Services;

// Eternal Core 3.4.10 (docs/eternal/CLOCK.md): the two network reads behind the PC clock row, no rights needed. SNTP to
// time.windows.com (one UDP packet, 3 seconds at most), else the Date header of a HEAD request to api.github.com (8 seconds
// at most). Every decision is in PcClock.cs.
internal static class PcClockProbe
{
	private static readonly HttpClient Http = CreateHttp();

	private static HttpClient CreateHttp()
	{
		var client = new HttpClient { Timeout = TimeSpan.FromSeconds(8) };
		client.DefaultRequestHeaders.UserAgent.ParseAdd("Core-clock-check");
		return client;
	}

	internal static async Task<ClockReading> MeasureAsync(CancellationToken cancellation)
	{
		string? error = null;
		try
		{
			using var udp = new UdpClient(AddressFamily.InterNetwork);
			using var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancellation);
			timeout.CancelAfter(TimeSpan.FromSeconds(3));
			udp.Connect(Sntp.Server, Sntp.Port);
			for (int attempt = 0; attempt < 2; attempt++)
			{
				byte[] request = Sntp.Request(DateTimeOffset.UtcNow);
				await udp.SendAsync(request, timeout.Token).ConfigureAwait(false);
				UdpReceiveResult reply = await udp.ReceiveAsync(timeout.Token).ConfigureAwait(false);
				if (Sntp.Offset(reply.Buffer, request, DateTimeOffset.UtcNow) is { } offset) return new ClockReading(DateTimeOffset.Now, offset, "sntp", null);
			}
			error = "sntp-bad-reply";
		}
		catch (Exception failure) when (failure is SocketException or OperationCanceledException or ObjectDisposedException) { error = "sntp-unreachable"; }
		try
		{
			using var request = new HttpRequestMessage(HttpMethod.Head, "https://api.github.com/");
			DateTimeOffset sent = DateTimeOffset.UtcNow;
			using HttpResponseMessage response = await Http.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, cancellation).ConfigureAwait(false);
			DateTimeOffset received = DateTimeOffset.UtcNow;
			string? date = response.Headers.Date?.ToString("r", System.Globalization.CultureInfo.InvariantCulture);
			if (HttpDateClock.Offset(date, sent, received) is { } offset) return new ClockReading(DateTimeOffset.Now, offset, "https", null);
			error += "; https-no-date";
		}
		catch (Exception failure) when (failure is HttpRequestException or OperationCanceledException or InvalidOperationException) { error += "; https-unreachable"; }
		return new ClockReading(DateTimeOffset.Now, null, "none", error);
	}
}
