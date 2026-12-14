using System;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Threading.Tasks;
using Microsoft.Win32;

namespace PlayhubSetup;

public enum SetupMode { Install, Uninstall }

public sealed record InstallOptions(
    string InstallDir,
    bool DesktopShortcut,
    bool StartMenuShortcut,
    string Language,
    bool PreserveExistingShortcuts = false,
    // Mark IV safety net: launched by Core Repair's "Go back" with --rollback; the only way to install over a newer Core.
    bool Rollback = false,
    // Mark IV door: --move-install asks for the folder move while RelocateLegacyInstall is off (a TV trial). The move
    // still happens only when every condition holds (Shared/CoreInstallMove.cs, docs/eternal/IDENTITY.md).
    bool MoveInstall = false,
    // 3.4.3 (docs/eternal/UPDATES.md): --update --unattended, started by the agent from the TV: no window and nothing
    // that waits for the desktop (no permission prompt for the controller driver).
    bool Unattended = false);

// An older setup run over a newer Core without --rollback (docs/eternal/SAFETY-NET.md).
public sealed class OlderVersionException(string installed) : Exception("Core " + installed + " is newer than this setup.")
{
    public string Installed { get; } = installed;
}

/// <summary>
/// Installazione/disinstallazione per-utente. Le dipendenze macchina incluse
/// usano separatamente il loro setup firmato e il consenso Windows.
/// Registra l'app in "App installate" così è disinstallabile dal menu Start.
/// </summary>
public static class Installer
{
    // Internal name: process name and the pre-Mark IV shortcut names. The install folder and the
    // uninstall key are Core's since Mark IV (Shared/CoreInstallLocation.cs, docs/eternal/REBRAND.md).
    public const string AppName = "Playhub";
    // Name the user sees in Installed apps, the Start menu and on the desktop.
    public const string DisplayName = global::Playhub.Shared.EternalRelease.DisplayName;
    public const string AppVersion = global::Playhub.Shared.EternalRelease.Version;
    // Shown as "Publisher" in Installed apps only. The file metadata (Company) and the
    // copyright keep Andrea Sgarro (LoZazaMastro), the upstream author.
    public const string Publisher = global::Playhub.Shared.EternalRelease.MakerName;
    public const string AppExeName = "Playhub.exe";
    public const string UninstallerName = "unins-playhub.exe";

    private const string UninstallKey = Playhub.Shared.CoreInstallLocation.UninstallKey;
    private const string LegacyUninstallKey = Playhub.Shared.CoreInstallLocation.LegacyUninstallKey;

    // %LOCALAPPDATA%\Programs\Eternal\Core: where a new install goes.
    public static string DefaultInstallDir =>
        Playhub.Shared.CoreInstallLocation.DefaultDirectory(Playhub.Shared.CoreInstallLocation.LocalAppData());

    // Moving an existing install out of Programs\Playhub (Shared/CoreInstallMove.cs) is implemented but off by
    // default: the folder is renamed in one step and a junction is left at the old path, so Steam shortcuts of imported
    // games (<install>\Playhub.GameSession.exe --game, an exact path only Big Picture can change) keep launching. What
    // is not proven yet is how Steam, the agent and the Steam companion see a game wrapper started through that
    // junction: they compare the wrapper's image path with the install folder. docs/eternal/IDENTITY.md lists the TV
    // checks; turn this on only after they pass. Until then an update keeps an existing install where it is (only its
    // uninstall key moves to Core's name), --move-install runs the move on demand, and a new install goes to Core's folder.
    internal static readonly bool RelocateLegacyInstall = false;

    // Mark IV door: a hidden copy of the pre-Mark IV uninstall key (Playhub, SystemComponent=1, so Installed apps shows
    // one entry) with the real InstallLocation. Setups, agents and plugins from before the door read only that key: a
    // Core Repair rollback to one of them, or an old component, still finds this install. Kept for one release after
    // the first Mark IV release; the uninstaller removes it.
    internal static readonly bool KeepHiddenLegacyKey = true;

    // A shortcut's file name is the name Windows shows for it.
    private static string StartMenuShortcut =>
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), DisplayName + ".lnk");

    private static string DesktopShortcut =>
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), DisplayName + ".lnk");

    // Names written by Playhub 3.0 and Eternal Core before the rebrand.
    private static string LegacyStartMenuShortcut =>
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), AppName + ".lnk");

    private static string LegacyDesktopShortcut =>
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), AppName + ".lnk");

    private static string StartupShortcut =>
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Startup), AppName + ".lnk");

    // ----------------------------------------------------------------- INSTALL
    public static async Task<ControllerDriverInstallResult> InstallAsync(InstallOptions options, IProgress<(double Percent, string Status)> progress)
    {
        return await Task.Run(() =>
        {
            // Mark IV safety net (docs/eternal/SAFETY-NET.md): an older Core goes over a newer one only with --rollback,
            // checked before anything is stopped or changed.
            string? installed = ReadInstalledVersion(options.InstallDir);
            if (Playhub.Shared.CoreRollback.Gate(installed, AppVersion, options.Rollback) == Playhub.Shared.CoreSetupGate.RefuseOlder)
                throw new OlderVersionException(installed ?? "");
            progress.Report((0.02, Loc.T("Preparing")));
            StopRunningPlayhub();
            Directory.CreateDirectory(options.InstallDir);
            // The installed unins-playhub.exe is the previous version's whole setup: kept for one-step rollback before the
            // payload (and, at the end, this setup's own copy) replaces it. Never during a rollback; a failure never stops
            // the update.
            if (Playhub.Shared.CoreRollback.ShouldKeep(installed, AppVersion, options.Rollback))
                KeepPreviousInstaller(installed!, options.InstallDir);
            using var storeMaintenance = RetiredStoreLibrary.Quiesce(options.InstallDir);
            bool agentStopped = StopRunningGamingModeForPayload(options.InstallDir);
            // Mark IV safety net (docs/eternal/SAFETY-NET.md): a dated, verified copy of Core's user data before every update,
            // with Core and its agent stopped, so the state files are quiet. A failure never stops the update; it only keeps
            // the migrations below from running (CoreSafetyGate).
            var dataBackup = BackUpDataBeforeUpdate(installed, options.Rollback);
            // Mark IV door: Programs\Playhub moves to Core's folder here, all or nothing, with everything stopped and the
            // rollback copy kept; the old path becomes a junction to the new one. The rest is an update in place there.
            var move = MoveLegacyInstall(options, installed, dataBackup);
            if (move is not null) options = options with { InstallDir = move.To };
            ExtractPayload(options.InstallDir, progress);
            RetiredStoreLibrary.RemovePayload(options.InstallDir, message => Debug.WriteLine(message));
            Playhub.Shared.EditorialPhotoMigration.Prune(options.InstallDir, message => Debug.WriteLine(message));

            var controller = ControllerDriverDependency.Ensure(options.InstallDir,
                () => progress.Report((0.85, Loc.T("InstallingControllerSupport"))), allowElevation: !options.Unattended);

            progress.Report((0.89, Loc.T("InstallingGamingMode")));
            PreserveChainFreeOptIn();
            InstallOrUpdateGamingModeSilently(options.InstallDir, agentStopped);
            // 3.5.4 (item 3): the frame counter for Core's performance overlay: the user joins Performance Log Users once
            // (one elevation prompt, attended installs only; FrameCounterGroup.cs). Never stops the install.
            FrameCounterGroup.Ensure(attended: !options.Unattended);

            BundledPlayhubMaintenance.MaintainInstalledAsync(options.InstallDir)
                .GetAwaiter().GetResult();

            BundledLaunchCurtainMaintenance.MaintainInstalledAsync(options.InstallDir)
                .GetAwaiter().GetResult();

            var exePath = Path.Combine(options.InstallDir, AppExeName);
            var iconPath = Path.Combine(options.InstallDir, "Assets", "Brand", "Playhub.ico");
            if (!File.Exists(iconPath)) iconPath = exePath;

            progress.Report((0.90, Loc.T("CreatingShortcuts")));
            // A moved install: shortcuts and Run entries that start something in the old folder now
            // start the same file in the new one, before the identity steps below look for exePath.
            if (move is not null) RetargetLegacyLaunchers(move);
            // Rename our own old "Playhub" shortcuts (arguments and pins inside them are kept).
            // A shortcut that points elsewhere is not ours and is left alone.
            Playhub.Shared.ShellIdentity.MoveOwnedShortcut(LegacyStartMenuShortcut, StartMenuShortcut, exePath, message => Debug.WriteLine(message));
            Playhub.Shared.ShellIdentity.MoveOwnedShortcut(LegacyDesktopShortcut, DesktopShortcut, exePath, message => Debug.WriteLine(message));
            if (!options.PreserveExistingShortcuts)
            {
                if (options.StartMenuShortcut)
                    Shortcuts.Create(StartMenuShortcut, exePath, options.InstallDir, iconPath);
                if (options.DesktopShortcut)
                    Shortcuts.Create(DesktopShortcut, exePath, options.InstallDir, iconPath);
            }
            // Updates preserve shortcut choices and arguments while repairing only owned app identity/icon metadata.
            Playhub.Shared.ShellIdentity.UpdateOwnedShortcut(StartMenuShortcut, exePath, iconPath, message => Debug.WriteLine(message));
            Playhub.Shared.ShellIdentity.UpdateOwnedShortcut(DesktopShortcut, exePath, iconPath, message => Debug.WriteLine(message));

            progress.Report((0.95, Loc.T("Registering")));
            CopySelfAsUninstaller(options.InstallDir);
            WriteUninstallRegistry(UninstallKey, options.InstallDir, exePath, hidden: false);
            // Core's key is written. Playhub's stays only as the hidden copy (one Installed apps entry).
            try
            {
                if (KeepHiddenLegacyKey) WriteUninstallRegistry(LegacyUninstallKey, options.InstallDir, exePath, hidden: true);
                else Registry.CurrentUser.DeleteSubKeyTree(LegacyUninstallKey, throwOnMissingSubKey: false);
            }
            catch (Exception error) when (error is IOException or UnauthorizedAccessException or System.Security.SecurityException)
            { Debug.WriteLine("Legacy uninstall key: " + error.Message); }
            SetAppLanguage(options.Language);

            // The move record: where the install was, where it is, and the old value of everything rewritten.
            if (move is not null) WriteMoveRecord(move);

            progress.Report((1.0, Loc.T("DoneTitle")));
            return controller;
        });
    }

    // The installed Core's version; null when there is none. The installed unins-playhub.exe is the setup that last ran,
    // so its own version wins (after a rollback by a setup from before Mark IV only Playhub's key was rewritten). Then
    // Core's key, then Playhub's: an install from before Mark IV has only Playhub's, and without it an update from there
    // would neither keep the rollback copy nor apply the downgrade guard.
    public static string? ReadInstalledVersion(string? installDir = null)
    {
        try
        {
            string? uninstaller = installDir is null ? null : Path.Combine(installDir, UninstallerName);
            if (uninstaller is not null && File.Exists(uninstaller)
                && Playhub.Shared.CoreRollback.LeadingVersion(FileVersionInfo.GetVersionInfo(uninstaller).ProductVersion) is { } fileVersion)
                return fileVersion;
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException or ArgumentException) { }
        foreach (string name in new[] { UninstallKey, LegacyUninstallKey })
        {
            try
            {
                if (Registry.CurrentUser.OpenSubKey(name)?.GetValue("DisplayVersion") is string version && version.Length > 0)
                    return version;
            }
            catch (Exception error) when (error is System.Security.SecurityException or UnauthorizedAccessException or IOException) { }
        }
        return null;
    }

    // installDir is where the installed unins-playhub.exe lives: the target folder, or the old folder of an install this
    // update moves (its copy is read before that folder is retired).
    private static void KeepPreviousInstaller(string installedVersion, string installDir)
    {
        try
        {
            string uninstaller = Path.Combine(installDir, UninstallerName);
            if (!File.Exists(uninstaller)) return;
            // The file's own version wins over the registry's when both are readable: it is what is being kept.
            string version = Playhub.Shared.CoreRollback.LeadingVersion(FileVersionInfo.GetVersionInfo(uninstaller).ProductVersion) ?? installedVersion;
            if (Playhub.Shared.CoreRollback.Compare(version, AppVersion) is not < 0) return;
            string root = Playhub.Shared.CoreRollback.Root(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData));
            var kept = Playhub.Shared.CoreRollback.Keep(root, uninstaller, version, DateTimeOffset.Now);
            Debug.WriteLine(kept is null ? $"Rollback: Core {version} was not kept (not a Core setup, or too little room)." : $"Rollback: Core {kept.Version} kept ({kept.Sha256}).");
        }
        catch (Exception error)
        {
            Debug.WriteLine("Rollback: the previous installer could not be kept: " + error.Message);
        }
    }

    // A copy of Core's user data (CoreDataBackup) before this setup replaces an installed Core of another version: reason
    // "update", or "rollback" for Core Repair's going back; the data is labelled with the installed version, so going back
    // to that version can offer it. Null for a fresh install, a repair of the same version, or a backup that was refused.
    private static Playhub.Shared.CoreDataBackupInfo? BackUpDataBeforeUpdate(string? installedVersion, bool rollback)
    {
        string? installed = Playhub.Shared.CoreRollback.Normalize(installedVersion);
        if (installed is null || Playhub.Shared.CoreRollback.Compare(installed, AppVersion) == 0) return null;
        try
        {
            var made = Playhub.Shared.CoreDataBackup.Create(Playhub.Shared.CoreDataBackup.UserBackupRoot(), Playhub.Shared.CoreDataBackup.UserRoots(),
                DateTimeOffset.Now, rollback ? "rollback" : "update", coreVersion: installed);
            Debug.WriteLine(made.Ok ? $"Data backup: {made.Backup!.Name} ({made.Backup.Files} files, verified)." : $"Data backup: not made ({made.Code} {made.Detail}).");
            return made.Ok ? made.Backup : null;
        }
        catch (Exception error)
        {
            Debug.WriteLine("Data backup: failed: " + error.Message);
            return null;
        }
    }

    private static void PreserveChainFreeOptIn()
    {
        // Nessuna migrazione automatica finche' il backend non copre le API reali.
        // CreateNew preserva anche un opt-in scritto contemporaneamente dall'utente.
        string directory = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "GamingMode");
        Directory.CreateDirectory(directory);
        string path = Path.Combine(directory, "chain-free-engine.json");
        try
        {
            using var stream = new FileStream(path, FileMode.CreateNew, FileAccess.Write);
            JsonSerializer.Serialize(stream, new { enabled = false });
        }
        catch (IOException) when (File.Exists(path)) { }
    }

    // Marcatore in coda all'exe self-extracting: [payload][Int64 lunghezza]["PLHB"].
    private static readonly byte[] PayloadMagic = { (byte)'P', (byte)'L', (byte)'H', (byte)'B' };
    private const int FooterSize = 12; // 8 (lunghezza) + 4 (magic)

    private static void ExtractPayload(string installDir, IProgress<(double, string)> progress)
    {
        // 1) Payload appeso in coda al nostro stesso eseguibile (setup single-file).
        var self = Environment.ProcessPath;
        if (!string.IsNullOrEmpty(self) && File.Exists(self) &&
            TryExtractAppendedPayload(self, installDir, progress))
        {
            return;
        }

        // 2) payload.zip accanto all'eseguibile.
        var baseDir = AppContext.BaseDirectory;
        var sideZip = Path.Combine(baseDir, "payload.zip");
        if (File.Exists(sideZip))
        {
            using var fs = File.OpenRead(sideZip);
            ExtractZip(fs, installDir, progress);
            return;
        }

        // 3) Modalità sviluppo: copia la cartella dist_publish accanto al setup.
        var devFolder = Path.Combine(baseDir, "dist_publish");
        if (Directory.Exists(devFolder))
        {
            CopyDirectory(devFolder, installDir, progress);
            return;
        }

        throw new FileNotFoundException(Loc.T("PackageError"));
    }

    private static bool TryExtractAppendedPayload(string exePath, string installDir,
        IProgress<(double, string)> progress)
    {
        using var fs = File.Open(exePath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite);
        if (fs.Length <= FooterSize) return false;

        fs.Seek(-FooterSize, SeekOrigin.End);
        var footer = new byte[FooterSize];
        fs.ReadExactly(footer);
        if (footer[8] != PayloadMagic[0] || footer[9] != PayloadMagic[1] ||
            footer[10] != PayloadMagic[2] || footer[11] != PayloadMagic[3])
        {
            return false;
        }

        long length = BitConverter.ToInt64(footer, 0);
        if (length <= 0 || length > fs.Length - FooterSize)
            throw new InvalidDataException(Loc.T("PackageError"));

        fs.Seek(-(FooterSize + length), SeekOrigin.End);
        var buffer = new byte[length];
        fs.ReadExactly(buffer);
        using var ms = new MemoryStream(buffer, writable: false);
        ExtractZip(ms, installDir, progress);
        return true;
    }

    private static void ExtractZip(Stream zipStream, string destDir, IProgress<(double, string)> progress)
    {
        using var archive = new ZipArchive(zipStream, ZipArchiveMode.Read);
        var destination = Path.GetFullPath(destDir).TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar);
        var prefix = destination + Path.DirectorySeparatorChar;
        var entries = archive.Entries.Select(entry =>
        {
            var target = Path.GetFullPath(Path.Combine(destination, entry.FullName));
            if (!target.StartsWith(prefix, StringComparison.OrdinalIgnoreCase))
                throw new InvalidDataException("The update contains a path outside its installation directory.");
            return (Entry: entry, Target: target, Relative: Path.GetRelativePath(destination, target));
        }).ToList();
        var work = Path.Combine(Path.GetDirectoryName(destination)!, ".playhub-update-" + Guid.NewGuid().ToString("N"));
        var staged = Path.Combine(work, "staged");
        var backup = Path.Combine(work, "backup");
        var replaced = new List<(string Target, string? Backup)>();
        var createdDirectories = new List<string>();
        var preserveRecovery = false;

        void EnsureDirectory(string path)
        {
            if (Directory.Exists(path)) return;
            var parent = Path.GetDirectoryName(path);
            if (parent is not null && !Directory.Exists(parent)) EnsureDirectory(parent);
            Directory.CreateDirectory(path);
            createdDirectories.Add(path);
        }

        try
        {
            // Validate and extract the whole package before replacing existing files.
            Directory.CreateDirectory(staged);
            foreach (var item in entries)
            {
                var file = Path.Combine(staged, item.Relative);
                if (string.IsNullOrEmpty(item.Entry.Name)) Directory.CreateDirectory(file);
                else
                {
                    Directory.CreateDirectory(Path.GetDirectoryName(file)!);
                    item.Entry.ExtractToFile(file, overwrite: false);
                }
            }

            var total = Math.Max(1, entries.Count);
            var done = 0;
            foreach (var item in entries)
            {
                if (string.IsNullOrEmpty(item.Entry.Name)) EnsureDirectory(item.Target);
                else
                {
                    EnsureDirectory(Path.GetDirectoryName(item.Target)!);
                    string? original = null;
                    if (File.Exists(item.Target))
                    {
                        original = Path.Combine(backup, item.Relative);
                        Directory.CreateDirectory(Path.GetDirectoryName(original)!);
                        File.Move(item.Target, original);
                    }
                    replaced.Add((item.Target, original));
                    File.Move(Path.Combine(staged, item.Relative), item.Target);
                }
                done++;
                progress.Report((0.05 + 0.83 * done / total, Loc.T("CopyingFiles")));
            }
        }
        catch (Exception installError)
        {
            var errors = new List<Exception>();
            foreach (var item in replaced.AsEnumerable().Reverse())
            {
                try
                {
                    if (File.Exists(item.Target)) File.Delete(item.Target);
                    if (item.Backup is not null) File.Move(item.Backup, item.Target);
                }
                catch (Exception error) { errors.Add(error); }
            }
            foreach (var directory in createdDirectories.AsEnumerable().Reverse())
            {
                try { Directory.Delete(directory, recursive: false); } catch { }
            }
            if (errors.Count > 0)
            {
                preserveRecovery = true;
                throw new AggregateException("Update failed. Recovery files retained at " + backup,
                    new[] { installError }.Concat(errors));
            }
            throw;
        }
        finally
        {
            if (!preserveRecovery && Directory.Exists(work)) Directory.Delete(work, recursive: true);
        }
    }

    private static void CopyDirectory(string source, string dest, IProgress<(double, string)> progress)
    {
        var files = Directory.GetFiles(source, "*", SearchOption.AllDirectories);
        var total = files.Length == 0 ? 1 : files.Length;
        var done = 0;
        foreach (var file in files)
        {
            var rel = Path.GetRelativePath(source, file);
            var target = Path.Combine(dest, rel);
            Directory.CreateDirectory(Path.GetDirectoryName(target)!);
            File.Copy(file, target, overwrite: true);
            done++;
            progress.Report((0.05 + 0.83 * done / total, Loc.T("CopyingFiles")));
        }
    }

    private static void SetAppLanguage(string languageCode)
    {
        if (string.IsNullOrWhiteSpace(languageCode)) return;
        try
        {
            var dir = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "Playhub");
            Directory.CreateDirectory(dir);
            var file = Path.Combine(dir, "settings.json");

            JsonObject obj = File.Exists(file)
                ? JsonNode.Parse(File.ReadAllText(file)) as JsonObject ?? new JsonObject()
                : new JsonObject();

            obj["Language"] = languageCode;
            File.WriteAllText(file, obj.ToJsonString(new JsonSerializerOptions { WriteIndented = true }));
        }
        catch
        {
            // L'installazione non deve fallire se non si riesce a scrivere la lingua.
        }
    }

    public static string ReadAppLanguage()
    {
        try
        {
            var file = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),
                "Playhub", "settings.json");
            if (!File.Exists(file)) return "en";

            var obj = JsonNode.Parse(File.ReadAllText(file)) as JsonObject;
            var language = obj?["Language"]?.GetValue<string>()?.Trim().ToLowerInvariant();
            return Loc.Languages.Any(item =>
                string.Equals(item.Code, language, StringComparison.OrdinalIgnoreCase))
                    ? language!
                    : "en";
        }
        catch
        {
            return "en";
        }
    }

    private static void CopySelfAsUninstaller(string installDir)
    {
        try
        {
            var self = Environment.ProcessPath;
            if (string.IsNullOrEmpty(self) || !File.Exists(self)) return;
            var target = Path.Combine(installDir, UninstallerName);
            File.Copy(self, target, overwrite: true);
        }
        catch
        {
            // Non bloccare l'installazione se la copia dell'uninstaller fallisce.
        }
    }

    // hidden: SystemComponent=1 keeps the key out of Installed apps (the pre-Mark IV copy); the visible key never has it.
    private static void WriteUninstallRegistry(string keyPath, string installDir, string exePath, bool hidden)
    {
        using var key = Registry.CurrentUser.CreateSubKey(keyPath);
        if (key is null) return;
        if (hidden) key.SetValue("SystemComponent", 1, RegistryValueKind.DWord);
        else key.DeleteValue("SystemComponent", throwOnMissingValue: false);

        var uninstaller = Path.Combine(installDir, UninstallerName);
        key.SetValue("DisplayName", DisplayName);
        key.SetValue("DisplayVersion", AppVersion);
        key.SetValue("Publisher", Publisher);
        key.SetValue("DisplayIcon", exePath);
        key.SetValue("InstallLocation", installDir);
        key.SetValue("UninstallString", $"\"{uninstaller}\" --uninstall");
        key.SetValue("QuietUninstallString", $"\"{uninstaller}\" --uninstall --silent");
        key.SetValue("NoModify", 1, RegistryValueKind.DWord);
        key.SetValue("NoRepair", 1, RegistryValueKind.DWord);
        key.SetValue("EstimatedSize", DirectorySizeKb(installDir), RegistryValueKind.DWord);
    }

    private static int DirectorySizeKb(string dir)
    {
        try
        {
            long bytes = Directory.GetFiles(dir, "*", SearchOption.AllDirectories)
                .Sum(f => new FileInfo(f).Length);
            return (int)Math.Min(int.MaxValue, bytes / 1024);
        }
        catch
        {
            return 0;
        }
    }

    public static void LaunchApp(string installDir)
    {
        var exe = Path.Combine(installDir, AppExeName);
        if (File.Exists(exe))
        {
            Process.Start(new ProcessStartInfo(exe) { UseShellExecute = true, WorkingDirectory = installDir });
        }
    }

    // ------------------------------------------------- INSTALL FOLDER (Mark IV)
    // Folder the setup window proposes and an update installs into: where Core is installed now (Core's registered
    // folder, else a pre-Mark IV install), else Core's default folder. Whether an install in Programs\Playhub then moves
    // is decided inside InstallAsync (MoveLegacyInstall), with everything stopped.
    public static string InitialInstallDir()
    {
        if (Playhub.Shared.CoreInstallLocation.ReadRegistered(legacy: false) is { } registered && Directory.Exists(registered)
            && !Playhub.Shared.CoreInstallMove.IsLink(registered))
            return registered;
        if (FindLegacyInstall(DefaultInstallDir) is { } legacy)
            return legacy;
        return DefaultInstallDir;
    }

    // A pre-Mark IV install (Playhub's registered folder, else Programs\Playhub) holding Playhub.exe,
    // that is neither the target folder nor inside it or around it; null when there is none.
    private static string? FindLegacyInstall(string installDir)
    {
        string target = Path.GetFullPath(installDir).TrimEnd('\\');
        string?[] candidates =
        {
            Playhub.Shared.CoreInstallLocation.ReadRegistered(legacy: true),
            Playhub.Shared.CoreInstallLocation.LegacyDefaultDirectory(Playhub.Shared.CoreInstallLocation.LocalAppData())
        };
        foreach (string? candidate in candidates)
        {
            string? root = Playhub.Shared.CoreInstallLocation.Normalize(candidate);
            if (root is null) continue;
            string full = Path.GetFullPath(root).TrimEnd('\\');
            if (full.Equals(target, StringComparison.OrdinalIgnoreCase)
                || target.StartsWith(full + "\\", StringComparison.OrdinalIgnoreCase)
                || full.StartsWith(target + "\\", StringComparison.OrdinalIgnoreCase)) continue;
            try
            {
                if (File.Exists(Path.Combine(full, AppExeName))
                    && (File.GetAttributes(full) & FileAttributes.ReparsePoint) == 0) return full;
            }
            catch (Exception error) when (error is IOException or UnauthorizedAccessException) { }
        }
        return null;
    }

    // The folder move (Shared/CoreInstallMove.cs, docs/eternal/IDENTITY.md). Null when nothing moved: the update then
    // goes into options.InstallDir as before. Called with Core and its agent stopped and the rollback copy kept.
    private static Playhub.Shared.CoreInstallMoveRecord? MoveLegacyInstall(InstallOptions options, string? installedVersion, Playhub.Shared.CoreDataBackupInfo? dataBackup)
    {
        try
        {
            string local = Playhub.Shared.CoreInstallLocation.LocalAppData();
            string current = Path.GetFullPath(options.InstallDir).TrimEnd('\\');
            string? root = File.Exists(Path.Combine(current, AppExeName)) ? current : null;
            string target = DefaultInstallDir;
            bool targetHasEntries;
            try { targetHasEntries = Directory.Exists(target) && Directory.EnumerateFileSystemEntries(target).Any(); }
            catch (Exception error) when (error is IOException or UnauthorizedAccessException) { targetHasEntries = true; }
            // Mark IV safety net: the move is a migration, so it runs only through CoreSafetyGate: this run's verified data
            // backup, the rollback copy kept above, and the last automated check passed on the installed Core.
            string? kept = Playhub.Shared.CoreRollback.Read(Playhub.Shared.CoreRollback.Root(local))?.Version;
            var safety = Playhub.Shared.CoreSafetyGate.Check(new Playhub.Shared.CoreSafetyFacts(
                InstalledVersion: Playhub.Shared.CoreRollback.Normalize(installedVersion),
                Now: DateTimeOffset.Now,
                BackupAt: dataBackup?.CreatedAt,
                BackupVerified: dataBackup?.Hashed == true,
                KeptVersion: kept,
                Smoke: Playhub.Shared.CoreSafetyGate.ReadSmoke(GamingModeConfigDirectory())));
            if (safety.Count > 0) Debug.WriteLine("Safety net: " + Playhub.Shared.CoreSafetyGate.Describe(safety) + ".");
            var facts = new Playhub.Shared.CoreInstallMoveFacts(
                Enabled: RelocateLegacyInstall || options.MoveInstall,
                Rollback: options.Rollback,
                LocalAppData: local,
                InstalledRoot: root,
                InstalledIsLink: root is not null && Playhub.Shared.CoreInstallMove.IsLink(root),
                TargetHasEntries: targetHasEntries,
                InstalledVersion: installedVersion,
                KeptVersion: kept,
                SafetyBlockers: safety);
            var plan = Playhub.Shared.CoreInstallMove.Plan(facts);
            if (plan.From is null) return null;
            if (!plan.Move)
            {
                Debug.WriteLine("Install move: not now (" + string.Join(", ", plan.Blockers) + ").");
                return null;
            }
            var outcome = Playhub.Shared.CoreInstallMove.Execute(plan.From, plan.To, Playhub.Shared.CoreInstallMove.CreateJunction, message => Debug.WriteLine(message));
            if (outcome == Playhub.Shared.CoreInstallMoveOutcome.NotMoved) return null;
            return new Playhub.Shared.CoreInstallMoveRecord(plan.From, plan.To, AppVersion, DateTimeOffset.Now, outcome,
                new List<Playhub.Shared.CoreInstallMoveChange>());
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException or ArgumentException)
        {
            Debug.WriteLine("Install move: skipped: " + error.Message);
            return null;
        }
    }

    private static void WriteMoveRecord(Playhub.Shared.CoreInstallMoveRecord move)
    {
        try { Playhub.Shared.CoreInstallMove.WriteRecord(Playhub.Shared.CoreInstallMove.RecordFolder(Playhub.Shared.CoreInstallLocation.LocalAppData()), move); }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException) { Debug.WriteLine("Install move record: " + error.Message); }
    }

    // Shortcuts (Start menu, desktop, Startup, taskbar pins) and HKCU Run values that start a file
    // in the old folder are pointed at the same file in the new one. Arguments, hotkeys and pins
    // inside a shortcut are kept. Anything that points elsewhere is not ours and is left alone.
    // Per-app Windows settings keyed by an executable's path (compatibility layers, graphics
    // preference) are copied to the new path; the old values stay. Every change goes into the move
    // record, with a copy of each rewritten shortcut in the record's backup folder.
    private static void RetargetLegacyLaunchers(Playhub.Shared.CoreInstallMoveRecord move)
    {
        string legacyDir = move.From, installDir = move.To;
        string? Map(string path) => Playhub.Shared.CoreInstallLocation.MapIntoNewRoot(path, legacyDir, installDir);
        string backup = Playhub.Shared.CoreInstallMove.BackupFolder(Playhub.Shared.CoreInstallMove.RecordFolder(Playhub.Shared.CoreInstallLocation.LocalAppData()));
        string appData = Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData);
        string[] folders =
        {
            Environment.GetFolderPath(Environment.SpecialFolder.Programs),
            Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory),
            Environment.GetFolderPath(Environment.SpecialFolder.Startup),
            Path.Combine(appData, "Microsoft", "Internet Explorer", "Quick Launch", "User Pinned", "TaskBar"),
            Path.Combine(appData, "Microsoft", "Internet Explorer", "Quick Launch", "User Pinned", "StartMenu")
        };
        int index = 0;
        foreach (string folder in folders)
        {
            try
            {
                if (string.IsNullOrEmpty(folder) || !Directory.Exists(folder)) continue;
                foreach (string link in Directory.GetFiles(folder, "*.lnk", SearchOption.TopDirectoryOnly))
                {
                    Directory.CreateDirectory(backup);
                    string copy = Path.Combine(backup, (index++).ToString(System.Globalization.CultureInfo.InvariantCulture) + "-" + Path.GetFileName(link));
                    File.Copy(link, copy, overwrite: true);
                    if (Playhub.Shared.ShellIdentity.RetargetShortcut(link, Map, message => Debug.WriteLine(message)))
                        move.Changes.Add(new("shortcut", link, copy, link));
                    else
                        File.Delete(copy);
                }
            }
            catch (Exception error) when (error is IOException or UnauthorizedAccessException) { Debug.WriteLine("Shortcut move: " + error.Message); }
        }

        try
        {
            using var run = Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Run", writable: true);
            if (run is not null)
                foreach (string name in run.GetValueNames())
                {
                    if (run.GetValueKind(name) is not (RegistryValueKind.String or RegistryValueKind.ExpandString)) continue;
                    string before = run.GetValue(name, null, RegistryValueOptions.DoNotExpandEnvironmentNames) as string ?? "";
                    string? moved = Playhub.Shared.CoreInstallLocation.RetargetCommand(Environment.ExpandEnvironmentVariables(before), legacyDir, installDir);
                    if (moved is null) continue;
                    run.SetValue(name, moved, RegistryValueKind.String);
                    move.Changes.Add(new("run", name, before, moved));
                }
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException or System.Security.SecurityException)
        { Debug.WriteLine("Startup entry move: " + error.Message); }

        // Values named by an executable's full path: copied to the new path, never removed from the old one.
        foreach (string keyPath in new[]
        {
            @"Software\Microsoft\Windows NT\CurrentVersion\AppCompatFlags\Layers",
            @"Software\Microsoft\DirectX\UserGpuPreferences"
        })
        {
            try
            {
                using var key = Registry.CurrentUser.OpenSubKey(keyPath, writable: true);
                if (key is null) continue;
                foreach (string name in key.GetValueNames())
                {
                    if (Map(name) is not { } mapped || key.GetValue(mapped) is not null) continue;
                    object? value = key.GetValue(name, null, RegistryValueOptions.DoNotExpandEnvironmentNames);
                    if (value is null) continue;
                    key.SetValue(mapped, value, key.GetValueKind(name));
                    move.Changes.Add(new("registry", keyPath + "\\" + mapped, null, value.ToString()));
                }
            }
            catch (Exception error) when (error is IOException or UnauthorizedAccessException or System.Security.SecurityException)
            { Debug.WriteLine("Per-app setting move: " + error.Message); }
        }
    }

    // --------------------------------------------------------------- UNINSTALL
    // Core's registered folder; else a pre-Mark IV install; else Core's default folder.
    public static string ReadInstallDir() =>
        Playhub.Shared.CoreInstallLocation.ReadRegistered(legacy: false)
            ?? Playhub.Shared.CoreInstallLocation.ReadRegistered(legacy: true)
            ?? FindLegacyInstall(DefaultInstallDir)
            ?? DefaultInstallDir;

    public static async Task UninstallAsync(
        IProgress<(double Percent, string Status)> progress,
        bool removeData = false,
        bool removeUWPHook = false)
    {
        await Task.Run(() =>
        {
            var installDir = ReadInstallDir();
            using var storeMaintenance = RetiredStoreLibrary.Quiesce(installDir);

            progress.Report((0.15, Loc.T("RemovingShortcuts")));
            SafeDelete(StartMenuShortcut);
            SafeDelete(DesktopShortcut);
            SafeDelete(LegacyStartMenuShortcut);
            SafeDelete(LegacyDesktopShortcut);
            SafeDelete(StartupShortcut);

            progress.Report((0.35, Loc.T("RemovingRegistration")));
            try { Registry.CurrentUser.DeleteSubKeyTree(UninstallKey, throwOnMissingSubKey: false); } catch { }
            try { Registry.CurrentUser.DeleteSubKeyTree(LegacyUninstallKey, throwOnMissingSubKey: false); } catch { }

            // Gaming Mode è integrato in Playhub: va SEMPRE rimosso (agente,
            // avvio automatico, scorciatoie), come faceva il suo uninstaller.
            RemoveGamingMode();

            if (removeUWPHook)
            {
                progress.Report((0.42, Loc.T("RemovingUWPHook")));
                RemoveUWPHook();
            }

            if (removeData)
            {
                progress.Report((0.45, Loc.T("RemovingData")));
                RemoveUserData();
            }

            progress.Report((0.55, Loc.T("RemovingFiles")));
            DeleteInstallFilesExceptSelf(installDir);

            progress.Report((0.95, Loc.T("Cleanup")));
            RemoveForwardingLink(installDir);
            ScheduleFolderRemoval(installDir);

            progress.Report((1.0, Loc.T("UninstallDone")));
        });
    }

    // A moved install left a junction at Programs\Playhub pointing here: it goes with the install. Only that link is
    // removed (RemoveDirectory on a junction never touches the folder it points at); a real folder there is left alone.
    private static void RemoveForwardingLink(string installDir)
    {
        try
        {
            string legacy = Playhub.Shared.CoreInstallLocation.LegacyDefaultDirectory(Playhub.Shared.CoreInstallLocation.LocalAppData());
            if (Playhub.Shared.CoreInstallMove.IsForwardingLink(legacy, installDir)) Directory.Delete(legacy);
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException) { Debug.WriteLine("Forwarding link: " + error.Message); }
    }

    private static void DeleteInstallFilesExceptSelf(string installDir)
    {
        if (!Directory.Exists(installDir)) return;
        var self = Path.GetFullPath(Environment.ProcessPath ?? "");

        foreach (var file in Directory.GetFiles(installDir, "*", SearchOption.AllDirectories))
        {
            if (string.Equals(Path.GetFullPath(file), self, StringComparison.OrdinalIgnoreCase))
                continue; // l'uninstaller in esecuzione non può cancellare se stesso
            SafeDelete(file);
        }
    }

    private static void ScheduleFolderRemoval(string installDir)
    {
        // Un processo cmd staccato attende l'uscita dell'uninstaller e poi
        // rimuove l'intera cartella (compreso l'uninstaller stesso).
        try
        {
            var psi = new ProcessStartInfo
            {
                FileName = "cmd.exe",
                Arguments = $"/c timeout /t 2 /nobreak >nul & rmdir /s /q \"{installDir}\"{RemoveEmptyParent(installDir)}",
                CreateNoWindow = true,
                UseShellExecute = false,
                WindowStyle = ProcessWindowStyle.Hidden
            };
            Process.Start(psi);
        }
        catch
        {
        }
    }

    // Core's default folder is Programs\Eternal\Core: the empty Eternal folder goes with it.
    // rmdir without /s removes a folder only when it is empty.
    private static string RemoveEmptyParent(string installDir)
    {
        string? parent = Path.GetDirectoryName(Path.GetFullPath(installDir).TrimEnd('\\'));
        return parent is not null && string.Equals(Path.GetFullPath(installDir).TrimEnd('\\'), Path.GetFullPath(DefaultInstallDir).TrimEnd('\\'), StringComparison.OrdinalIgnoreCase)
            ? $" & rmdir \"{parent}\" 2>nul"
            : "";
    }

    // Rimozione SEMPRE eseguita del companion Gaming Mode (è parte di Playhub),
    // equivalente al suo uninstaller originale.
    private static void RemoveGamingMode()
    {
        Playhub.Shared.GamingModeInstallationPolicy.Disable(Playhub.Shared.GamingModeInstallationPolicy.DisabledMarker);
        var installation = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "GamingMode");
        try
        {
            foreach (var p in Process.GetProcessesByName("GamingMode"))
            {
                using (p)
                    try
                    {
                        if (p.SessionId != Process.GetCurrentProcess().SessionId ||
                            !Playhub.Shared.GamingModeInstallationPolicy.OwnsExecutable(p.MainModule?.FileName, installation)) continue;
                        p.Kill(); p.WaitForExit(10000);
                    }
                    catch { }
            }
        }
        catch { }

        // An optional component must not remain the Windows shell after removal.
        using (var winlogon = Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows NT\CurrentVersion\Winlogon", writable: true))
        {
            var shell = winlogon?.GetValue("Shell") as string;
            if (shell?.Contains(Path.Combine(installation, "GamingMode.exe"), StringComparison.OrdinalIgnoreCase) == true)
                winlogon!.DeleteValue("Shell", throwOnMissingValue: false);
        }

        RestoreSteamStartupMovie();

        var localAppData = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        var appData = Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData);
        var startup = Environment.GetFolderPath(Environment.SpecialFolder.Startup);
        var desktop = Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);

        DeleteDir(Path.Combine(localAppData, "GamingMode"));                 // agente installato
        SafeDelete(Path.Combine(startup, "Gaming Mode Agent.lnk"));          // avvio automatico
        SafeDelete(Path.Combine(desktop, "Gaming Mode.lnk"));               // scorciatoia desktop
        DeleteDir(Path.Combine(appData, "Microsoft", "Windows", "Start Menu", "Programs", "Gaming Mode")); // menu Start
    }

    // Eternal Core: put back the Steam startup movie Core replaced (Shared/SteamStartupMovie.cs).
    // With Steam running, config.vdf is left alone (Steam rewrites it from memory): Core's black
    // movie then stays selected and in place, which only means Big Picture still opens on black.
    private static void RestoreSteamStartupMovie()
    {
        try
        {
            using var steam = Registry.CurrentUser.OpenSubKey(@"Software\Valve\Steam");
            if (steam?.GetValue("SteamPath") is not string path || string.IsNullOrWhiteSpace(path)) return;
            string root = Path.GetFullPath(path.Replace('/', Path.DirectorySeparatorChar));
            string record = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "GamingMode",
                Playhub.Shared.SteamStartupMovie.RecordFileName);
            Playhub.Shared.SteamStartupMovie.Apply(root, record, skip: false,
                steamRunning: Process.GetProcessesByName("steam").Length > 0, openMovie: null);
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException or ArgumentException or System.Security.SecurityException or NotSupportedException) { }
    }

    internal static void StopRunningPlayhub()
    {
        var currentId = Environment.ProcessId;
        foreach (var process in Process.GetProcessesByName("Playhub"))
        {
            try
            {
                if (process.Id == currentId) continue;
                process.CloseMainWindow();
                if (!process.WaitForExit(3000))
                {
                    process.Kill(entireProcessTree: true);
                    process.WaitForExit(3000);
                }
            }
            catch
            {
                throw new IOException(Loc.T("FilesInUse"));
            }
        }
    }

    internal static bool StopRunningGamingModeForPayload(string installDir)
    {
        string installed = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "GamingMode");
        string bundled = Path.Combine(installDir, "Plugins", "Gaming Mode", "gaming-mode-win-x64");
        using var own = Process.GetCurrentProcess();
        bool stopped = false;
        foreach (var process in Process.GetProcessesByName("GamingMode"))
        {
            using (process)
            {
                try
                {
                    bool Owned() => process.Id != Environment.ProcessId && process.SessionId == own.SessionId
                        && (Playhub.Shared.GamingModeInstallationPolicy.OwnsExecutable(process.MainModule?.FileName, installed)
                            || Playhub.Shared.GamingModeInstallationPolicy.OwnsExecutable(process.MainModule?.FileName, bundled));
                    if (!Owned() || process.HasExited) continue;
                    process.CloseMainWindow();
                    if (!process.WaitForExit(3000))
                    {
                        // Re-read exact path/session after the graceful wait. Only
                        // this retained process is stopped; Steam/children stay alive.
                        if (!Owned()) throw new IOException(Loc.T("FilesInUse"));
                        process.Kill();
                        if (!process.WaitForExit(10000)) throw new IOException(Loc.T("FilesInUse"));
                    }
                    stopped = true;
                }
                catch (Exception error) when (error is InvalidOperationException or System.ComponentModel.Win32Exception
                    or UnauthorizedAccessException or System.Security.SecurityException)
                { throw new IOException(Loc.T("FilesInUse"), error); }
            }
        }
        return stopped;
    }

    // Gaming Mode è parte integrante di Playhub: quando Playhub viene installato
    // o aggiornato, il companion Gaming Mode bundlato viene installato/aggiornato
    // automaticamente (l'install.ps1 del pacchetto gestisce stop agente, copia,
    // avvio automatico e riavvio dell'agente in modo idempotente).
    private static void InstallOrUpdateGamingModeSilently(string installDir, bool restartRequired = false)
    {
        var existingExe = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "GamingMode", "GamingMode.exe");
        if (!Playhub.Shared.GamingModeInstallationPolicy.ShouldMaintainInstallation(existingExe,
            Playhub.Shared.GamingModeInstallationPolicy.DisabledMarker)) return;
        var packageDir = Path.Combine(installDir, "Plugins", "Gaming Mode", "gaming-mode-win-x64");
        var packageExe = Path.Combine(packageDir, "GamingMode.exe");
        var script = Path.Combine(packageDir, "install.ps1");
        GamingModeAgentUpdate.Ensure(packageExe, existingExe, script, () => GamingModeAgentUpdate.Start(new ProcessStartInfo
            {
                FileName = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.System),
                    "WindowsPowerShell", "v1.0", "powershell.exe"),
                Arguments = $"-NoProfile -ExecutionPolicy Bypass -File \"{script}\" -SourceDir \"{packageDir}\"",
                WorkingDirectory = packageDir,
                UseShellExecute = false,
                CreateNoWindow = true,
                WindowStyle = ProcessWindowStyle.Hidden
            }), restartRequired: restartRequired);
    }

    // %APPDATA%\GamingMode: the agent's settings folder, where the unattended update leaves its outcome.
    internal static string GamingModeConfigDirectory() =>
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "GamingMode");

    // 3.4.3: after an unattended update or rollback, Gaming Mode's agent runs, hidden, whatever happened to the install
    // (InstallOrUpdateGamingModeSilently starts it on success; a failure may have stopped it). Never a window.
    internal static void EnsureGamingModeAgentRunning()
    {
        try
        {
            string exe = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "GamingMode", "GamingMode.exe");
            if (!File.Exists(exe)) return;
            if (!Playhub.Shared.GamingModeInstallationPolicy.ShouldMaintainInstallation(exe, Playhub.Shared.GamingModeInstallationPolicy.DisabledMarker)) return;
            using var own = Process.GetCurrentProcess();
            foreach (var process in Process.GetProcessesByName("GamingMode"))
            {
                using (process)
                {
                    try { if (process.SessionId == own.SessionId && !process.HasExited) return; }
                    catch (Exception error) when (error is InvalidOperationException or System.ComponentModel.Win32Exception) { }
                }
            }
            using var started = Process.Start(new ProcessStartInfo(exe, "agent")
            {
                UseShellExecute = false,
                CreateNoWindow = true,
                WindowStyle = ProcessWindowStyle.Hidden,
                WorkingDirectory = Path.GetDirectoryName(exe)!,
            });
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException or InvalidOperationException
            or System.ComponentModel.Win32Exception or System.Security.SecurityException)
        { Debug.WriteLine("Unattended update: the agent could not be started: " + error.Message); }
    }

    private static void RemoveUWPHook()
    {
        try
        {
            foreach (var process in Process.GetProcessesByName("UWPHook"))
            {
                try { process.Kill(entireProcessTree: true); process.WaitForExit(2000); } catch { }
            }
        }
        catch { }

        var uninstaller = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),
            "Briano", "UWPHook", "uninstall.exe");
        if (!File.Exists(uninstaller)) return;

        try
        {
            using var process = Process.Start(new ProcessStartInfo
            {
                FileName = uninstaller,
                Arguments = "/S",
                WorkingDirectory = Path.GetDirectoryName(uninstaller)!,
                UseShellExecute = false,
                CreateNoWindow = true,
                WindowStyle = ProcessWindowStyle.Hidden
            });
            process?.WaitForExit(120000);
        }
        catch { }
    }

    public static string FriendlyError(Exception ex)
    {
        return ex switch
        {
            GamingModeAgentUpdateException => Loc.T("GamingModeUpdateIncomplete"),
            OlderVersionException => Loc.T("OlderVersion"),
            UnauthorizedAccessException => Loc.T("AccessDenied"),
            FileNotFoundException => Loc.T("PackageError"),
            IOException => Loc.T("FilesInUse"),
            InvalidDataException => Loc.T("PackageError"),
            _ => Loc.T("UnexpectedError")
        };
    }

    // Rimozione OPZIONALE dei dati/impostazioni (casella "Rimuovi anche i dati").
    private static void RemoveUserData()
    {
        var appData = Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData);
        var localAppData = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);

        // Dati di Playhub (settings.json, backup, downloads/cache).
        DeleteDir(Path.Combine(appData, "Playhub"));
        DeleteDir(Path.Combine(localAppData, "Playhub"));

        // Impostazioni del Gaming Mode (l'agente è già rimosso a parte).
        DeleteDir(Path.Combine(appData, "GamingMode"));
    }

    private static void DeleteDir(string dir)
    {
        try { if (Directory.Exists(dir)) Directory.Delete(dir, recursive: true); } catch { }
    }

    private static void SafeDelete(string path)
    {
        try { if (File.Exists(path)) File.Delete(path); } catch { }
    }
}
