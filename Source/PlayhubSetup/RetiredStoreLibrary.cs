// SPDX-License-Identifier: MIT. Playhub, Copyright (c) 2026 LoZazaMastro.
using System.Diagnostics;
using System.IO.Pipes;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Security.Principal;
using System.Text;
using System.Text.Json;
using Microsoft.Win32.SafeHandles;

namespace PlayhubSetup;

// Mark IV (docs/eternal/STEAM-ONLY.md): Core is Steam only and no longer ships the store library host. An update from
// Core 3.3 can still find the old Playhub.StoreHost.exe running (downloads in progress): Quiesce asks it to checkpoint
// and exit, as the 3.3 setup did, before files change. RemovePayload then deletes the retired program folders
// (<install>\StoreLibrary with the host and the store download tools, and <install>\UWPHook). The user's store data
// under %LOCALAPPDATA%\Playhub\StoreLibrary (tokens, history, the Steam shortcut ownership file) is not touched here:
// Core Health offers the shortcut clean-up, and the rest stays until the user removes it.
internal sealed class RetiredStoreLibrary : IDisposable
{
    private readonly string leasePath;
    private readonly Guid lease = Guid.NewGuid();
    private RetiredStoreLibrary()
    {
        leasePath = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Playhub", "StoreLibrary", "maintenance-v1.json");
        // A PC that never ran the store library has no folder for it, and none is created now.
        if (!Directory.Exists(Path.GetDirectoryName(leasePath))) return;
        File.WriteAllText(leasePath, JsonSerializer.Serialize(new { protocol = 1, ownerId = lease, expiresAt = DateTimeOffset.UtcNow.AddMinutes(5) }));
    }
    internal static RetiredStoreLibrary Quiesce(string installDirectory)
    {
        var maintenance = new RetiredStoreLibrary();
        try { StopAsync(installDirectory, maintenance.lease).GetAwaiter().GetResult(); return maintenance; }
        catch { maintenance.Dispose(); throw; }
    }
    private static async Task StopAsync(string installDirectory, Guid lease)
    {
        string expected = Path.GetFullPath(Path.Combine(installDirectory, "StoreLibrary", "Playhub.StoreHost.exe"));
        var owners = new List<Process>();
        try
        {
            foreach (var candidate in Process.GetProcessesByName("Playhub.StoreHost"))
            {
                try
                {
                    if (!candidate.HasExited && StringComparer.OrdinalIgnoreCase.Equals(candidate.MainModule?.FileName, expected))
                    { _ = candidate.Handle; owners.Add(candidate); continue; }
                }
                catch (Exception e) when (e is InvalidOperationException or System.ComponentModel.Win32Exception) { }
                candidate.Dispose();
            }
            if (owners.Count == 0) return;
            string sid = WindowsIdentity.GetCurrent().User?.Value ?? throw new IOException("Store download owner is unavailable.");
            string pipe = "Playhub.StoreLibrary.v1." + Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(sid)))[..24];
            using var token = new CancellationTokenSource(TimeSpan.FromSeconds(100));
            using var channel = new NamedPipeClientStream(".", pipe, PipeDirection.InOut, PipeOptions.Asynchronous | PipeOptions.CurrentUserOnly);
            try { await channel.ConnectAsync(3000, token.Token); }
            catch (TimeoutException) when (owners.All(p => p.HasExited)) { return; }
            if (!GetNamedPipeServerProcessId(channel.SafePipeHandle, out var pid) || !owners.Any(p => p.Id == pid))
                throw new IOException("The store download host could not be confirmed.");
            var id = Guid.NewGuid();
            using var reader = new StreamReader(channel, new UTF8Encoding(false), false, 4096, true);
            using var writer = new StreamWriter(channel, new UTF8Encoding(false), 4096, true) { AutoFlush = true };
            await writer.WriteLineAsync(JsonSerializer.Serialize(new { protocol = 1, id, method = "quiesce", args = new { } }).AsMemory(), token.Token);
            var buffer = new StringBuilder();
            while (buffer.Length <= 4096)
            {
                var character = new char[1];
                if (await reader.ReadAsync(character.AsMemory(), token.Token) == 0) throw new IOException("Store downloads did not confirm their checkpoint.");
                if (character[0] == '\n') break;
                buffer.Append(character[0]);
            }
            using var reply = JsonDocument.Parse(buffer.ToString());
            if (reply.RootElement.GetProperty("protocol").GetInt32() != 1 ||
                reply.RootElement.GetProperty("id").GetGuid() != id || !reply.RootElement.GetProperty("ok").GetBoolean() ||
                !reply.RootElement.GetProperty("data").GetProperty("accepted").GetBoolean() ||
                reply.RootElement.GetProperty("data").GetProperty("ownerId").GetGuid() != lease)
                throw new IOException("Store downloads could not pause for this update.");
            foreach (var owner in owners) await owner.WaitForExitAsync(token.Token);
        }
        finally { foreach (var owner in owners) owner.Dispose(); }
    }
    // Only these two folders of this install, never a link: everything in them came from an earlier Core installer.
    internal static IReadOnlyList<string> RemovePayload(string installDirectory, Action<string>? log = null)
    {
        var removed = new List<string>();
        string root = Path.GetFullPath(installDirectory);
        foreach (string name in new[] { "StoreLibrary", "UWPHook" })
        {
            string folder = Path.Combine(root, name);
            try
            {
                var info = new DirectoryInfo(folder);
                if (!info.Exists || info.Attributes.HasFlag(FileAttributes.ReparsePoint)) continue;
                info.Delete(recursive: true);
                removed.Add(name);
            }
            catch (Exception error) when (error is IOException or UnauthorizedAccessException)
            {
                log?.Invoke($"Retired {name} folder could not be removed now: {error.Message}");
            }
        }
        return removed;
    }

    public void Dispose()
    {
        try
        {
            if (!File.Exists(leasePath)) return;
            using var json = JsonDocument.Parse(File.ReadAllText(leasePath));
            if (json.RootElement.TryGetProperty("ownerId", out var current) && current.GetGuid() == lease) File.Delete(leasePath);
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException or JsonException) { }
    }
    [DllImport("kernel32", SetLastError = true)] private static extern bool GetNamedPipeServerProcessId(SafePipeHandle pipe, out uint pid);
}
