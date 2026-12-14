// Eternal Core 3.5.4, the Home pane (docs/eternal/CORE-UI.md "3.5.4 Home pane"): Home Assistant's states read safely, the
// favourites, the service each press sends, the security rule (locks, alarm panels, garage doors and covers are shown,
// never driven), rooms through the template API, the REST client against a fake Home Assistant, the answers the plugin
// reads and the agent's wiring read from its sources. No Home Assistant needed. Linux: dotnet run -c Release -p:NuGetAudit=false.
int passed = 0;
void Check(bool condition, string name)
{
	if (!condition) throw new Exception("FAIL " + name);
	passed++;
	Console.WriteLine("PASS " + name);
}

StatesTests.Run(Check);
ServiceTests.Run(Check);
ClientTests.Run(Check).GetAwaiter().GetResult();
WiringTests.Run(Check);
Console.WriteLine($"ALL PASS ({passed} checks)");
return 0;

static class Fixtures
{
	internal static string Read(string name) => File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "Fixtures", name));
	internal static string Source(params string[] parts)
	{
		string directory = AppContext.BaseDirectory;
		while (!File.Exists(Path.Combine(directory, "HomePane.Tests.csproj"))) directory = Path.GetDirectoryName(directory) ?? throw new Exception("project folder not found");
		return File.ReadAllText(Path.Combine(new[] { directory, ".." }.Concat(parts).ToArray()));
	}
}
