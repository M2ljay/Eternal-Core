namespace GamingMode.Services;

// Eternal Core 3.5.7 (docs/eternal/GAUNTLET-CONTAINMENT.md, "Containment (3.5.7)"): the Health row for Gauntlet's
// containment report (GauntletContainment.cs). Its fixes need nothing new here: after a stand-down Quick Access starts
// Core Repair's Update Decky job through the existing POST /core/repair/run?action=update-decky (one job at a time);
// "Load them again" and "Try <plugin> again" are Gauntlet's own routes, called from Quick Access (gauntletContainment.ts).
internal sealed partial class MarkIIIHost
{
	private HealthRow? ContainmentRow()
	{
		(GauntletContainmentRead read, ContainmentReport? report) = GauntletContainmentPolicy.Read(GauntletContainmentPolicy.DefaultPath());
		return GauntletContainmentPolicy.Row(read, report);
	}
}
