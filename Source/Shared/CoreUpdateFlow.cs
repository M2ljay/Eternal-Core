using System;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Playhub.Shared;

// Mark IV, 3.4.3 (docs/eternal/UPDATES.md): Core updates itself from the TV. The agent downloads the published release's
// Core-Setup.exe, checks its size, SHA-256 and shape, and runs it with --update --unattended: the setup shows no window,
// asks nothing, installs, starts the agent again and writes the outcome to core-update-result.json, which Big Picture
// reads after the update to say how it went. The same unattended run is what "Go back to the previous Core" uses.
//
// Pure apart from the file helpers (Write/Read/Verify), all tested on Linux with temporary folders (Source/SafetyNet.Tests).
internal sealed record CoreUpdateResult(string Version, string? From, bool Ok, string? Error, DateTimeOffset At, bool Rollback = false);

internal static class CoreUpdateFlow
{
	internal const string UnattendedFlag = "--unattended";
	// What the agent passes to a downloaded setup: automatic update mode, no window, nothing to press.
	internal const string UpdateArguments = "--update " + UnattendedFlag;
	internal const string ResultName = "core-update-result.json";
	internal const string DownloadFolder = "core-update";
	// A Core setup carries the whole payload: anything outside these bounds is not one.
	internal const long MinimumSize = 1L * 1024 * 1024;
	internal const long MaximumSize = 2L * 1024 * 1024 * 1024;
	// How long an outcome is news: after that Big Picture no longer reports it.
	internal static readonly TimeSpan ResultFresh = TimeSpan.FromHours(6);

	// Codes the setup writes (Big Picture words each one in plain English with an action).
	internal static readonly string[] SetupErrors = { "older", "files-in-use", "access-denied", "package", "agent", "unexpected" };
	// Codes the agent answers before the setup runs.
	internal static readonly string[] AgentErrors = { "none", "game-running", "busy", "offline", "no-installer", "no-digest", "not-newer", "download", "size", "sha256", "not-setup", "start-failed", "damaged" };

	private static readonly Regex Hex64 = new("^[0-9a-f]{64}$", RegexOptions.CultureInvariant);
	private static readonly Regex Version3 = new(@"^\d{1,5}\.\d{1,5}\.\d{1,5}$", RegexOptions.CultureInvariant);

	// "sha256:abcd..." or "abcd..." (GitHub's asset digest) as lower-case hex; null for anything else.
	internal static string? Digest(string? value)
	{
		if (string.IsNullOrWhiteSpace(value)) return null;
		string text = value.Trim();
		if (text.StartsWith("sha256:", StringComparison.OrdinalIgnoreCase)) text = text[7..];
		text = text.ToLowerInvariant();
		return Hex64.IsMatch(text) ? text : null;
	}

	// Whether a release the update check found may be installed from the TV. Null when it may, else the reason (an
	// AgentErrors code). Stricter than the desktop app's: the SHA-256 and the size are required, not optional, because no
	// one is watching the download; the URL must be a release asset of Core's own repository.
	internal static string? CanInstall(string repository, string currentVersion, string? latestVersion, string? downloadUrl, long size, string? digest)
	{
		if (latestVersion is null || !Version3.IsMatch(latestVersion) || CoreRollback.Compare(latestVersion, currentVersion) is not > 0) return "not-newer";
		if (string.IsNullOrWhiteSpace(downloadUrl) || !Uri.TryCreate(downloadUrl, UriKind.Absolute, out Uri? uri) || uri.Scheme != Uri.UriSchemeHttps
			|| !string.Equals(uri.Host, "github.com", StringComparison.OrdinalIgnoreCase) || !string.IsNullOrEmpty(uri.Query) || !string.IsNullOrEmpty(uri.Fragment)
			|| !uri.AbsolutePath.StartsWith("/" + repository.Trim('/') + "/releases/download/", StringComparison.OrdinalIgnoreCase)
			|| uri.AbsolutePath.Contains("..", StringComparison.Ordinal) || !uri.AbsolutePath.EndsWith(".exe", StringComparison.OrdinalIgnoreCase)) return "no-installer";
		if (Digest(digest) is null) return "no-digest";
		if (size < MinimumSize || size > MaximumSize) return "size";
		return null;
	}

	// The downloaded file, right before it runs: the release's size, its SHA-256, and Core's single-file setup shape (MZ,
	// payload, PLHB footer). Null when it passes, else the AgentErrors code.
	internal static string? Verify(string path, long size, string? digest)
	{
		string? expected = Digest(digest);
		if (expected is null) return "no-digest";
		try
		{
			var info = new FileInfo(path);
			if (!info.Exists || info.Length != size) return "size";
			if (!CoreRollback.LooksLikeSetup(path)) return "not-setup";
			using FileStream stream = File.OpenRead(path);
			return string.Equals(Convert.ToHexString(SHA256.HashData(stream)), expected, StringComparison.OrdinalIgnoreCase) ? null : "sha256";
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException) { return "download"; }
	}

	// ---------- the setup's outcome ----------

	internal static string ResultPath(string configDirectory) => Path.Combine(configDirectory, ResultName);

	private static readonly JsonSerializerOptions Json = new() { PropertyNamingPolicy = JsonNamingPolicy.CamelCase, WriteIndented = true };

	// Written by the unattended setup at its end, success or not (staged, then renamed: never half a file).
	internal static void Write(string configDirectory, CoreUpdateResult result)
	{
		Directory.CreateDirectory(configDirectory);
		string path = ResultPath(configDirectory);
		string staging = path + "." + Guid.NewGuid().ToString("N") + ".tmp";
		File.WriteAllText(staging, JsonSerializer.Serialize(Clean(result), Json));
		File.Move(staging, path, overwrite: true);
	}

	internal static CoreUpdateResult? Read(string configDirectory)
	{
		try
		{
			string path = ResultPath(configDirectory);
			if (!File.Exists(path) || new FileInfo(path).Length > 16 * 1024) return null;
			var value = JsonSerializer.Deserialize<CoreUpdateResult>(File.ReadAllText(path), Json);
			return value is null || !Version3.IsMatch(value.Version ?? "") ? null : Clean(value);
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException or JsonException or NotSupportedException) { return null; }
	}

	// An outcome Big Picture still reports: written in the last ResultFresh, and (for a success) the running version.
	internal static bool Fresh(CoreUpdateResult result, string runningVersion, DateTimeOffset now) =>
		now - result.At <= ResultFresh && now >= result.At.AddMinutes(-5)
		&& (!result.Ok || CoreRollback.Compare(result.Version, runningVersion) == 0);

	// Only known codes and plain versions leave the file.
	private static CoreUpdateResult Clean(CoreUpdateResult value) => value with
	{
		Version = CoreRollback.Normalize(value.Version) ?? "0.0.0",
		From = CoreRollback.Normalize(value.From),
		Error = value.Ok ? null : value.Error is { } code && SetupErrors.Contains(code) ? code : "unexpected",
	};

	// The setup's own failures, as codes.
	internal static string ErrorCode(Exception error) => error switch
	{
		_ when error.GetType().Name == "OlderVersionException" => "older",
		_ when error.GetType().Name == "GamingModeAgentUpdateException" => "agent",
		UnauthorizedAccessException => "access-denied",
		FileNotFoundException or InvalidDataException => "package",
		IOException => "files-in-use",
		_ => "unexpected",
	};
}
