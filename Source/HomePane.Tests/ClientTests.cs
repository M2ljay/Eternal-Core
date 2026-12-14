using System.Net;
using System.Text;
using Playhub.Shared;

// A fake Home Assistant: answers by method and path, records what it was sent (the token is checked, never printed).
sealed class FakeHomeAssistant : HttpMessageHandler
{
	public readonly List<(string Method, string Path, string? Auth, string? Body)> Seen = new();
	public Func<HttpRequestMessage, string?, HttpResponseMessage>? Answer;
	protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
	{
		string? body = request.Content is null ? null : await request.Content.ReadAsStringAsync(cancellationToken);
		Seen.Add((request.Method.Method, request.RequestUri!.AbsolutePath, request.Headers.Authorization?.ToString(), body));
		return Answer!(request, body);
	}
	public static HttpResponseMessage Json(HttpStatusCode status, string body) => new(status) { Content = new StringContent(body, Encoding.UTF8, "application/json") };
}

sealed class ThrowingHandler : HttpMessageHandler
{
	private readonly Exception _error;
	public ThrowingHandler(Exception error) => _error = error;
	protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) => Task.FromException<HttpResponseMessage>(_error);
}

sealed class SlowHandler : HttpMessageHandler
{
	protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
	{
		await Task.Delay(TimeSpan.FromSeconds(30), cancellationToken);
		return new HttpResponseMessage(HttpStatusCode.OK);
	}
}

static class ClientTests
{
	private const string Url = "http://serverv3:8123", Token = "test-token-not-real";

	internal static async Task Run(Action<bool, string> check)
	{
		var ha = new FakeHomeAssistant();
		ha.Answer = (request, body) => request.RequestUri!.AbsolutePath switch
		{
			"/api/states" => FakeHomeAssistant.Json(HttpStatusCode.OK, Fixtures.Read("states.json")),
			"/api/states/light.hall" => FakeHomeAssistant.Json(HttpStatusCode.OK, "{\"entity_id\":\"light.hall\",\"state\":\"off\",\"attributes\":{\"supported_color_modes\":[\"onoff\"]}}"),
			"/api/services/light/turn_on" => FakeHomeAssistant.Json(HttpStatusCode.OK, Fixtures.Read("service-light-on.json")),
			"/api/template" => FakeHomeAssistant.Json(HttpStatusCode.OK, Fixtures.Read("areas.json")),
			_ => FakeHomeAssistant.Json(HttpStatusCode.NotFound, "{\"message\":\"Entity not found.\"}"),
		};
		using var rest = new HomeAssistantRest(ha);
		HomeRestReply states = await rest.StatesAsync(Url, Token, TimeSpan.FromSeconds(5));
		check(states.Error is null && HomeStates.ParseAll(states.Body)!.Count == 19, "client: GET /api/states");
		check(ha.Seen[0] is { Method: "GET", Path: "/api/states" } && ha.Seen[0].Auth == "Bearer " + Token, "client: the token only in the Authorization header");

		HomeRestReply one = await rest.StateAsync(Url, Token, "light.hall", TimeSpan.FromSeconds(5));
		HomeServiceDecision decision = HomeServices.Decide(HomeStates.ParseOne(one.Body), "toggle", null);
		HomeRestReply called = await rest.CallServiceAsync(Url, Token, decision.Call!, TimeSpan.FromSeconds(5));
		check(ha.Seen[^1] is { Method: "POST", Path: "/api/services/light/turn_on" } && ha.Seen[^1].Body == "{\"entity_id\":\"light.hall\"}", "client: POST /api/services/light/turn_on with the entity");
		check(HomeServices.Changed(called.Body, "light.hall") is { On: true }, "client: the call's answer read back");

		HomeRestReply areas = await rest.TemplateAsync(Url, Token, HomeAreas.RequestBody(), TimeSpan.FromSeconds(5));
		check(ha.Seen[^1].Path == "/api/template" && ha.Seen[^1].Body!.Contains("area_name") && HomeAreas.Parse(areas.Body)!.Count == 4, "client: rooms through POST /api/template");

		check((await rest.StateAsync(Url, Token, "light.gone", TimeSpan.FromSeconds(5))).Error == "not-found", "client: 404 is not-found");

		ha.Answer = (_, _) => FakeHomeAssistant.Json(HttpStatusCode.Unauthorized, "401: Unauthorized");
		check((await rest.StatesAsync(Url, Token, TimeSpan.FromSeconds(5))).Error == "token-refused", "client: 401 is token-refused");
		ha.Answer = (_, _) => FakeHomeAssistant.Json(HttpStatusCode.Forbidden, "");
		check((await rest.StatesAsync(Url, Token, TimeSpan.FromSeconds(5))).Error == "token-refused", "client: 403 is token-refused");
		ha.Answer = (_, _) => FakeHomeAssistant.Json(HttpStatusCode.BadGateway, "<html>bad gateway</html>");
		HomeRestReply proxy = await rest.StatesAsync(Url, Token, TimeSpan.FromSeconds(5));
		check(proxy.Error == "refused" && proxy.Body is null, "client: a proxy's error page is refused, its body dropped");
		ha.Answer = (_, _) => FakeHomeAssistant.Json(HttpStatusCode.OK, "<html>login</html>");
		HomeRestReply html = await rest.StatesAsync(Url, Token, TimeSpan.FromSeconds(5));
		check(html.Error is null && HomeStates.ParseAll(html.Body) is null, "client: a 200 that is not Home Assistant reads as unreadable (the agent says unreachable)");
		ha.Answer = (_, _) => FakeHomeAssistant.Json(HttpStatusCode.OK, "[" + string.Join(",", Enumerable.Repeat("\"" + new string('x', 1000) + "\"", 9000)) + "]");
		check((await rest.StatesAsync(Url, Token, TimeSpan.FromSeconds(5))).Error == "too-large", "client: an answer over 8 MB is refused");

		using (var down = new HomeAssistantRest(new ThrowingHandler(new HttpRequestException("refused"))))
			check((await down.StatesAsync(Url, Token, TimeSpan.FromSeconds(5))).Error == "unreachable", "client: a closed port is unreachable");
		using (var slow = new HomeAssistantRest(new SlowHandler()))
			check((await slow.StatesAsync(Url, Token, TimeSpan.FromMilliseconds(200))).Error == "timeout", "client: a server that never answers times out");
		using (var cancelled = new HomeAssistantRest(new SlowHandler()))
		{
			using var stop = new CancellationTokenSource(100);
			check((await cancelled.StatesAsync(Url, Token, TimeSpan.FromSeconds(10), stop.Token)).Error == "cancelled", "client: cancelled");
		}
		using (var real = new HomeAssistantRest())
			check((await real.StatesAsync("http://127.0.0.1:1", Token, TimeSpan.FromSeconds(3))).Error is "unreachable" or "timeout", "client: nothing listening on the port (real socket)");
		check(Fixtures.Source("Shared", "HomeAssistantRest.cs").Contains("AuthenticationHeaderValue(\"Bearer\", token)"), "client: Bearer token header in the source");
	}
}
