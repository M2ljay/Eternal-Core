using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;

namespace GamingMode.Services;

// Eternal Core 3.3.15: "Save Core UI snapshot" also keeps a real screenshot next to the JSON (core-ui-snapshot-<stamp>.png
// beside core-ui-snapshot-<stamp>.json), so a review reads the screen's own pixels instead of a phone photo (the TV and
// the camera lift Core's dark greys into a light blue). The plugin's backend asks for it after it wrote the JSON
// (POST /diagnostics/screenshot, token-checked); the file name is checked here and the file always lands in the
// agent's own %APPDATA%\GamingMode\diagnostics, never anywhere a caller names.
// The capture is GDI (BitBlt of the primary screen at its physical size, CAPTUREBLT so layered windows are included):
// on an HDR desktop Windows hands GDI an SDR rendering of the screen, which is what a review needs to judge colours;
// Windows Graphics Capture would keep HDR but needs WinRT interop the agent does not carry.
internal static class DiagnosticScreenshot
{
	internal const int MaxSide = 8192;

	internal static string? TargetPath(string? appData, string? name) => DiagnosticScreenshotName.TargetPath(appData, name);

	// UI Tour: a page of a tour run (ui-tour-.../<nn>-<key>.png); both parts checked by DiagnosticScreenshotName.
	internal static string? TargetPath(string? appData, string? name, string? folder) => DiagnosticScreenshotName.TargetPath(appData, name, folder);

	// The capture runs on its own STA thread (WPF's imaging types expect one) and answers within the timeout. With
	// `thumb`, it also answers the small grey picture the UI Tour compares (DiagnosticScreenshotName.Thumbnail), base64.
	internal static (bool ok, int width, int height, string? reason) Save(string path, int timeoutMs = 6000)
	{
		var shot = Save(path, timeoutMs, false);
		return (shot.ok, shot.width, shot.height, shot.reason);
	}

	internal static (bool ok, int width, int height, string? reason, string? thumb) Save(string path, int timeoutMs, bool thumb)
	{
		var shot = Save(path, timeoutMs, thumb, Array.Empty<ColourProbeRect>());
		return (shot.ok, shot.width, shot.height, shot.reason, shot.thumb);
	}

	// 3.5.7 (HDR palette, the UI Tour's colour probes): with `probes`, the median colour of each rectangle of the same
	// capture (ScreenColourProbe in HdrDisplayState.cs), so the tour compares Steam's Play with the ROM's in real pixels.
	internal static (bool ok, int width, int height, string? reason, string? thumb, IReadOnlyList<ColourProbeSample> probes) Save(string path, int timeoutMs, bool thumb,
		IReadOnlyList<ColourProbeRect> probes)
	{
		(bool ok, int width, int height, string? reason, string? thumb, IReadOnlyList<ColourProbeSample> probes) result = (false, 0, 0, "timeout", null, Array.Empty<ColourProbeSample>());
		var thread = new Thread(() =>
		{
			try { result = Capture(path, thumb, probes ?? Array.Empty<ColourProbeRect>()); }
			catch (Exception error) { result = (false, 0, 0, error.GetType().Name, null, Array.Empty<ColourProbeSample>()); }
		});
		thread.SetApartmentState(ApartmentState.STA);
		thread.IsBackground = true;
		thread.Start();
		thread.Join(timeoutMs);
		return result;
	}

	private static (bool ok, int width, int height, string? reason, string? thumb, IReadOnlyList<ColourProbeSample> probes) Capture(string path, bool thumb, IReadOnlyList<ColourProbeRect> probes)
	{
		IReadOnlyList<ColourProbeSample> none = Array.Empty<ColourProbeSample>();
		IntPtr screen = GetDC(IntPtr.Zero);
		if (screen == IntPtr.Zero) return (false, 0, 0, "noScreen", null, none);
		IntPtr memory = IntPtr.Zero, bitmap = IntPtr.Zero, previous = IntPtr.Zero;
		try
		{
			int width = GetDeviceCaps(screen, DesktopHorzRes), height = GetDeviceCaps(screen, DesktopVertRes);
			if (width <= 0 || height <= 0) { width = GetSystemMetrics(0); height = GetSystemMetrics(1); }
			if (width <= 0 || height <= 0 || width > MaxSide || height > MaxSide) return (false, 0, 0, "size", null, none);
			memory = CreateCompatibleDC(screen);
			bitmap = CreateCompatibleBitmap(screen, width, height);
			if (memory == IntPtr.Zero || bitmap == IntPtr.Zero) return (false, 0, 0, "gdi", null, none);
			previous = SelectObject(memory, bitmap);
			if (!BitBlt(memory, 0, 0, width, height, screen, 0, 0, SrcCopy | CaptureBlt)) return (false, 0, 0, "bitblt", null, none);
			SelectObject(memory, previous);
			previous = IntPtr.Zero;
			var source = System.Windows.Interop.Imaging.CreateBitmapSourceFromHBitmap(bitmap, IntPtr.Zero, System.Windows.Int32Rect.Empty,
				System.Windows.Media.Imaging.BitmapSizeOptions.FromEmptyOptions());
			var encoder = new System.Windows.Media.Imaging.PngBitmapEncoder();
			encoder.Frames.Add(System.Windows.Media.Imaging.BitmapFrame.Create(source));
			Directory.CreateDirectory(Path.GetDirectoryName(path)!);
			string temp = path + ".tmp";
			using (var stream = File.Create(temp)) encoder.Save(stream);
			File.Move(temp, path, true);
			return (true, width, height, null, thumb ? ThumbOf(source) : null, probes.Count > 0 ? ProbesOf(source, probes) : none);
		}
		finally
		{
			if (previous != IntPtr.Zero) SelectObject(memory, previous);
			if (bitmap != IntPtr.Zero) DeleteObject(bitmap);
			if (memory != IntPtr.Zero) DeleteDC(memory);
			ReleaseDC(IntPtr.Zero, screen);
		}
	}

	// The capture's pixels (32 bits each, BGR with an unused or alpha byte) folded into the tour's grey picture. A
	// failure here never fails the screenshot: the tour then compares the page by its structure alone.
	private static string? ThumbOf(System.Windows.Media.Imaging.BitmapSource source)
	{
		try
		{
			if (source.Format.BitsPerPixel != 32) return null;
			int width = source.PixelWidth, height = source.PixelHeight, stride = width * 4;
			var pixels = new byte[(long)stride * height];
			source.CopyPixels(pixels, stride, 0);
			byte[]? small = DiagnosticScreenshotName.Thumbnail(pixels, width, height, stride);
			return small is null ? null : Convert.ToBase64String(small);
		}
		catch (Exception) { return null; }
	}

	// 3.5.7: the probes' median colours from the same pixels (a failure answers none; the tour reports "not measured").
	private static IReadOnlyList<ColourProbeSample> ProbesOf(System.Windows.Media.Imaging.BitmapSource source, IReadOnlyList<ColourProbeRect> probes)
	{
		try
		{
			if (source.Format.BitsPerPixel != 32) return Array.Empty<ColourProbeSample>();
			int width = source.PixelWidth, height = source.PixelHeight, stride = width * 4;
			var pixels = new byte[(long)stride * height];
			source.CopyPixels(pixels, stride, 0);
			return ScreenColourProbe.SampleAll(pixels, width, height, stride, probes);
		}
		catch (Exception) { return Array.Empty<ColourProbeSample>(); }
	}

	private const int DesktopVertRes = 117, DesktopHorzRes = 118;
	private const uint SrcCopy = 0x00CC0020, CaptureBlt = 0x40000000;
	[DllImport("user32.dll")] private static extern IntPtr GetDC(IntPtr window);
	[DllImport("user32.dll")] private static extern int ReleaseDC(IntPtr window, IntPtr dc);
	[DllImport("user32.dll")] private static extern int GetSystemMetrics(int index);
	[DllImport("gdi32.dll")] private static extern int GetDeviceCaps(IntPtr dc, int index);
	[DllImport("gdi32.dll")] private static extern IntPtr CreateCompatibleDC(IntPtr dc);
	[DllImport("gdi32.dll")] private static extern IntPtr CreateCompatibleBitmap(IntPtr dc, int width, int height);
	[DllImport("gdi32.dll")] private static extern IntPtr SelectObject(IntPtr dc, IntPtr gdiObject);
	[DllImport("gdi32.dll")] private static extern bool BitBlt(IntPtr target, int x, int y, int width, int height, IntPtr source, int sourceX, int sourceY, uint operation);
	[DllImport("gdi32.dll")] private static extern bool DeleteObject(IntPtr gdiObject);
	[DllImport("gdi32.dll")] private static extern bool DeleteDC(IntPtr dc);
}
