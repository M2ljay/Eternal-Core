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
//
// restore=1 (Mark IV safety net, "Go back and restore settings"): the data backup taken while the kept version was installed
// (CoreDataBackup.ForVersion) is verified too, and the running Core's own setup runs with --restore-data <name>
// --rollback-after (MarkIIIHost.SafetyNet.cs, PlayhubSetup/DataRestore.cs): Core stops, the data goes back (after a safety
// copy of the current state), then the kept setup installs the previous Core. A newer Core's migrated data may not be
// readable by an older one; this is the way back for that.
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
		bool restore = context.Request.Query["restore"].ToString() == "1";
		CoreDataBackupInfo? data = restore ? BackupForVersion(entry.Version) : null;
		if (restore && data is null) return Results.Json(new { ok = false, reason = "no-backup", version = entry.Version });
		if (confirm == 0) return Results.Json(new { ok = false, confirm = restore ? "rollback-core-restore" : "rollback-core", version = entry.Version, backupAt = data?.CreatedAt });
		if (!CoreRollback.Verify(entry))
		{
			_logger.Info($"Core Repair: the kept installer of Core {entry.Version} does not match its SHA-256; nothing was run.");
			return Results.Json(new { ok = false, reason = "damaged", version = entry.Version });
		}
		if (restore)
		{
			CoreDataVerifyResult check = CoreDataBackup.Verify(DataBackupRoot(), data!.Name);
			if (!check.Ok)
			{
				_logger.Info($"Core Repair: the data backup {data.Name} does not verify ({check.Code}); nothing was run.");
				return Results.Json(new { ok = false, reason = "backup-damaged", version = entry.Version });
			}
			if (!StartDataRestore(data.Name, rollbackAfter: true)) return Results.Json(new { ok = false, reason = "start-failed", version = entry.Version });
			_logger.Info($"Core Repair: going back from Core {EternalRelease.Version} to {entry.Version} with the data of {data.Name} (both verified).");
			return Results.Json(new { ok = true, started = "rollback-core-restore", version = entry.Version, backupAt = data.CreatedAt }, statusCode: 202);
		}
		// 3.4.3 (docs/eternal/UPDATES.md): unattended, no window; a kept setup from before 3.4.3 still shows its own, which
		// the agent hides and closes once the install is done (MarkIIIHost.CoreUpdate.cs).
		bool legacy = CoreRollback.Compare(entry.Version, CoreRollback.FirstUnattendedVersion) is < 0;
		if (!StartSetup(entry.Installer, CoreRollback.RollbackArguments, entry.Version, legacy))
			return Results.Json(new { ok = false, reason = "start-failed", version = entry.Version });
		_logger.Info($"Core Repair: going back from Core {EternalRelease.Version} to {entry.Version} (kept installer verified, {entry.Sha256}).");
		return Results.Json(new { ok = true, started = "rollback-core", version = entry.Version }, statusCode: 202);
	}
}
