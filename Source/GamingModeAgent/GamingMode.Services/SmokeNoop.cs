using System;
using System.Threading;

namespace GamingMode.Services;

// Mark IV safety net (docs/eternal/SAFETY-NET.md): the "game" the Core check launches from Big Picture through its own
// temporary non-Steam shortcut ("GamingMode.exe smoke-noop"). It opens no window, touches no file and no setting, and
// exits on its own after Seconds, so Steam sees a game start and end and Core's return to Big Picture can be checked
// without any real game's state changing. Program.cs runs it before anything of the agent starts.
internal static class SmokeNoop
{
	internal const int Seconds = 6;

	internal static int Run()
	{
		Thread.Sleep(TimeSpan.FromSeconds(Seconds));
		return 0;
	}
}
