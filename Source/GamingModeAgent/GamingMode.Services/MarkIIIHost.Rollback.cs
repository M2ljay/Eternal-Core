using System;
using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using Microsoft.AspNetCore.Http;
using Playhub.Shared;

namespace GamingMode.Services;

// Mark IV safety net (docs/eternal/SAFETY-NET.md): Core Repair's "Go back to the previous Core". The setup keeps the
// previous version's installer under %LOCALAPPDATA%\Playhub\rollback\<version> (Shared/CoreRollback.cs); this runs it.
//
// Two presses: the first answers which version is kept ("confirm": "rollback-core") or that none is; the second
// (confirm=1) checks the copy's size and SHA-256 again and starts it with --update --rollback, detached. The setup then
// stops Core (this agent included) and installs the older version over the newer one; settings and games stay.
internal sealed partial class MarkIIIHost
{
	private static string RollbackRoot() => CoreRollback.Root(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData));

	private IResult RollbackCore(HttpContext context)
	{
		int confirm = int.TryParse(context.Request.Query["confirm"].ToString(), out int count) ? Math.Clamp(count, 0, 1) : 0;
		CoreRollbackEntry? entry;
		try { entry = CoreRollback.Offer(RollbackRoot(), EternalRelease.Version); }
		catch (Exception error) when (error is IOException or UnauthorizedAccessException) { entry = null; }
		if (entry is null) return Results.Json(new { ok = false, reason = "none" });
		if (confirm == 0) return Results.Json(new { ok = false, confirm = "rollback-core", version = entry.Version });
		if (!CoreRollback.Verify(entry))
		{
			_logger.Info($"Core Repair: the kept installer of Core {entry.Version} does not match its SHA-256; nothing was run.");
			return Results.Json(new { ok = false, reason = "damaged", version = entry.Version });
		}
		try
		{
			using Process? setup = Process.Start(new ProcessStartInfo(entry.Installer, CoreRollback.RollbackArguments)
			{
				UseShellExecute = true,
				WorkingDirectory = Path.GetDirectoryName(entry.Installer) ?? "",
			});
			if (setup is null) throw new InvalidOperationException("The setup did not start.");
			_logger.Info($"Core Repair: going back from Core {EternalRelease.Version} to {entry.Version} (kept installer verified, {entry.Sha256}).");
			return Results.Json(new { ok = true, started = "rollback-core", version = entry.Version }, statusCode: 202);
		}
		catch (Exception error) when (error is Win32Exception or InvalidOperationException or IOException)
		{
			_logger.Error($"Core Repair: the installer of Core {entry.Version} could not be started.", error);
			return Results.Json(new { ok = false, reason = "start-failed", version = entry.Version });
		}
	}
}
