using GamingMode.Services;

// 3. Boot into Core: the view, what the switch writes, and the shell never written from Settings > Core.
static class BootTests
{
	internal static void Run(Action<bool, string> Check)
	{
		const string coreShell = "\"C:\\Users\\Vonn\\AppData\\Local\\GamingMode\\GamingMode.exe\" shell";
		Check(BootIntoCorePolicy.ShellIsCore(coreShell) && !BootIntoCorePolicy.ShellIsCore(null) && !BootIntoCorePolicy.ShellIsCore("explorer.exe"), "shell: Core's own sign-in shell entry recognised");
		Check(BootIntoCorePolicy.View(false, null) == new BootView(false, "off") && BootIntoCorePolicy.View(true, null) == new BootView(true, "startup")
			&& BootIntoCorePolicy.View(true, coreShell) == new BootView(true, "shell"), "view: off, on through the startup entry, on as an older setup's shell");
		Check(BootIntoCorePolicy.Plan(false, null, true) == new BootChange(true, true, true, false), "on: Gaming Mode at sign-in, the Windows shell kept");
		Check(BootIntoCorePolicy.Plan(true, coreShell, true) == new BootChange(false, true, false, false) && BootIntoCorePolicy.Plan(true, null, true).Changed == false,
			"on when already on: nothing changes (today's startup stays as it is)");
		Check(BootIntoCorePolicy.Plan(true, coreShell, false) == new BootChange(true, false, false, true) && BootIntoCorePolicy.Plan(true, null, false) == new BootChange(true, false, false, false),
			"off: the desktop at sign-in; Core's own shell entry removed only if it is there");
		Check(BootIntoCorePolicy.Plan(false, null, false).Changed == false, "off when off: nothing");
		Check(!BootIntoCorePolicy.WriteShellAtBoot(true, true) && BootIntoCorePolicy.WriteShellAtBoot(true, false) && BootIntoCorePolicy.WriteShellAtBoot(false, true),
			"sign-in: the shell is left alone when the setting was turned on from Settings > Core");
	}
}
