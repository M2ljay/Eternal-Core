using Playhub.Models;
using Playhub.Shared;
using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Threading.Tasks;

namespace Playhub.Services;

// Eternal Core Mark IV: the Eternal-Gauntlet loaders Core bundles (Assets\DeckyRuntime\Gauntlet-3 and Gauntlet-4, built
// from source by the release workflow; docs/eternal/GAUNTLET.md). Each folder carries its own PACKAGE-MANIFEST.json
// (GauntletPackage), and every byte is checked against it before anything is installed. A folder that is missing or
// does not verify answers null: the installer then falls back to Decky as before (upstream 3.3.1), so a release whose
// Gauntlet build failed still installs a loader.
internal sealed class BundledGauntletRelease(string? runtimeRoot = null)
{
    internal const string RelativeRoot = "Assets/DeckyRuntime";
    private readonly string _root = Path.GetFullPath(runtimeRoot ?? Path.Combine(AppContext.BaseDirectory, RelativeRoot));

    internal sealed record Line(GauntletPackage Package, DeckyWindowsReleaseClient.Release Release);

    // The bundled line for this major, verified apart from the two loaders (checked in ReadAsync, when they are read).
    // Null when not bundled; `problem` says why a bundled one was refused.
    internal Line? Get(int major, Architecture architecture, out string? problem)
    {
        problem = null;
        if (architecture != Architecture.X64) { problem = "not an x64 PC"; return null; }
        string folder = Folder(major);
        string manifest = Path.Combine(folder, GauntletPackage.ManifestName);
        if (!File.Exists(manifest)) { problem = "not bundled"; return null; }
        DeckyFileUpgrade.RequireOrdinaryPath(manifest);
        if (new FileInfo(manifest).Length > 256 * 1024) { problem = "manifest too large"; return null; }
        var package = GauntletPackage.Parse(File.ReadAllText(manifest), major);
        if (package is null) { problem = "manifest not valid"; return null; }
        foreach (var file in package.Files)
        {
            if (file.Path is GauntletPackage.ConsoleName or GauntletPackage.BackgroundName)
            {
                if (!DeckyWindowsReleaseClient.IsAssetSize(file.Size)) { problem = "loader size not valid"; return null; }
                if (!File.Exists(PathOf(folder, file.Path))) { problem = file.Path + " missing"; return null; }
                continue;
            }
            if (!FileMatches(PathOf(folder, file.Path), file)) { problem = file.Path + " does not match its manifest"; return null; }
        }
        var console = package.File(GauntletPackage.ConsoleName)!;
        var background = package.File(GauntletPackage.BackgroundName)!;
        var release = new DeckyWindowsReleaseClient.Release(new DeckyWindowsRelease(package.Tag, package.BuiltAt),
            Asset(folder, console, DeckyFileUpgrade.ConsoleName), Asset(folder, background, DeckyFileUpgrade.BackgroundName));
        return new Line(package, release);
    }

    internal bool Owns(Uri url) => url.IsFile && !url.IsUnc &&
        Path.GetFullPath(url.LocalPath).StartsWith(Path.Combine(_root, "Gauntlet-"), StringComparison.OrdinalIgnoreCase);

    internal Task<byte[]> ReadAsync(DeckyWindowsReleaseClient.Asset asset, Architecture architecture) => Task.Run(() =>
    {
        if (architecture != Architecture.X64 || !Owns(asset.Url) || asset.Url.Host.Length != 0)
            throw new InvalidDataException("L'origine locale del loader non è valida.");
        string path = Path.GetFullPath(asset.Url.LocalPath);
        string folder = Path.GetDirectoryName(path)!;
        if (!string.Equals(Path.GetDirectoryName(folder), _root, StringComparison.OrdinalIgnoreCase) ||
            Path.GetFileName(path) != asset.InstallName)
            throw new InvalidDataException("Il file locale del loader non è valido.");
        DeckyFileUpgrade.RequireOrdinaryPath(path);
        using var stream = File.OpenRead(path);
        if (stream.Length != asset.Size) throw new InvalidDataException("La dimensione del loader incluso non è valida.");
        var bytes = new byte[asset.Size];
        stream.ReadExactly(bytes);
        if (!DeckyWindowsReleaseClient.DigestMatches(SHA256.HashData(bytes), asset.Digest) ||
            !DeckyWindowsReleaseClient.IsWindowsExecutable(bytes, architecture))
            throw new InvalidDataException("Il loader incluso non supera la verifica.");
        return bytes;
    });

    private string Folder(int major) => Path.Combine(_root, GauntletPackage.FolderName(major));

    private static string PathOf(string folder, string relative)
    {
        string path = Path.GetFullPath(Path.Combine(folder, relative.Replace('/', Path.DirectorySeparatorChar)));
        if (!path.StartsWith(folder + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase))
            throw new InvalidDataException("Percorso del loader incluso non valido.");
        DeckyFileUpgrade.RequireOrdinaryPath(path);
        return path;
    }

    private static DeckyWindowsReleaseClient.Asset Asset(string folder, GauntletPackageFile file, string installName) =>
        new(installName, new Uri(PathOf(folder, file.Path)), checked((int)file.Size), file.Sha256);

    private static bool FileMatches(string path, GauntletPackageFile file)
    {
        if (!File.Exists(path)) return false;
        using var stream = File.OpenRead(path);
        return stream.Length == file.Size && DeckyWindowsReleaseClient.DigestMatches(SHA256.HashData(stream), file.Sha256);
    }
}
