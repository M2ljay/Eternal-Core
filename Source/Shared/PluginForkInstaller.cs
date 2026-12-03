using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Text.Json;

namespace Playhub.Shared;

// Eternal Core 3.4.2 (docs/eternal/PLUGIN-UPDATES.md): the desktop app's install of a fork's verified release ZIP. In Big
// Picture Core hands the same ZIP to Decky's own install route, where Eternal-Gauntlet's transactional install
// (eternal_install.py) runs; this is the same transaction for the desktop, where Big Picture may not be open:
//
// 1. extract into <homebrew>\plugins.gauntlet-staging\<transaction>\new\<folder> (Gauntlet's own staging folder, next to
//    plugins\, never inside it), checked again: one top folder, the fork's folder, plugin.json naming the fork;
// 2. the previous version (the folder whose plugin.json carries the same name, as Decky finds it, and a broken leftover
//    in the target folder) is stopped and moved aside to <transaction>\old\;
// 3. the new folder is renamed into plugins\; if that fails every moved folder is put back;
// 4. the transaction is deleted. An interrupted one is what Gauntlet's recover() restores at Decky's next start (it puts
//    a moved-aside folder back only where nothing took its place).
//
// A fork's old folder under another plugin name (romm-dock beside eternal-collector) is not touched: Core Health offers
// to put it away once the fork's own migration is done (ForkRenameCleanup in the agent).
public sealed record ForkInstallResult(string Folder, IReadOnlyList<string> Replaced);

public static class PluginForkInstaller
{
    public const string StagingFolderName = "plugins.gauntlet-staging";

    public static string StagingRoot(string pluginsPath) =>
        Path.Combine(Path.GetDirectoryName(Path.TrimEndingDirectorySeparator(Path.GetFullPath(pluginsPath)))!, StagingFolderName);

    // Installs `zipPath` (already checked by PluginForkUpdateChecker.DownloadAsync; checked again here) for `fork`.
    // `stop` is called with each folder about to be moved aside (the app stops the plugin's own processes).
    // Throws ForkUpdateException("layout" | "install", ...) with nothing in plugins\ changed.
    public static ForkInstallResult Install(string zipPath, string expectedSha256, ProtectedPluginFork fork, string pluginsPath,
        Action<string>? stop = null, Action<string>? log = null)
    {
        if (!fork.HasReleaseChannel) throw new ForkUpdateException("no-release", $"{fork.DisplayName} has no release channel.");
        if (!string.Equals(PluginForkUpdateChecker.HashFile(zipPath), expectedSha256, StringComparison.OrdinalIgnoreCase))
            throw new ForkUpdateException("sha256-mismatch", "The zip changed since it was checked.");
        using (var check = File.OpenRead(zipPath))
            if (PluginForkUpdates.CheckLayout(check, fork) is { } problem) throw new ForkUpdateException("layout", problem);
        Directory.CreateDirectory(pluginsPath);
        var transaction = Path.Combine(StagingRoot(pluginsPath), Guid.NewGuid().ToString("N"));
        var newRoot = Path.Combine(transaction, "new");
        var oldRoot = Path.Combine(transaction, "old");
        Directory.CreateDirectory(newRoot);
        var moved = new List<string>();
        try
        {
            ExtractChecked(zipPath, newRoot);
            var staged = Path.Combine(newRoot, fork.Folder);
            if (ManifestName(Path.Combine(staged, "plugin.json")) != fork.PluginName)
                throw new ForkUpdateException("layout", "plugin.json changed after extraction.");
            var target = Path.Combine(pluginsPath, fork.Folder);
            var aside = new List<string>();
            var previous = FindPluginFolder(pluginsPath, fork.PluginName);
            if (previous is not null) aside.Add(previous);
            if (!aside.Contains(fork.Folder, StringComparer.OrdinalIgnoreCase) && Directory.Exists(target))
            {
                var other = ManifestName(Path.Combine(target, "plugin.json"));
                if (other is not null && other != fork.PluginName)
                    throw new ForkUpdateException("install", $"The folder {fork.Folder} belongs to another plugin ({other}).");
                aside.Add(fork.Folder);
            }
            Directory.CreateDirectory(oldRoot);
            try
            {
                foreach (var folder in aside)
                {
                    var source = Path.Combine(pluginsPath, folder);
                    if (!Directory.Exists(source)) continue;
                    stop?.Invoke(source);
                    Directory.Move(source, Path.Combine(oldRoot, folder));
                    moved.Add(folder);
                }
                Directory.Move(staged, target);
            }
            catch (Exception error) when (error is IOException or UnauthorizedAccessException)
            {
                var stuck = new List<string>();
                foreach (var folder in Enumerable.Reverse(moved))
                {
                    try { Directory.Move(Path.Combine(oldRoot, folder), Path.Combine(pluginsPath, folder)); }
                    catch (Exception restore) when (restore is IOException or UnauthorizedAccessException) { stuck.Add(folder); }
                }
                if (stuck.Count > 0)
                {
                    log?.Invoke($"Plugin updates: {fork.DisplayName}: could not put {string.Join(", ", stuck)} back; Decky's next start restores it from {oldRoot}.");
                    // Never delete the only copy of a plugin: the transaction stays for Gauntlet's recover().
                    transaction = "";
                }
                throw new ForkUpdateException("install", $"{fork.DisplayName} could not be moved into place ({error.GetType().Name}); the previous version was kept.");
            }
            log?.Invoke($"Plugin updates: {fork.DisplayName} installed into plugins\\{fork.Folder}" + (moved.Count == 0 ? "." : $", replacing {string.Join(", ", moved)}."));
            return new ForkInstallResult(fork.Folder, moved);
        }
        finally
        {
            if (transaction.Length > 0)
            {
                try { DeleteTree(transaction); }
                catch (Exception error) when (error is IOException or UnauthorizedAccessException)
                {
                    log?.Invoke($"Plugin updates: {transaction} could not be deleted yet ({error.GetType().Name}); Decky's next start cleans it.");
                }
                try { if (Directory.Exists(StagingRoot(pluginsPath)) && !Directory.EnumerateFileSystemEntries(StagingRoot(pluginsPath)).Any()) Directory.Delete(StagingRoot(pluginsPath)); }
                catch (Exception error) when (error is IOException or UnauthorizedAccessException) { }
            }
        }
    }

    // Extracts entry by entry, each path checked to stay inside `root`.
    private static void ExtractChecked(string zipPath, string root)
    {
        var full = Path.GetFullPath(root) + Path.DirectorySeparatorChar;
        using var archive = ZipFile.OpenRead(zipPath);
        foreach (var entry in archive.Entries)
        {
            var relative = entry.FullName.Replace('\\', '/');
            var destination = Path.GetFullPath(Path.Combine(root, relative));
            if (!destination.StartsWith(full, StringComparison.Ordinal)) throw new ForkUpdateException("layout", $"{entry.FullName} escapes the folder.");
            if (relative.EndsWith('/')) { Directory.CreateDirectory(destination); continue; }
            Directory.CreateDirectory(Path.GetDirectoryName(destination)!);
            entry.ExtractToFile(destination, overwrite: false);
        }
    }

    // Decky's own rule (browser.find_plugin_folder): the folder whose plugin.json name is `name`.
    public static string? FindPluginFolder(string pluginsPath, string name)
    {
        if (!Directory.Exists(pluginsPath)) return null;
        foreach (var folder in Directory.EnumerateDirectories(pluginsPath).OrderBy(folder => folder, StringComparer.OrdinalIgnoreCase))
            if (ManifestName(Path.Combine(folder, "plugin.json")) == name) return Path.GetFileName(folder);
        return null;
    }

    internal static string? ManifestName(string path)
    {
        try
        {
            if (!File.Exists(path) || new FileInfo(path).Length > 256 * 1024) return null;
            var bytes = File.ReadAllBytes(path);
            ReadOnlyMemory<byte> json = bytes.Length >= 3 && bytes[0] == 0xEF && bytes[1] == 0xBB && bytes[2] == 0xBF ? bytes.AsMemory(3) : bytes;
            using var document = JsonDocument.Parse(json);
            return document.RootElement.ValueKind == JsonValueKind.Object && document.RootElement.TryGetProperty("name", out var name) &&
                name.ValueKind == JsonValueKind.String ? name.GetString() : null;
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException or JsonException) { return null; }
    }

    // Like Gauntlet's rmtree: read-only files are made writable first (Windows refuses to delete them otherwise).
    private static void DeleteTree(string path)
    {
        if (!Directory.Exists(path)) return;
        foreach (var file in Directory.EnumerateFiles(path, "*", SearchOption.AllDirectories))
        {
            try { File.SetAttributes(file, FileAttributes.Normal); } catch (Exception error) when (error is IOException or UnauthorizedAccessException) { }
        }
        Directory.Delete(path, recursive: true);
    }
}
