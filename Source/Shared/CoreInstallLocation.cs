using System;
using System.Collections.Generic;
using System.IO;
using Microsoft.Win32;

namespace Playhub.Shared;

// Where Core is installed and how Windows lists it (Mark IV, layer 1: installing and updating).
// Core's own names are `%LOCALAPPDATA%\Programs\Eternal\Core` and the uninstall key `EternalCore`.
// Installs made before Mark IV used `Programs\Playhub` and the key `Playhub`; every reader looks at
// Core's names first and the Playhub ones second. The legacy names can go once no install is
// registered under them (docs/eternal/REBRAND.md, "Phase 2: the door").
// The executable is still Playhub.exe: renaming it is a later layer.
internal static class CoreInstallLocation
{
    internal const string UninstallRoot = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\";
    internal const string UninstallKeyName = "EternalCore";
    internal const string LegacyUninstallKeyName = "Playhub";
    internal const string UninstallKey = UninstallRoot + UninstallKeyName;
    internal const string LegacyUninstallKey = UninstallRoot + LegacyUninstallKeyName;
    internal const string InstallLocationValue = "InstallLocation";
    internal const string AppExeName = "Playhub.exe";

    internal static string DefaultDirectory(string localAppData) =>
        Path.Combine(localAppData, "Programs", "Eternal", "Core");

    internal static string LegacyDefaultDirectory(string localAppData) =>
        Path.Combine(localAppData, "Programs", "Playhub");

    // Lookup order: Core's registered folder, Core's default folder, Playhub's registered folder,
    // Playhub's default folder. Registered values that are not plain local absolute paths are skipped.
    internal static IReadOnlyList<string> Candidates(string? registered, string? legacyRegistered, string localAppData)
    {
        var result = new List<string>();
        void Add(string? path)
        {
            string? root = Normalize(path);
            if (root is not null && !result.Exists(item => item.Equals(root, StringComparison.OrdinalIgnoreCase))) result.Add(root);
        }
        Add(registered);
        Add(DefaultDirectory(localAppData));
        Add(legacyRegistered);
        Add(LegacyDefaultDirectory(localAppData));
        return result;
    }

    // The first candidate that holds an install (isInstall decides, e.g. Playhub.exe exists).
    internal static string? FindRoot(string? registered, string? legacyRegistered, string localAppData, Func<string, bool> isInstall)
    {
        foreach (string root in Candidates(registered, legacyRegistered, localAppData))
        {
            try { if (isInstall(root)) return root; }
            catch (Exception error) when (error is IOException or UnauthorizedAccessException or ArgumentException or NotSupportedException) { }
        }
        return null;
    }

    // Installed Core on this PC: the folder that holds Playhub.exe, or null.
    internal static string? FindInstalledRoot() =>
        FindRoot(ReadRegistered(legacy: false), ReadRegistered(legacy: true), LocalAppData(),
            root => File.Exists(Path.Combine(root, AppExeName)));

    internal static string LocalAppData() => Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);

    // InstallLocation under Core's key (legacy: false) or Playhub's key (legacy: true), or null.
    internal static string? ReadRegistered(bool legacy)
    {
        if (!OperatingSystem.IsWindows()) return null;
        try
        {
            using RegistryKey? key = Registry.CurrentUser.OpenSubKey(legacy ? LegacyUninstallKey : UninstallKey);
            return Normalize(key?.GetValue(InstallLocationValue, null, RegistryValueOptions.DoNotExpandEnvironmentNames) as string);
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException or System.Security.SecurityException) { return null; }
    }

    // A local absolute folder path without a trailing separator, or null.
    internal static string? Normalize(string? path)
    {
        if (string.IsNullOrWhiteSpace(path) || path.Length > 32767) return null;
        foreach (char c in path) if (char.IsControl(c) || c == '"') return null;
        string trimmed = path.Trim();
        if (trimmed.Length < 3 || !char.IsAsciiLetter(trimmed[0]) || trimmed[1] != ':' || trimmed[2] is not ('\\' or '/')) return null;
        trimmed = trimmed.Replace('/', '\\');
        while (trimmed.Length > 3 && trimmed.EndsWith('\\')) trimmed = trimmed[..^1];
        foreach (string part in trimmed[3..].Split('\\'))
            if (part is "." or "..") return null;
        return trimmed;
    }

    // The same file or folder under newRoot when path lies inside legacyRoot (or is legacyRoot);
    // otherwise null. Comparison is case-insensitive, as on Windows. Pure, for tests.
    internal static string? MapIntoNewRoot(string? path, string legacyRoot, string newRoot)
    {
        string? full = Normalize(path), from = Normalize(legacyRoot), to = Normalize(newRoot);
        if (full is null || from is null || to is null || from.Equals(to, StringComparison.OrdinalIgnoreCase)) return null;
        if (full.Equals(from, StringComparison.OrdinalIgnoreCase)) return to;
        string prefix = from.EndsWith('\\') ? from : from + "\\";
        if (!full.StartsWith(prefix, StringComparison.OrdinalIgnoreCase)) return null;
        return to.TrimEnd('\\') + "\\" + full[prefix.Length..];
    }

    // A Run-key command whose executable lies in legacyRoot, rewritten to the same executable in
    // newRoot with its arguments unchanged; null when the command does not start Core from there.
    // Handles `"C:\path\a.exe" args` and `C:\path\a.exe args` (no spaces in the path).
    internal static string? RetargetCommand(string? command, string legacyRoot, string newRoot)
    {
        if (string.IsNullOrWhiteSpace(command)) return null;
        string text = command.Trim();
        string exe, rest;
        bool quoted = text[0] == '"';
        if (quoted)
        {
            int end = text.IndexOf('"', 1);
            if (end < 0) return null;
            exe = text[1..end];
            rest = text[(end + 1)..];
        }
        else
        {
            int space = text.IndexOf(' ');
            exe = space < 0 ? text : text[..space];
            rest = space < 0 ? "" : text[space..];
        }
        if (!exe.EndsWith(".exe", StringComparison.OrdinalIgnoreCase)) return null;
        string? mapped = MapIntoNewRoot(exe, legacyRoot, newRoot);
        if (mapped is null) return null;
        return (quoted || mapped.Contains(' ') ? "\"" + mapped + "\"" : mapped) + rest;
    }
}
