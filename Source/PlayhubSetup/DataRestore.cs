using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using Playhub.Shared;

namespace PlayhubSetup;

// Mark IV safety net (docs/eternal/SAFETY-NET.md): putting Core's user data back from a CoreDataBackup, with Core stopped.
// The agent starts a temporary copy of the installed setup (the running Core's own, so it knows this mode) with
//   --restore-data <backup name> [--rollback-after] --unattended
// No window. It stops the app and the agent, restores (the backup is verified first and the current state is backed up
// first, so the restore itself can be undone), writes core-data-restore-result.json, then either starts the kept previous
// Core's setup (--rollback-after: "Go back and restore settings", the kept copy verified again right before) or starts the
// agent again. A restore that fails never runs the rollback: Core stays as it is, with its data as it was.
internal static class DataRestore
{
    internal const string RestoreFlag = "--restore-data";
    internal const string RollbackAfterFlag = "--rollback-after";

    // The backup name that follows --restore-data (or /restore-data); null when missing or not a backup name.
    internal static string? BackupName(IReadOnlyList<string> args)
    {
        for (int i = 0; i + 1 < args.Count; i++)
            if (CoreRollback.HasFlag(new[] { args[i] }, RestoreFlag))
                return CoreDataBackup.ValidName(args[i + 1]) ? args[i + 1] : null;
        return null;
    }

    internal static int Run(string name, bool rollbackAfter)
    {
        string config = Installer.GamingModeConfigDirectory();
        string installDir = Installer.InitialInstallDir();
        string? installed = CoreRollback.Normalize(Installer.ReadInstalledVersion(installDir));
        CoreDataRestoreResult result;
        try
        {
            Installer.StopRunningPlayhub();
            Installer.StopRunningGamingModeForPayload(installDir);
            result = CoreDataBackup.Restore(CoreDataBackup.UserBackupRoot(), name, CoreDataBackup.UserRoots(), DateTimeOffset.Now, coreVersion: installed);
        }
        catch (Exception error)
        {
            result = new CoreDataRestoreResult(false, error is IOException ? "files-in-use" : "unexpected", Detail: error.GetType().Name);
        }
        Debug.WriteLine($"Data restore: {name}: {result.Code} {result.Detail}");
        bool rollback = false;
        if (result.Ok && rollbackAfter)
        {
            CoreRollbackEntry? entry = null;
            try { entry = CoreRollback.Offer(CoreRollback.Root(CoreInstallLocation.LocalAppData()), installed ?? Installer.AppVersion); }
            catch (Exception error) when (error is IOException or UnauthorizedAccessException) { }
            if (entry is not null && CoreRollback.Verify(entry))
            {
                try
                {
                    using Process? setup = Process.Start(new ProcessStartInfo(entry.Installer, CoreRollback.RollbackArguments)
                    {
                        UseShellExecute = false,
                        CreateNoWindow = true,
                        WindowStyle = ProcessWindowStyle.Hidden,
                        WorkingDirectory = Path.GetDirectoryName(entry.Installer) ?? "",
                    });
                    rollback = setup is not null;
                }
                catch (Exception error) when (error is System.ComponentModel.Win32Exception or InvalidOperationException or IOException)
                { Debug.WriteLine("Data restore: the previous Core could not be started: " + error.Message); }
            }
            if (!rollback) result = result with { Code = "rollback-failed" };
        }
        try { CoreDataBackup.WriteRestoreResult(config, new CoreDataRestoreRecord(name, result.Ok, result.Code, DateTimeOffset.Now, result.SafetyBackup?.Name, rollback)); }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException) { }
        // The rollback's setup starts the agent when it is done; otherwise it is started here, whatever happened.
        if (!rollback) Installer.EnsureGamingModeAgentRunning();
        return result.Ok ? 0 : 1;
    }
}
