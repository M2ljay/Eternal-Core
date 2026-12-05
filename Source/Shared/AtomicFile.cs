using System;
using System.IO;
using System.Text;
using System.Threading;

namespace Playhub.Shared;

// Eternal Core 3.4.8: one way to replace a small settings or state file without ever leaving half a file. The text goes
// to a temporary file with a unique name beside the target (two writers never share one), which is then moved over the
// target. Windows refuses the move for a moment when another process (an antivirus scan, a backup, Explorer's preview)
// holds the target open: the move is tried three times with a short pause (50 ms, then 150 ms) before the error is
// passed on, and the temporary file is removed whatever happens. Used by CoreSecretStore, JarvisSecretStore,
// StreamSettings, the Windows updates memory and request, and CoreUpdateFlow.
internal static class AtomicFile
{
	internal const int Attempts = 3;

	// UTF-8 without a byte order mark, as File.WriteAllText writes by default.
	internal static void WriteAllText(string path, string text, Encoding? encoding = null) =>
		WriteAllBytes(path, (encoding ?? new UTF8Encoding(false)).GetBytes(text));

	internal static void WriteAllBytes(string path, byte[] bytes) =>
		Write(path, bytes, static (from, to) => File.Move(from, to, overwrite: true), static wait => Thread.Sleep(wait));

	// The rule with the move and the pause given (Source/SafetyNet.Tests drives it with a move that fails).
	internal static void Write(string path, byte[] bytes, Action<string, string> move, Action<int> pause)
	{
		string temporary = TemporaryName(path);
		try
		{
			File.WriteAllBytes(temporary, bytes);
			for (int attempt = 1; ; attempt++)
			{
				try { move(temporary, path); return; }
				catch (Exception error) when (attempt < Attempts && error is IOException or UnauthorizedAccessException) { pause(attempt == 1 ? 50 : 150); }
			}
		}
		finally
		{
			try { if (File.Exists(temporary)) File.Delete(temporary); } catch (Exception error) when (error is IOException or UnauthorizedAccessException) { }
		}
	}

	internal static string TemporaryName(string path) => path + "." + Guid.NewGuid().ToString("N") + ".tmp";
}
