using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;

namespace GamingMode.Services;

// Eternal Core 3.4.5: the UI Tour's compact zip (UiTourCompact.cs), made here so the tour itself (the plugin) needs no
// change. A watcher on the diagnostics folder notices index.json being written; three seconds after the last change the
// agent builds the zip on a background thread at low priority. A sweep at start and every five minutes catches anything
// the watcher missed and removes compact zips whose tour folder the tour pruned.
internal sealed partial class MarkIIIHost
{
	private FileSystemWatcher? _tourWatcher;
	private Timer? _tourDebounce;
	private int _tourSweeping;

	private static string DiagnosticsFolder() =>
		Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "GamingMode", "diagnostics");

	private void StartTourCompact()
	{
		string folder = DiagnosticsFolder();
		Directory.CreateDirectory(folder);
		_tourDebounce = new Timer(_ => SweepToursInBackground(), null, TimeSpan.FromSeconds(30), Timeout.InfiniteTimeSpan);
		var watcher = new FileSystemWatcher(folder, "index.json") { IncludeSubdirectories = true, NotifyFilter = NotifyFilters.FileName | NotifyFilters.LastWrite };
		FileSystemEventHandler changed = (_, _) => _tourDebounce?.Change(TimeSpan.FromSeconds(3), Timeout.InfiniteTimeSpan);
		watcher.Created += changed;
		watcher.Changed += changed;
		watcher.Renamed += (_, _) => _tourDebounce?.Change(TimeSpan.FromSeconds(3), Timeout.InfiniteTimeSpan);
		watcher.EnableRaisingEvents = true;
		_tourWatcher = watcher;
	}

	private void StopTourCompact()
	{
		try { _tourWatcher?.Dispose(); _tourDebounce?.Dispose(); } catch { }
		_tourWatcher = null;
		_tourDebounce = null;
	}

	private void SweepToursInBackground()
	{
		if (Interlocked.CompareExchange(ref _tourSweeping, 1, 0) != 0) return;
		var thread = new Thread(() =>
		{
			try { SweepTours(); }
			catch (Exception error) { _logger.Error("UI Tour: the compact zip could not be made this round.", error); }
			finally { Interlocked.Exchange(ref _tourSweeping, 0); }
		}) { IsBackground = true, Priority = ThreadPriority.BelowNormal, Name = "Core UI Tour compact" };
		thread.Start();
	}

	private void SweepTours()
	{
		string diagnostics = DiagnosticsFolder();
		if (!Directory.Exists(diagnostics)) return;
		var folders = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
		foreach (DirectoryInfo folder in new DirectoryInfo(diagnostics).EnumerateDirectories("ui-tour-*"))
		{
			if (!UiTourCompact.IsTourFolder(folder.Name) || folder.Attributes.HasFlag(FileAttributes.ReparsePoint)) continue;
			folders.Add(folder.Name);
			var index = new FileInfo(Path.Combine(folder.FullName, "index.json"));
			if (!index.Exists) continue;
			var zip = new FileInfo(Path.Combine(diagnostics, UiTourCompact.ZipName(folder.Name)));
			if (!UiTourCompact.NeedsZip(index.LastWriteTimeUtc, zip.Exists ? zip.LastWriteTimeUtc : null)) continue;
			string? made = UiTourCompact.Build(diagnostics, folder.Name, path => UiTourJpeg.Encode(path, UiTourCompact.MaxSide, UiTourCompact.Quality));
			_logger.Info(made is null ? $"UI Tour: no compact zip for {folder.Name}." : $"UI Tour: compact zip written ({Path.GetFileName(made)}, {new FileInfo(made).Length / 1024} KB).");
		}
		foreach (string orphan in UiTourCompact.Orphans(Directory.EnumerateFiles(diagnostics, "ui-tour-*-compact.zip").Select(Path.GetFileName).OfType<string>(), folders))
		{
			try { File.Delete(Path.Combine(diagnostics, orphan)); _logger.Info($"UI Tour: removed {orphan} (its tour was pruned)."); }
			catch (Exception error) when (error is IOException or UnauthorizedAccessException) { }
		}
	}
}

// PNG to JPEG with WPF (the agent's imaging, as DiagnosticScreenshot): decoded, scaled so the longest side is at most
// `maxSide`, encoded at `quality`. On its own STA thread; null on any failure (the page is left out of the zip).
internal static class UiTourJpeg
{
	internal static byte[]? Encode(string path, int maxSide, int quality)
	{
		byte[]? result = null;
		var thread = new Thread(() =>
		{
			try
			{
				using var input = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite);
				var frame = System.Windows.Media.Imaging.BitmapFrame.Create(input, System.Windows.Media.Imaging.BitmapCreateOptions.None, System.Windows.Media.Imaging.BitmapCacheOption.OnLoad);
				(int width, int height) = UiTourCompact.Fit(frame.PixelWidth, frame.PixelHeight, maxSide);
				if (width == 0) return;
				System.Windows.Media.Imaging.BitmapSource source = frame;
				if (width != frame.PixelWidth)
					source = new System.Windows.Media.Imaging.TransformedBitmap(frame, new System.Windows.Media.ScaleTransform((double)width / frame.PixelWidth, (double)height / frame.PixelHeight));
				var encoder = new System.Windows.Media.Imaging.JpegBitmapEncoder { QualityLevel = quality };
				encoder.Frames.Add(System.Windows.Media.Imaging.BitmapFrame.Create(source));
				using var output = new MemoryStream();
				encoder.Save(output);
				result = output.ToArray();
			}
			catch (Exception) { result = null; }
		});
		thread.SetApartmentState(ApartmentState.STA);
		thread.IsBackground = true;
		thread.Start();
		return thread.Join(TimeSpan.FromSeconds(30)) ? result : null;
	}
}
