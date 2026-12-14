// Eternal Core 3.5.4, Core game settings (docs/eternal/GAME-SETTINGS.md): OptiScaler per game (the release and its
// verification, the anti-cheat refusal, install, backup and restore on temporary folders, the INI rows) and the agent's
// wiring read from its sources. Linux: dotnet run -c Release -p:NuGetAudit=false.
using GamingMode.Services;

int passed = 0;
void Check(bool condition, string name)
{
	if (!condition) throw new Exception("FAIL " + name);
	passed++;
	Console.WriteLine("PASS " + name);
}

ReleaseTests.Run(Check);
AntiCheatTests.Run(Check);
PlanTests.Run(Check);
IniTests.Run(Check);
FilesTests.Run(Check);
WiringTests.Run(Check);
Console.WriteLine($"ALL PASS ({passed} checks)");
return 0;
