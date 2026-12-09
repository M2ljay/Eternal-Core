using System;
using System.IO;
using System.Threading;
using System.Threading.Tasks;

namespace GamingMode.Services;

// Eternal Core 3.4.26 (AR1, Vonn + Gemini): screenshots outside games. Steam's own chord (Steam button + R1) works only
// while a game runs; with no game, Core's plugin sees the same chord (src/coreCapture3426.ts) and asks the agent
// (POST /capture/screenshot, token-checked, MarkIIIHost.Capture.cs). The picture is Big Picture's own page read through
// Steam's DevTools port (CoreScreenshotCdp.cs): outside games Big Picture is the whole screen, and the page is SDR, so it
// never comes out washed out on an HDR desktop the way a GDI copy of the screen can.
// Files: %USERPROFILE%\Pictures\Core Screenshots\Core <yyyy-MM-dd HH-mm-ss>.png (the Pictures known folder when Windows
// has one, so a Pictures folder moved to another drive or OneDrive is honoured). Never while a game runs (checked before
// and after the capture), never two at once, never over an existing file; nothing about the picture is logged.
// Platform-neutral on purpose: MarkIII.Tests compiles this file with a fake capture.
internal readonly record struct CoreScreenshotShot(byte[] Png, byte[]? ThumbJpeg);

internal sealed record CoreScreenshotResult(bool Ok, string? Reason, string? Path = null, string? Name = null, string? Thumb = null, int Width = 0, int Height = 0);

internal static class CoreScreenshot
{
	internal const string FolderName = "Core Screenshots";
	internal const int MaxThumbBytes = 96 * 1024;
	internal const int MaxSide = 16384;

	// The folder screenshots go to: <Pictures>\Core Screenshots, else <profile>\Pictures\Core Screenshots; null without either.
	internal static string? Folder(string? pictures, string? userProfile)
	{
		string? root = !string.IsNullOrWhiteSpace(pictures) && Path.IsPathRooted(pictures) ? pictures
			: !string.IsNullOrWhiteSpace(userProfile) && Path.IsPathRooted(userProfile) ? Path.Combine(userProfile, "Pictures") : null;
		return root is null ? null : Path.Combine(root, FolderName);
	}

	// "Core 2026-12-09 00-14-05.png"; a second shot in the same second gets " (2)", " (3)" ...
	internal static string FileName(DateTime local, int attempt = 1)
	{
		string stamp = local.ToString("yyyy-MM-dd HH-mm-ss", System.Globalization.CultureInfo.InvariantCulture);
		return attempt <= 1 ? $"Core {stamp}.png" : $"Core {stamp} ({attempt}).png";
	}

	internal static string? NextPath(string folder, DateTime local, Func<string, bool> exists)
	{
		for (int attempt = 1; attempt <= 50; attempt++)
		{
			string path = Path.Combine(folder, FileName(local, attempt));
			if (!exists(path) && !exists(path + ".tmp")) return path;
		}
		return null;
	}

	internal static bool IsPng(byte[]? data) => data is { Length: > 24 }
		&& data[0] == 0x89 && data[1] == 0x50 && data[2] == 0x4E && data[3] == 0x47 && data[4] == 0x0D && data[5] == 0x0A && data[6] == 0x1A && data[7] == 0x0A
		&& data[12] == (byte)'I' && data[13] == (byte)'H' && data[14] == (byte)'D' && data[15] == (byte)'R';

	internal static bool IsJpeg(byte[]? data) => data is { Length: > 3 } && data[0] == 0xFF && data[1] == 0xD8 && data[2] == 0xFF;

	// The PNG's size from its IHDR chunk (big-endian width and height); (0, 0) when it is not a sane PNG.
	internal static (int width, int height) PngSize(byte[]? data)
	{
		if (!IsPng(data)) return (0, 0);
		long width = ((long)data![16] << 24) | ((long)data[17] << 16) | ((long)data[18] << 8) | data[19];
		long height = ((long)data[20] << 24) | ((long)data[21] << 16) | ((long)data[22] << 8) | data[23];
		return width is > 0 and <= MaxSide && height is > 0 and <= MaxSide ? ((int)width, (int)height) : (0, 0);
	}

	// The folder, made safely: its parent (Pictures) must already exist, and an existing entry must be a real directory,
	// never a file, a link or a junction somewhere else. Only the one last folder is ever created.
	internal static bool EnsureFolder(string folder)
	{
		try
		{
			string? parent = Path.GetDirectoryName(folder);
			if (string.IsNullOrEmpty(parent) || !Directory.Exists(parent)) return false;
			if (File.Exists(folder)) return false;
			if (Directory.Exists(folder))
				return (new DirectoryInfo(folder).Attributes & FileAttributes.ReparsePoint) == 0;
			Directory.CreateDirectory(folder);
			return Directory.Exists(folder);
		}
		catch (Exception) { return false; }
	}

	// One screenshot: the game gate, the capture, the checks, the file. Never throws; the reason says what stopped it.
	internal static async Task<CoreScreenshotResult> TakeAsync(Func<bool> gameRunning, Func<CancellationToken, Task<CoreScreenshotShot?>> capture,
		string? folder, Func<DateTime> now, CancellationToken cancel)
	{
		try
		{
			if (gameRunning()) return new(false, "gameRunning");
			if (folder is null) return new(false, "noFolder");
			CoreScreenshotShot? shot;
			try { shot = await capture(cancel).ConfigureAwait(false); }
			catch (Exception) { shot = null; }
			if (shot is null) return new(false, "noCapture");
			(int width, int height) = PngSize(shot.Value.Png);
			if (width == 0) return new(false, "notPng");
			// A game that started while the picture was taken: Steam's own capture is in charge now, so nothing is kept.
			if (gameRunning()) return new(false, "gameRunning");
			if (!EnsureFolder(folder)) return new(false, "folder");
			string? path = NextPath(folder, now(), candidate => File.Exists(candidate) || Directory.Exists(candidate));
			if (path is null) return new(false, "name");
			string temp = path + ".tmp";
			try
			{
				await File.WriteAllBytesAsync(temp, shot.Value.Png, cancel).ConfigureAwait(false);
				File.Move(temp, path, false);
			}
			catch (Exception)
			{
				try { File.Delete(temp); } catch (Exception) { /* Nothing left to tidy. */ }
				return new(false, "write");
			}
			byte[]? thumb = shot.Value.ThumbJpeg;
			string? thumbText = IsJpeg(thumb) && thumb!.Length <= MaxThumbBytes ? Convert.ToBase64String(thumb) : null;
			return new(true, null, path, Path.GetFileName(path), thumbText, width, height);
		}
		catch (Exception) { return new(false, "failed"); }
	}
}
