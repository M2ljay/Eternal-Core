// The agent's routes and settings, read from their sources (the agent builds only on Windows).
static class WiringTests
{
	internal static void Run(Action<bool, string> check)
	{
		string host = Fixtures.Source("GamingModeAgent", "GamingMode.Services", "MarkIIIHost.HomePane.cs");
		string main = Fixtures.Source("GamingModeAgent", "GamingMode.Services", "MarkIIIHost.cs");
		string project = Fixtures.Source("GamingModeAgent", "GamingMode.csproj");
		string settings = Fixtures.Source("GamingModeAgent", "GamingMode.Models", "GamingSettings.cs");
		check(main.Contains("MapHomePane(app);"), "wiring: the routes are mapped");
		foreach (string route in new[] { "\"/home/state\"", "\"/home/service\"", "\"/home/favorites\"" })
			check(host.Contains(route), $"wiring: route {route}");
		int routes = host.Split("app.Map").Length - 1, local = host.Split("if (!Local(context)) return Results.StatusCode(403);").Length - 1;
		check(routes == 3 && local == 3, "wiring: every route answers loopback only");
		check(host.Contains("JarvisSecretStore.HaToken") && host.Contains("JarvisConfig.HaUrl(gaming.JarvisHaUrl)"), "wiring: Jarvis's token and address");
		check(host.Contains("HomeServices.Decide(entity, action, value)") && host.IndexOf("StateAsync(url, token, id", StringComparison.Ordinal) < host.IndexOf("CallServiceAsync", StringComparison.Ordinal),
			"wiring: the entity is read from Home Assistant and decided before any call");
		check(!host.Contains("token}") && !host.Contains("{token") && !host.Contains("reply.Body}") && !host.Contains("entity.State}"), "wiring: logs never carry the token, a body or a state");
		check(host.Contains("HomePaneFavorites = clean") && settings.Contains("public List<string>? HomePaneFavorites"), "wiring: favourites in config.json (gaming.homePaneFavorites)");
		check(project.Contains("../Shared/HomePane.cs") && project.Contains("../Shared/HomeAssistantRest.cs"), "wiring: the agent compiles the shared files");
		check(!host.Contains("Timer") && !host.Contains("PeriodicTimer"), "wiring: nothing polls Home Assistant on its own (the plugin asks while the pane is open)");
	}
}
