using System.IO;
using System.Text.RegularExpressions;

namespace GamingMode.Services;

// Eternal Core 3.3.15: where the Core UI snapshot's screenshot may go (DiagnosticScreenshot.cs captures it). Only a name
// of the snapshot's own form (core-ui-snapshot-YYYYMMDD-HHMMSS[-n].png) is accepted, and only in the agent's own
// %APPDATA%\GamingMode\diagnostics: no folder, no other extension, nothing a caller can point elsewhere. Pure (tests link it).
internal static class DiagnosticScreenshotName
{
	private static readonly Regex Pattern = new(@"^core-ui-snapshot-\d{8}-\d{6}(?:-\d{1,3})?\.png$", RegexOptions.CultureInvariant);

	internal static bool Valid(string? name) => !string.IsNullOrEmpty(name) && name!.Length <= 64 && Pattern.IsMatch(name);

	internal static string? TargetPath(string? appData, string? name)
	{
		if (string.IsNullOrEmpty(appData) || !Valid(name)) return null;
		return Path.Combine(appData, "GamingMode", "diagnostics", name!);
	}
}
