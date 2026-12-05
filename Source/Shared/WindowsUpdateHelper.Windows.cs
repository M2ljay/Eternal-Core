using System;
using System.Diagnostics;
using System.IO;
using System.Runtime.Versioning;
using System.Text;

namespace Playhub.Shared;

// The Windows half of WindowsUpdateHelper.cs. The app registers or removes the task from its elevated instance (Quiet
// Windows' machine half, which already asks for administrator rights once on the desktop); the Gaming Mode agent calls
// IsInstalled and Run, which need no administrator rights (the task's security descriptor lets this user run it).
// Every call fails soft: false, never an exception.
[SupportedOSPlatform("windows")]
internal static class WindowsUpdateHelperWindows
{
	private static string System32 => Environment.GetFolderPath(Environment.SpecialFolder.System);

	// %LOCALAPPDATA%\Playhub\WindowsUpdates\request.json: the user's own folder (identifiers stay "Playhub").
	internal static string RequestPath(string localAppData) => Path.Combine(localAppData, "Playhub", "WindowsUpdates", WindowsUpdateHelper.RequestFileName);

	internal static string StatusPath() =>
		Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.CommonApplicationData), WindowsUpdateHelper.StatusFolder, WindowsUpdateHelper.StatusFileName);

	private static int Execute(string arguments, TimeSpan timeout)
	{
		try
		{
			using var process = new Process
			{
				StartInfo = new ProcessStartInfo(Path.Combine(System32, "schtasks.exe"), arguments)
				{
					UseShellExecute = false, CreateNoWindow = true, RedirectStandardOutput = true, RedirectStandardError = true,
				}
			};
			process.Start();
			process.StandardOutput.ReadToEndAsync();
			process.StandardError.ReadToEndAsync();
			if (!process.WaitForExit((int)timeout.TotalMilliseconds)) { try { process.Kill(true); } catch { } return -1; }
			return process.ExitCode;
		}
		catch (Exception error) when (error is System.ComponentModel.Win32Exception or InvalidOperationException or IOException) { return -1; }
	}

	// Elevated (the app's "couch-harden apply"). The request folder is created for the user who asked.
	internal static bool Install(string userSid, string localAppData)
	{
		string request = RequestPath(localAppData);
		if (!WindowsUpdateHelper.IsUserSid(userSid) || !WindowsUpdateHelper.ValidRequestPath(request)) return false;
		string file = Path.Combine(Path.GetTempPath(), "core-windows-updates-" + Guid.NewGuid().ToString("N") + ".xml");
		try
		{
			Directory.CreateDirectory(Path.GetDirectoryName(request)!);
			File.WriteAllText(file, WindowsUpdateHelper.TaskXml(userSid, request, System32), new UnicodeEncoding(false, true));
			return Execute($"/Create /TN \"{WindowsUpdateHelper.TaskName}\" /XML \"{file}\" /F", TimeSpan.FromSeconds(30)) == 0;
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException or ArgumentException) { return false; }
		finally { try { File.Delete(file); } catch { } }
	}

	// Elevated.
	internal static bool Remove() => Execute($"/Delete /TN \"{WindowsUpdateHelper.TaskName}\" /F", TimeSpan.FromSeconds(30)) == 0 || !IsInstalled();

	// Not elevated.
	internal static bool IsInstalled() => Execute($"/Query /TN \"{WindowsUpdateHelper.TaskName}\"", TimeSpan.FromSeconds(15)) == 0;

	internal static bool Run() => Execute($"/Run /TN \"{WindowsUpdateHelper.TaskName}\"", TimeSpan.FromSeconds(15)) == 0;
}
