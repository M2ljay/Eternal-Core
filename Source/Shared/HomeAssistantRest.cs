using System;
using System.IO;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Text;
using System.Threading;
using System.Threading.Tasks;

namespace Playhub.Shared;

// Eternal Core 3.5.4, the Home pane (docs/eternal/CORE-UI.md "3.5.4 Home pane"): Home Assistant's REST API for the agent,
// with Jarvis's address and long-lived token. GET /api/states, GET /api/states/<id>, POST /api/services/<domain>/<service>
// and POST /api/template (the room map). Every call has its own deadline and fails soft: a reply with an error code
// ("unreachable", "timeout", "token-refused", "not-found", "refused", "too-large"), never an exception. The token goes
// only into the Authorization header; bodies are never logged or kept.
public sealed record HomeRestReply(int Status, string? Body, string? Error);

public sealed class HomeAssistantRest : IDisposable
{
	// /api/states lists every entity; a large house is a few megabytes at most.
	public const int MaxStates = 8 * 1024 * 1024;
	private const int MaxSmall = 512 * 1024;
	private readonly HttpClient _http;

	public HomeAssistantRest(HttpMessageHandler? handler = null)
	{
		_http = handler is null ? new HttpClient() : new HttpClient(handler, disposeHandler: false);
		_http.Timeout = Timeout.InfiniteTimeSpan; // each call has its own deadline
	}

	public void Dispose() => _http.Dispose();

	public Task<HomeRestReply> StatesAsync(string baseUrl, string token, TimeSpan timeout, CancellationToken cancellation = default) =>
		SendAsync(HttpMethod.Get, baseUrl + "/api/states", token, null, MaxStates, timeout, cancellation);

	public Task<HomeRestReply> StateAsync(string baseUrl, string token, string entityId, TimeSpan timeout, CancellationToken cancellation = default) =>
		SendAsync(HttpMethod.Get, baseUrl + "/api/states/" + Uri.EscapeDataString(entityId), token, null, MaxSmall, timeout, cancellation);

	public Task<HomeRestReply> CallServiceAsync(string baseUrl, string token, HomeServiceCall call, TimeSpan timeout, CancellationToken cancellation = default) =>
		SendAsync(HttpMethod.Post, baseUrl + "/api/services/" + Uri.EscapeDataString(call.Domain) + "/" + Uri.EscapeDataString(call.Service), token, call.Body, MaxSmall, timeout, cancellation);

	public Task<HomeRestReply> TemplateAsync(string baseUrl, string token, string body, TimeSpan timeout, CancellationToken cancellation = default) =>
		SendAsync(HttpMethod.Post, baseUrl + "/api/template", token, body, MaxSmall, timeout, cancellation);

	private async Task<HomeRestReply> SendAsync(HttpMethod method, string url, string token, string? body, int maximum, TimeSpan timeout, CancellationToken cancellation)
	{
		using var limit = CancellationTokenSource.CreateLinkedTokenSource(cancellation);
		limit.CancelAfter(timeout);
		try
		{
			using var request = new HttpRequestMessage(method, url);
			request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
			if (body is not null) request.Content = new StringContent(body, Encoding.UTF8, "application/json");
			using HttpResponseMessage response = await _http.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, limit.Token).ConfigureAwait(false);
			int status = (int)response.StatusCode;
			if (status is 401 or 403) return new HomeRestReply(status, null, "token-refused");
			if (status == 404) return new HomeRestReply(status, null, "not-found");
			if (status is < 200 or > 299) return new HomeRestReply(status, null, "refused");
			byte[]? bytes = await ReadCappedAsync(response, maximum, limit.Token).ConfigureAwait(false);
			return bytes is null ? new HomeRestReply(status, null, "too-large") : new HomeRestReply(status, Encoding.UTF8.GetString(bytes), null);
		}
		catch (OperationCanceledException) when (!cancellation.IsCancellationRequested) { return new HomeRestReply(0, null, "timeout"); }
		catch (OperationCanceledException) { return new HomeRestReply(0, null, "cancelled"); }
		catch (HttpRequestException) { return new HomeRestReply(0, null, "unreachable"); }
		catch (IOException) { return new HomeRestReply(0, null, "unreachable"); }
		catch (InvalidOperationException) { return new HomeRestReply(0, null, "unreachable"); }
		catch (UriFormatException) { return new HomeRestReply(0, null, "unreachable"); }
	}

	private static async Task<byte[]?> ReadCappedAsync(HttpResponseMessage response, int maximum, CancellationToken cancellation)
	{
		await using Stream stream = await response.Content.ReadAsStreamAsync(cancellation).ConfigureAwait(false);
		var buffer = new MemoryStream();
		var chunk = new byte[16384];
		while (true)
		{
			int read = await stream.ReadAsync(chunk, cancellation).ConfigureAwait(false);
			if (read == 0) return buffer.ToArray();
			if (buffer.Length + read > maximum) return null;
			buffer.Write(chunk, 0, read);
		}
	}
}
