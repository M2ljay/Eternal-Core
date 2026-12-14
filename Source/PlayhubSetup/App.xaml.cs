using System;
using System.Linq;
using System.Windows;
using Playhub.Shared;

namespace PlayhubSetup;

public partial class App : Application
{
    protected override void OnStartup(StartupEventArgs e)
    {
        base.OnStartup(e);

        // 3.5.4 (item 3): the elevated copy Core Setup starts to add the user to Performance Log Users (FrameCounterGroup.cs).
        // No window; the exit code is Windows' answer.
        if (FrameCounterAccess.HasFlag(e.Args))
        {
            string? sid = FrameCounterAccess.SidFromArgs(e.Args);
            Shutdown(sid is null ? 87 : FrameCounterGroup.Grant(sid));
            return;
        }

        var uninstall = e.Args.Any(a =>
            a.Equals("--uninstall", StringComparison.OrdinalIgnoreCase) ||
            a.Equals("/uninstall", StringComparison.OrdinalIgnoreCase));
        var silent = e.Args.Any(a =>
            a.Equals("--silent", StringComparison.OrdinalIgnoreCase) ||
            a.Equals("/silent", StringComparison.OrdinalIgnoreCase));
        var update = e.Args.Any(a =>
            a.Equals("--update", StringComparison.OrdinalIgnoreCase) ||
            a.Equals("/update", StringComparison.OrdinalIgnoreCase));
        // Mark IV safety net (docs/eternal/SAFETY-NET.md): only Core Repair's "Go back" passes --rollback, which is what
        // lets this setup install over a newer Core.
        var rollback = CoreRollback.HasFlag(e.Args, CoreRollback.RollbackFlag);
        // Mark IV door (docs/eternal/IDENTITY.md): asks for the folder move while it is off by default.
        var moveInstall = CoreRollback.HasFlag(e.Args, CoreInstallMove.MoveFlag);

        // Mark IV safety net (docs/eternal/SAFETY-NET.md): the agent's "restore Core's settings" (alone, or before going back
        // with --rollback-after). No window; the outcome goes to core-data-restore-result.json.
        if (!uninstall && CoreRollback.HasFlag(e.Args, CoreUpdateFlow.UnattendedFlag) && DataRestore.BackupName(e.Args) is { } restore)
        {
            int code = DataRestore.Run(restore, CoreRollback.HasFlag(e.Args, DataRestore.RollbackAfterFlag));
            Shutdown(code);
            return;
        }

        // Disinstallazione silenziosa (QuietUninstallString da "App installate").
        if (uninstall && silent)
        {
            RunSilentUninstall();
            return;
        }

        // 3.4.3 (docs/eternal/UPDATES.md): the TV's update and rollback. No window at all: the agent started this setup
        // from Big Picture, nobody is at the desktop to press Finish. The outcome goes to core-update-result.json and
        // Gaming Mode's agent is running again at the end, success or not.
        if (update && !uninstall && CoreRollback.HasFlag(e.Args, CoreUpdateFlow.UnattendedFlag))
        {
            RunUnattendedUpdate(rollback, moveInstall);
            return;
        }

        var window = new MainWindow(uninstall ? SetupMode.Uninstall : SetupMode.Install, update, rollback, moveInstall);
        MainWindow = window;
        window.Show();
    }

    private async void RunUnattendedUpdate(bool rollback, bool moveInstall)
    {
        string language = Installer.ReadAppLanguage();
        Loc.Lang = language;
        string installDir = Installer.InitialInstallDir();
        string? from = Installer.ReadInstalledVersion(installDir);
        CoreUpdateResult result;
        try
        {
            await Installer.InstallAsync(new InstallOptions(installDir, DesktopShortcut: false, StartMenuShortcut: false, language,
                PreserveExistingShortcuts: true, Rollback: rollback, MoveInstall: moveInstall, Unattended: true), new Progress<(double, string)>());
            result = new CoreUpdateResult(Installer.AppVersion, from, true, null, DateTimeOffset.Now, rollback);
        }
        catch (Exception error)
        {
            result = new CoreUpdateResult(Installer.AppVersion, from, false, CoreUpdateFlow.ErrorCode(error), DateTimeOffset.Now, rollback);
        }
        try { CoreUpdateFlow.Write(Installer.GamingModeConfigDirectory(), result); }
        catch (Exception error) when (error is System.IO.IOException or UnauthorizedAccessException) { }
        // Whatever happened, Gaming Mode's agent is back: the setup stopped it, and Big Picture needs it to show the
        // outcome (a failed update otherwise leaves the TV without Core until the next sign-in).
        Installer.EnsureGamingModeAgentRunning();
        Shutdown(result.Ok ? 0 : 1);
    }

    private async void RunSilentUninstall()
    {
        try
        {
            await Installer.UninstallAsync(new Progress<(double, string)>());
        }
        catch
        {
        }
        Shutdown();
    }
}
