using System;
using System.IO;
using System.Text.RegularExpressions;

namespace GamingMode.Services;

// Eternal Core 3.3.15: where the Core UI snapshot's screenshot may go (DiagnosticScreenshot.cs captures it). Only a name
// of the snapshot's own form (core-ui-snapshot-YYYYMMDD-HHMMSS[-n].png) is accepted, and only in the agent's own
// %APPDATA%\GamingMode\diagnostics: no folder, no other extension, nothing a caller can point elsewhere. Pure (tests link it).
// 3.4.26 (AN9): also the game overlay's snapshot, core-ui-snapshot-ingame-YYYYMMDD-HHMMSS[-n].png.
internal static class DiagnosticScreenshotName
{
	private static readonly Regex Pattern = new(@"^core-ui-snapshot-(?:ingame-)?\d{8}-\d{6}(?:-\d{1,3})?\.png$", RegexOptions.CultureInvariant);

	internal static bool Valid(string? name) => !string.IsNullOrEmpty(name) && name!.Length <= 64 && Pattern.IsMatch(name);

	internal static string? TargetPath(string? appData, string? name)
	{
		if (string.IsNullOrEmpty(appData) || !Valid(name)) return null;
		return Path.Combine(appData, "GamingMode", "diagnostics", name!);
	}

	// Eternal Core (UI Tour, docs/eternal/CORE-UI.md): a tour keeps one folder per run in the same diagnostics folder,
	// ui-tour-<core version>-<yyyyMMdd-HHmmss>[-n], holding <nn>-<page key>.png per page. Both parts are checked here:
	// one folder level, no separators, no dots beyond the version's, nothing a caller can point elsewhere.
	// Mark IV safety net (docs/eternal/SAFETY-NET.md): the Core check keeps its screenshots the same way, in
	// core-check-<core version>-<yyyyMMdd-HHmmss>[-n] (quick_settings/core_check.py).
	private static readonly Regex TourFolderPattern = new(@"^(?:ui-tour|core-check)-\d{1,3}\.\d{1,3}\.\d{1,4}-\d{8}-\d{6}(?:-\d{1,3})?$", RegexOptions.CultureInvariant);
	private static readonly Regex TourFilePattern = new(@"^\d{2,3}-[a-z0-9]+(?:-[a-z0-9]+)*\.png$", RegexOptions.CultureInvariant);

	internal static bool ValidTourFolder(string? folder) => !string.IsNullOrEmpty(folder) && folder!.Length <= 48 && TourFolderPattern.IsMatch(folder);

	internal static bool ValidTourFile(string? name) => !string.IsNullOrEmpty(name) && name!.Length <= 64 && TourFilePattern.IsMatch(name);

	// With a folder: a tour page (both checked); without one: the snapshot's own name, as before.
	internal static string? TargetPath(string? appData, string? name, string? folder)
	{
		if (string.IsNullOrEmpty(folder)) return TargetPath(appData, name);
		if (string.IsNullOrEmpty(appData) || !ValidTourFolder(folder) || !ValidTourFile(name)) return null;
		return Path.Combine(appData, "GamingMode", "diagnostics", folder!, name!);
	}

	// The tour compares each page with the last tour's through a small grey picture of the screen: ThumbWidth x
	// ThumbHeight luminance bytes (0-255, Rec. 601 weights), each the mean of its block of the 32-bit BGR(A) capture.
	// Pure (MarkIII tests drive it with made-up pixels); null when the pixels do not fit the size given.
	internal const int ThumbWidth = 64, ThumbHeight = 36;

	internal static byte[]? Thumbnail(byte[]? bgra, int width, int height, int stride, int outWidth = ThumbWidth, int outHeight = ThumbHeight)
	{
		if (bgra is null || width <= 0 || height <= 0 || outWidth <= 0 || outHeight <= 0 || stride < width * 4) return null;
		if ((long)stride * (height - 1) + (long)width * 4 > bgra.LongLength) return null;
		var output = new byte[outWidth * outHeight];
		for (int ty = 0; ty < outHeight; ty++)
		{
			int y0 = (int)((long)ty * height / outHeight), y1 = Math.Max(y0 + 1, (int)((long)(ty + 1) * height / outHeight));
			for (int tx = 0; tx < outWidth; tx++)
			{
				int x0 = (int)((long)tx * width / outWidth), x1 = Math.Max(x0 + 1, (int)((long)(tx + 1) * width / outWidth));
				// Every second pixel of every second row is plenty for a block mean and keeps a 4K capture fast.
				int stepX = x1 - x0 > 8 ? 2 : 1, stepY = y1 - y0 > 8 ? 2 : 1;
				long sum = 0, count = 0;
				for (int y = y0; y < y1 && y < height; y += stepY)
				{
					long row = (long)y * stride;
					for (int x = x0; x < x1 && x < width; x += stepX)
					{
						long at = row + (long)x * 4;
						sum += (bgra[at + 2] * 299 + bgra[at + 1] * 587 + bgra[at] * 114) / 1000;
						count++;
					}
				}
				output[ty * outWidth + tx] = (byte)(count > 0 ? Math.Min(255, sum / count) : 0);
			}
		}
		return output;
	}
}
