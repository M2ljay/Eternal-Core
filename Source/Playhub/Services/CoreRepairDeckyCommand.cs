using System;
using System.IO;
using System.Text.Json;
using System.Threading.Tasks;

namespace Playhub.Services;

/// <summary>
/// Eternal Core Mark III: headless "Update Decky" for Core Repair. The Gaming Mode agent
/// starts <c>Playhub.exe decky-update &lt;id&gt;</c> and waits for the receipt; the install
/// itself is the app's own verified Decky installer, unchanged.
/// </summary>
public static class CoreRepairDeckyCommand
{
    // line (3.5.8): the Steam update's Decky swap names the Eternal-Gauntlet line (3 or 4) to put in place
    // (Playhub.exe decky-update <id> <line>); without it, the usual Update Decky for this Steam.
    public static async Task RunAsync(Guid requestId, int? line = null)
    {
        var folder = Path.Combine(AppPaths.LocalDataRoot, "CoreRepair");
        Directory.CreateDirectory(folder);
        var receipt = Path.Combine(folder, requestId.ToString("N") + ".json");
        object result;
        try
        {
            var installer = new DeckyInstallerService();
            var message = line is int major ? await installer.InstallGauntletLineAsync(major) : await installer.InstallOrUpdateLatestAsync();
            result = new { ok = true, message };
        }
        catch (Exception error)
        {
            Diag.Crash("Core Repair Decky update", error);
            result = new { ok = false, message = error.Message };
        }
        var temporary = receipt + ".tmp";
        await File.WriteAllTextAsync(temporary, JsonSerializer.Serialize(result));
        File.Move(temporary, receipt, true);
    }
}
