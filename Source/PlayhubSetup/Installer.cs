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
    bool Rollback = false);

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

    // Moving an existing install out of Programs\Playhub is implemented (RelocateLegacyInstall below)
    // but off. Steam's non-Steam shortcuts that Core made for store-library and Xbox games launch
    // <install>\Playhub.GameSession.exe by absolute path, and the store library's ownership file and
    // StoreHost's client checks compare those exact paths. Only Big Picture can change a Steam
    // shortcut (Steam owns shortcuts.vdf), and changing a shortcut's exe may change its app ID
    // (artwork, collections, playtime). Until a later layer repoints them, an update keeps an
    // existing install where it is; only its uninstall key moves to Core's name. A new install
    // goes to Core's folder. Turn this on in the release that repoints the Steam shortcuts.
    internal static readonly bool RelocateLegacyInstall = false;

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
            string? installed = ReadInstalledVersion();
            if (Playhub.Shared.CoreRollback.Gate(installed, AppVersion, options.Rollback) == Playhub.Shared.CoreSetupGate.RefuseOlder)
                throw new OlderVersionException(installed ?? "");
            progress.Report((0.02, Loc.T("Preparing")));
            StopRunningPlayhub();
            // An install in Programs\Playhub that this update moves to Core's folder (null when none,
            // or while RelocateLegacyInstall is off). Its store host and agent package are stopped too.
            string? legacyDir = RelocateLegacyInstall ? FindLegacyInstall(options.InstallDir) : null;
            Directory.CreateDirectory(options.InstallDir);
            // The installed unins-playhub.exe is the previous version's whole setup: kept for one-step rollback before the
            // payload (and, at the end, this setup's own copy) replaces it. Never during a rollback; a failure never stops
            // the update. A moved install's copy is still in the old folder.
            if (Playhub.Shared.CoreRollback.ShouldKeep(installed, AppVersion, options.Rollback))
                KeepPreviousInstaller(installed!, legacyDir ?? options.InstallDir);
            using var storeMaintenance = RetiredStoreLibrary.Quiesce(legacyDir ?? options.InstallDir);
            bool agentStopped = StopRunningGamingModeForPayload(options.InstallDir, legacyDir);
            ExtractPayload(options.InstallDir, progress);
            RetiredStoreLibrary.RemovePayload(options.InstallDir, message => Debug.WriteLine(message));
            Playhub.Shared.EditorialPhotoMigration.Prune(options.InstallDir, message => Debug.WriteLine(message));

            var controller = ControllerDriverDependency.Ensure(options.InstallDir,
                () => progress.Report((0.85, Loc.T("InstallingControllerSupport"))));

            progress.Report((0.89, Loc.T("InstallingGamingMode")));
            PreserveChainFreeOptIn();
            InstallOrUpdateGamingModeSilently(options.InstallDir, agentStopped);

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
            if (legacyDir is not null) RetargetLegacyLaunchers(legacyDir, options.InstallDir);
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
            WriteUninstallRegistry(options.InstallDir, exePath);
            // Core's key is written: Playhub's would be a second Installed apps entry.
            try { Registry.CurrentUser.DeleteSubKeyTree(LegacyUninstallKey, throwOnMissingSubKey: false); }
            catch (Exception error) when (error is IOException or UnauthorizedAccessException or System.Security.SecurityException)
            { Debug.WriteLine("Legacy uninstall key: " + error.Message); }
            SetAppLanguage(options.Language);

            // Only now, with the new install complete and registered, the old folder goes.
            if (legacyDir is not null) RemoveLegacyFolder(legacyDir);

            progress.Report((1.0, Loc.T("DoneTitle")));
            return controller;
        });
    }

    // The installed Core's version, as its last setup wrote it to Installed apps; null when there is none. Core's key
    // first, then Playhub's: an install from before Mark IV has only Playhub's, and without it an update from there would
    // neither keep the rollback copy nor apply the downgrade guard.
    public static string? ReadInstalledVersion()
    {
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

    private static void WriteUninstallRegistry(string installDir, string exePath)
    {
        using var key = Registry.CurrentUser.CreateSubKey(UninstallKey);
        if (key is null) return;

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
    // Folder the setup window proposes and an update installs into: Core's registered folder; else
    // an existing pre-Mark IV install, which stays where it is while RelocateLegacyInstall is off;
    // else Core's default folder.
    public static string InitialInstallDir()
    {
        if (Playhub.Shared.CoreInstallLocation.ReadRegistered(legacy: false) is { } registered && Directory.Exists(registered))
            return registered;
        if (!RelocateLegacyInstall && FindLegacyInstall(DefaultInstallDir) is { } legacy)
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

    // Shortcuts (Start menu, desktop, Startup, taskbar pins) and HKCU Run values that start a file
    // in the old folder are pointed at the same file in the new one. Arguments, hotkeys and pins
    // inside a shortcut are kept. Anything that points elsewhere is not ours and is left alone.
    private static void RetargetLegacyLaunchers(string legacyDir, string installDir)
    {
        string? Map(string path) => Playhub.Shared.CoreInstallLocation.MapIntoNewRoot(path, legacyDir, installDir);
        string appData = Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData);
        string[] folders =
        {
            Environment.GetFolderPath(Environment.SpecialFolder.Programs),
            Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory),
            Environment.GetFolderPath(Environment.SpecialFolder.Startup),
            Path.Combine(appData, "Microsoft", "Internet Explorer", "Quick Launch", "User Pinned", "TaskBar"),
            Path.Combine(appData, "Microsoft", "Internet Explorer", "Quick Launch", "User Pinned", "StartMenu")
        };
        foreach (string folder in folders)
        {
            try
            {
                if (string.IsNullOrEmpty(folder) || !Directory.Exists(folder)) continue;
                foreach (string link in Directory.GetFiles(folder, "*.lnk", SearchOption.TopDirectoryOnly))
                    if (Playhub.Shared.ShellIdentity.RetargetShortcut(link, Map, message => Debug.WriteLine(message)))
                        Debug.WriteLine("Shortcut moved to the new install folder: " + link);
            }
            catch (Exception error) when (error is IOException or UnauthorizedAccessException) { Debug.WriteLine("Shortcut move: " + error.Message); }
        }

        try
        {
            using var run = Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Run", writable: true);
            if (run is null) return;
            foreach (string name in run.GetValueNames())
            {
                if (run.GetValueKind(name) is not (RegistryValueKind.String or RegistryValueKind.ExpandString)) continue;
                string command = Environment.ExpandEnvironmentVariables(run.GetValue(name) as string ?? "");
                string? moved = Playhub.Shared.CoreInstallLocation.RetargetCommand(command, legacyDir, installDir);
                if (moved is null) continue;
                run.SetValue(name, moved, RegistryValueKind.String);
                Debug.WriteLine("Startup entry moved to the new install folder: " + name);
            }
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException or System.Security.SecurityException)
        { Debug.WriteLine("Startup entry move: " + error.Message); }
    }

    // The last step of a move, after the new install is complete and registered. The folder is
    // renamed first, so the removal is all or nothing: if any file in it is still in use, the rename
    // fails, the old folder stays whole and the next update tries again (FindLegacyInstall finds it).
    // The renamed copy is deleted now, or by a detached cmd once this setup has exited.
    private static void RemoveLegacyFolder(string legacyDir)
    {
        try
        {
            if (!Directory.Exists(legacyDir) || (File.GetAttributes(legacyDir) & FileAttributes.ReparsePoint) != 0) return;
            string parent = Path.GetDirectoryName(legacyDir)!;
            // Copies an earlier move renamed but could not delete.
            foreach (string stale in Directory.GetDirectories(parent, ".core-retired-*"))
                if ((File.GetAttributes(stale) & FileAttributes.ReparsePoint) == 0) DeleteDir(stale);
            string retired = Path.Combine(parent, ".core-retired-" + Guid.NewGuid().ToString("N"));
            Directory.Move(legacyDir, retired);
            try { Directory.Delete(retired, recursive: true); }
            catch (Exception error) when (error is IOException or UnauthorizedAccessException) { ScheduleFolderRemoval(retired); }
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException)
        { Debug.WriteLine("Old install folder kept for the next update: " + error.Message); }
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
            ScheduleFolderRemoval(installDir);

            progress.Report((1.0, Loc.T("UninstallDone")));
        });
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

    private static void StopRunningPlayhub()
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

    private static bool StopRunningGamingModeForPayload(string installDir, string? legacyDir = null)
    {
        string installed = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "GamingMode");
        string bundled = Path.Combine(installDir, "Plugins", "Gaming Mode", "gaming-mode-win-x64");
        // A moved install: the agent package in the old folder is stopped too, before that folder goes.
        string legacyBundled = legacyDir is null ? bundled : Path.Combine(legacyDir, "Plugins", "Gaming Mode", "gaming-mode-win-x64");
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
                            || Playhub.Shared.GamingModeInstallationPolicy.OwnsExecutable(process.MainModule?.FileName, bundled)
                            || Playhub.Shared.GamingModeInstallationPolicy.OwnsExecutable(process.MainModule?.FileName, legacyBundled));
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
