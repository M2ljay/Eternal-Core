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

        // Disinstallazione silenziosa (QuietUninstallString da "App installate").
        if (uninstall && silent)
        {
            RunSilentUninstall();
            return;
        }

        var window = new MainWindow(uninstall ? SetupMode.Uninstall : SetupMode.Install, update, rollback, moveInstall);
        MainWindow = window;
        window.Show();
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
