using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace Playhub.Shared;

// Mark IV, layer 1 (the door): moving an existing install from %LOCALAPPDATA%\Programs\Playhub to Core's folder
// %LOCALAPPDATA%\Programs\Eternal\Core (docs/eternal/IDENTITY.md, "The folder move").
//
// The move is all or nothing and happens before the payload is written, so the rest of the update is an ordinary update
// in place of the moved folder:
//   1. Plan decides from facts gathered by the setup. Anything unusual (a folder the user chose, a target that already
//      holds files, another drive, no rollback copy of the installed version, a rollback in progress) means no move:
//      the update goes into the old folder exactly as before.
//   2. Execute renames the folder (one rename on one volume: it fails as a whole if any file in it is still in use),
//      then leaves a directory junction at the old path that points at the new folder, so every exact-path reference
//      that was not rewritten (Steam shortcuts of imported games, Gaming Mode's startup entries, a pre-Mark IV setup or
//      agent) still reaches the same files. If the junction cannot be made, the rename is undone.
//   3. The setup rewrites what it can (shortcuts, HKCU Run values, per-app compatibility and GPU settings) and keeps the
//      old value of each change in the move record, %LOCALAPPDATA%\Playhub\install-move\move.json.
// The junction stays for at least one release; it goes only once nothing points at the old path (IDENTITY.md).
//
// Pure apart from Execute, IsForwardingLink, WriteRecord and ReadRecord, all tested on Linux with temporary folders and a
// symbolic link standing in for the junction (Source/SafetyNet.Tests).
internal enum CoreInstallMoveBlocker
{
    // The switch is off (Installer.RelocateLegacyInstall) and the setup was not started with --move-install.
    Off,
    // Core Repair's "Go back": an older setup never moves anything.
    Rollback,
    // The installed folder is not Programs\Playhub: the user chose it, so it stays where it is.
    CustomFolder,
    // Programs\Playhub is already a link (an earlier move left it).
    AlreadyMoved,
    // Core's folder exists and holds files that are not this install.
    TargetInUse,
    // The two folders are on different drives: a rename cannot move them in one step.
    OtherVolume,
    // The safety net holds no copy Core Repair would offer after this setup (none, or one newer than the installed
    // version), so a failed move could not be undone with Core Repair.
    NoRollbackCopy,
    // Mark IV safety net (CoreSafetyGate): no fresh, verified copy of Core's user data from this run of the setup.
    NoDataBackup,
    // Mark IV safety net (CoreSafetyGate): the last automated check (smoke test) did not pass on the installed Core.
    SmokeTestNotPassed
}

internal sealed record CoreInstallMoveFacts(
    bool Enabled,
    bool Rollback,
    string LocalAppData,
    // The folder Core is installed in now (where Playhub.exe is), or null for a fresh install.
    string? InstalledRoot,
    bool InstalledIsLink,
    bool TargetHasEntries,
    // The installed Core's version and the version the rollback store holds (CoreRollback.Read), either may be null.
    string? InstalledVersion,
    string? KeptVersion,
    // What CoreSafetyGate.Check answered for this install (a fresh data backup, the rollback copy, the last smoke test).
    IReadOnlyList<CoreSafetyBlocker> SafetyBlockers);

internal sealed record CoreInstallMovePlan(string? From, string To, IReadOnlyList<CoreInstallMoveBlocker> Blockers)
{
    // True only when there is an install in the old folder and nothing stands in the way.
    internal bool Move => From is not null && Blockers.Count == 0;
}

internal enum CoreInstallMoveOutcome
{
    // The folder is in Core's place and the old path is a junction to it.
    Moved,
    // Nothing changed: the install is where it was.
    NotMoved,
    // The folder moved, the junction failed and moving it back failed too. The install works from Core's place (the
    // setup rewrites what it can); exact-path references to the old folder are broken until repointed.
    MovedWithoutLink
}

internal sealed record CoreInstallMoveChange(string Kind, string Name, string? Before, string? After);

internal sealed record CoreInstallMoveRecord(
    string From,
    string To,
    string Version,
    DateTimeOffset MovedAt,
    CoreInstallMoveOutcome Outcome,
    List<CoreInstallMoveChange> Changes);

internal static class CoreInstallMove
{
    internal const string MoveFlag = "--move-install";
    internal const string RecordFolderName = "install-move";
    internal const string RecordName = "move.json";

    private static readonly JsonSerializerOptions Json = new()
    {
        WriteIndented = true,
        Converters = { new JsonStringEnumConverter() }
    };

    // ---------- the decision ----------

    internal static CoreInstallMovePlan Plan(CoreInstallMoveFacts facts)
    {
        string to = CoreInstallLocation.DefaultDirectory(facts.LocalAppData);
        string? target = CoreInstallLocation.Normalize(to);
        string? installed = CoreInstallLocation.Normalize(facts.InstalledRoot);
        // A fresh install, or one already in Core's folder: nothing to move.
        if (installed is null || (target is not null && SamePath(installed, target))) return new(null, to, Array.Empty<CoreInstallMoveBlocker>());

        var blockers = new List<CoreInstallMoveBlocker>();
        if (CoreInstallLocation.Normalize(CoreInstallLocation.LegacyDefaultDirectory(facts.LocalAppData)) is not { } legacy || !SamePath(installed, legacy))
            blockers.Add(CoreInstallMoveBlocker.CustomFolder);
        if (facts.InstalledIsLink) blockers.Add(CoreInstallMoveBlocker.AlreadyMoved);
        if (!facts.Enabled) blockers.Add(CoreInstallMoveBlocker.Off);
        if (facts.Rollback) blockers.Add(CoreInstallMoveBlocker.Rollback);
        if (facts.TargetHasEntries) blockers.Add(CoreInstallMoveBlocker.TargetInUse);
        if (target is null || !char.ToUpperInvariant(target[0]).Equals(char.ToUpperInvariant(installed[0])))
            blockers.Add(CoreInstallMoveBlocker.OtherVolume);
        // Core Repair offers the kept copy when it is older than the running Core. After this setup the running Core is at
        // least the installed version, so a kept copy no newer than that one is always offered (an update keeps the
        // installed version itself; a repair keeps whatever the last update kept).
        if (CoreRollback.Compare(facts.KeptVersion, facts.InstalledVersion) is not <= 0)
            blockers.Add(CoreInstallMoveBlocker.NoRollbackCopy);
        // Mark IV safety net: no migration without a fresh, verified data backup and a passed automated check. (The gate's
        // own rollback test is the one above.)
        if (facts.SafetyBlockers.Any(blocker => blocker is CoreSafetyBlocker.NoDataBackup or CoreSafetyBlocker.DataBackupStale or CoreSafetyBlocker.DataBackupDamaged))
            blockers.Add(CoreInstallMoveBlocker.NoDataBackup);
        if (facts.SafetyBlockers.Any(blocker => blocker is CoreSafetyBlocker.NoSmokeTest or CoreSafetyBlocker.SmokeTestOtherVersion or CoreSafetyBlocker.SmokeTestFailed))
            blockers.Add(CoreInstallMoveBlocker.SmokeTestNotPassed);
        return new(installed, to, blockers);
    }

    // ---------- the move ----------

    // Moves `from` to `to` and leaves a link at `from`. createLink(linkPath, targetPath) makes the junction and answers
    // whether it exists and points at the target. `to` may exist only as an empty folder (the setup checked).
    internal static CoreInstallMoveOutcome Execute(string from, string to, Func<string, string, bool> createLink, Action<string>? log = null)
    {
        try
        {
            if (Directory.Exists(to))
            {
                if (Directory.EnumerateFileSystemEntries(to).Any()) { log?.Invoke("Install move: the target holds files."); return CoreInstallMoveOutcome.NotMoved; }
                Directory.Delete(to);
            }
            Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(to))!);
            Directory.Move(from, to);
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException)
        {
            // A file in use, a locked folder: the rename did not happen, so nothing changed.
            log?.Invoke("Install move: the folder stays where it is: " + error.Message);
            return CoreInstallMoveOutcome.NotMoved;
        }

        bool linked;
        try { linked = createLink(from, to); }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException or InvalidOperationException or System.ComponentModel.Win32Exception)
        {
            log?.Invoke("Install move: the link at the old folder failed: " + error.Message);
            linked = false;
        }
        if (linked) return CoreInstallMoveOutcome.Moved;

        try
        {
            if (Directory.Exists(from) && IsLink(from)) Directory.Delete(from);
            Directory.Move(to, from);
            log?.Invoke("Install move: undone, the folder is back where it was.");
            return CoreInstallMoveOutcome.NotMoved;
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException)
        {
            log?.Invoke("Install move: could not be undone: " + error.Message);
            return CoreInstallMoveOutcome.MovedWithoutLink;
        }
    }

    // A directory junction made by cmd's mklink /J, which needs no elevation (unlike a symbolic link). It counts only
    // when the link exists afterwards and points at the target.
    internal static bool CreateJunction(string link, string target)
    {
        if (!OperatingSystem.IsWindows()) return false;
        foreach (char c in link + target) if (c == '"' || char.IsControl(c)) return false;
        using Process? process = Process.Start(new ProcessStartInfo("cmd.exe", $"/d /c mklink /J \"{link}\" \"{target}\"")
        {
            UseShellExecute = false, CreateNoWindow = true, RedirectStandardOutput = true, RedirectStandardError = true
        });
        if (process is null) return false;
        process.StandardOutput.ReadToEnd();
        process.StandardError.ReadToEnd();
        if (!process.WaitForExit(15000)) { try { process.Kill(); } catch (InvalidOperationException) { } return false; }
        return process.ExitCode == 0 && IsForwardingLink(link, target);
    }

    internal static bool IsLink(string path)
    {
        try { return (File.GetAttributes(path) & FileAttributes.ReparsePoint) != 0; }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException) { return false; }
    }

    // True when `link` is a junction or symbolic link to `target` (the forwarding link a move leaves). Used by the
    // uninstaller, which removes only such a link, never a real folder.
    internal static bool IsForwardingLink(string link, string target)
    {
        try
        {
            var info = new DirectoryInfo(link);
            if (!info.Exists || (info.Attributes & FileAttributes.ReparsePoint) == 0 || info.LinkTarget is not { } pointed) return false;
            string resolved = Path.GetFullPath(Path.IsPathRooted(pointed) ? pointed : Path.Combine(Path.GetDirectoryName(info.FullName)!, pointed));
            // mklink /J stores the target with the \??\ prefix; LinkTarget strips it on .NET 8, but be safe.
            if (resolved.StartsWith(@"\??\", StringComparison.Ordinal)) resolved = resolved[4..];
            return Same(resolved, Path.GetFullPath(target));
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException or ArgumentException) { return false; }
    }

    // ---------- the record ----------

    internal static string RecordFolder(string localAppData) => Path.Combine(localAppData, "Playhub", RecordFolderName);

    // Writes move.json (staged, then renamed into place). Shortcut backups the setup copies before rewriting a .lnk live
    // next to it, in BackupFolder.
    internal static void WriteRecord(string folder, CoreInstallMoveRecord record)
    {
        Directory.CreateDirectory(folder);
        string path = Path.Combine(folder, RecordName), staged = path + ".incoming";
        File.WriteAllText(staged, JsonSerializer.Serialize(record, Json));
        File.Move(staged, path, overwrite: true);
    }

    internal static CoreInstallMoveRecord? ReadRecord(string folder)
    {
        try
        {
            string path = Path.Combine(folder, RecordName);
            return File.Exists(path) ? JsonSerializer.Deserialize<CoreInstallMoveRecord>(File.ReadAllText(path), Json) : null;
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException or JsonException) { return null; }
    }

    internal static string BackupFolder(string folder) => Path.Combine(folder, "backup");

    // Windows paths, compared as Windows does (the planner is pure, so its tests run anywhere).
    private static bool SamePath(string a, string b) => string.Equals(a.TrimEnd('\\'), b.TrimEnd('\\'), StringComparison.OrdinalIgnoreCase);

    // Paths on this machine's file system.
    private static bool Same(string a, string b) =>
        string.Equals(a.TrimEnd('\\', '/'), b.TrimEnd('\\', '/'), OperatingSystem.IsWindows() ? StringComparison.OrdinalIgnoreCase : StringComparison.Ordinal);
}
