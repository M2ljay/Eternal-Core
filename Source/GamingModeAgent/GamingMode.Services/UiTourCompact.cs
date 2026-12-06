using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace GamingMode.Services;

// Eternal Core 3.4.5 (docs/eternal/CORE-UI.md, "UI Tour"): a small copy of each finished UI Tour to send for review. When
// a tour writes its index.json (%APPDATA%\GamingMode\diagnostics\ui-tour-<version>-<stamp>\), the agent writes
// ui-tour-<version>-<stamp>-compact.zip beside the folder: every page's screenshot as a JPEG (longest side at most
// 1920 px, quality 85) and index.json. Nothing else goes in: not the pages' JSON snapshots, not progress.json, never a
// token file or any other file of the diagnostics folder (only names of the tour's own page form are taken, from the
// tour's own folder). Pure apart from the files it is handed; the JPEG encoder is passed in (WPF, UiTourCompact.Windows.cs),
// so Source/WindowsUpdates.Tests drives it on Linux with a fake one.
internal static class UiTourCompact
{
	internal const int MaxSide = 1920, Quality = 85;
	internal const string Suffix = "-compact.zip";
	// 3.4.18 (V23): a scrolled page adds up to five captures; the zip holds every page of a tour (ui_tour.py PAGES_MAX).
	internal const int MaxPages = 400;
	private static readonly Regex Folder = new(@"^ui-tour-\d{1,3}\.\d{1,3}\.\d{1,4}-\d{8}-\d{6}(?:-\d{1,3})?$", RegexOptions.CultureInvariant);
	private static readonly Regex Page = new(@"^(\d{2,3}-[a-z0-9]+(?:-[a-z0-9]+)*)\.png$", RegexOptions.CultureInvariant);
	private static readonly Regex Zip = new(@"^(ui-tour-\d{1,3}\.\d{1,3}\.\d{1,4}-\d{8}-\d{6}(?:-\d{1,3})?)-compact\.zip$", RegexOptions.CultureInvariant);

	internal static bool IsTourFolder(string? name) => name is not null && name.Length <= 48 && Folder.IsMatch(name);

	internal static string ZipName(string folder) => IsTourFolder(folder) ? folder + Suffix : throw new ArgumentException("Not a tour folder.", nameof(folder));

	// Longest side at most `max`, aspect kept, never enlarged.
	internal static (int Width, int Height) Fit(int width, int height, int max = MaxSide)
	{
		if (width <= 0 || height <= 0) return (0, 0);
		int longest = Math.Max(width, height);
		if (longest <= max) return (width, height);
		double scale = (double)max / longest;
		return (Math.Max(1, (int)Math.Round(width * scale)), Math.Max(1, (int)Math.Round(height * scale)));
	}

	// The page screenshots of a tour folder (by name only), as (png name, jpg name), in page order.
	internal static IReadOnlyList<(string Png, string Jpg)> Pages(IEnumerable<string> fileNames) =>
		fileNames.Select(name => Page.Match(name)).Where(match => match.Success)
			.Select(match => (match.Value, match.Groups[1].Value + ".jpg")).OrderBy(pair => pair.Value, StringComparer.Ordinal).Take(MaxPages).ToList();

	// A finished tour: index.json of the tour's own kind. Its zip is (re)built when missing or older than index.json (a
	// resumed tour writes index.json again).
	internal static bool IsFinishedIndex(string? json)
	{
		try
		{
			using JsonDocument document = JsonDocument.Parse(json ?? "");
			return document.RootElement.ValueKind == JsonValueKind.Object && document.RootElement.TryGetProperty("kind", out JsonElement kind)
				&& kind.ValueKind == JsonValueKind.String && kind.GetString() == "core-ui-tour";
		}
		catch (JsonException) { return false; }
	}

	internal static bool NeedsZip(DateTime indexWrittenUtc, DateTime? zipWrittenUtc) => zipWrittenUtc is not { } zip || zip < indexWrittenUtc;

	// Zips left behind when the tour pruned their folder (it keeps the last three runs): only names of this exact form.
	internal static IReadOnlyList<string> Orphans(IEnumerable<string> fileNames, ICollection<string> folders) =>
		fileNames.Select(name => Zip.Match(name)).Where(match => match.Success && !folders.Contains(match.Groups[1].Value)).Select(match => match.Value).ToList();

	// Builds the zip for one tour folder: written to a temporary name, then renamed. `jpeg` turns a PNG file into JPEG
	// bytes at most MaxSide (null: that page is left out and the others still go in). Answers the zip's path, or null.
	internal static string? Build(string diagnostics, string folder, Func<string, byte[]?> jpeg)
	{
		if (!IsTourFolder(folder)) return null;
		string source = Path.Combine(diagnostics, folder);
		string index = Path.Combine(source, "index.json");
		if (!Directory.Exists(source) || !File.Exists(index)) return null;
		if (new FileInfo(index).Length > 8 * 1024 * 1024 || !IsFinishedIndex(File.ReadAllText(index))) return null;
		var names = new DirectoryInfo(source).EnumerateFiles("*.png").Where(file => !file.Attributes.HasFlag(FileAttributes.ReparsePoint)).Select(file => file.Name);
		string target = Path.Combine(diagnostics, ZipName(folder));
		string temporary = target + ".tmp";
		try
		{
			using (var stream = new FileStream(temporary, FileMode.Create, FileAccess.Write, FileShare.None))
			using (var archive = new ZipArchive(stream, ZipArchiveMode.Create))
			{
				foreach ((string png, string jpg) in Pages(names))
				{
					byte[]? bytes = jpeg(Path.Combine(source, png));
					if (bytes is null || bytes.Length == 0) continue;
					ZipArchiveEntry entry = archive.CreateEntry(jpg, CompressionLevel.NoCompression);
					using Stream output = entry.Open();
					output.Write(bytes, 0, bytes.Length);
				}
				ZipArchiveEntry indexEntry = archive.CreateEntry("index.json", CompressionLevel.Optimal);
				using (Stream output = indexEntry.Open())
				using (var input = new FileStream(index, FileMode.Open, FileAccess.Read, FileShare.ReadWrite))
					input.CopyTo(output);
			}
			File.Move(temporary, target, true);
			return target;
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException or InvalidDataException)
		{
			try { File.Delete(temporary); } catch (Exception) { }
			return null;
		}
	}
}
