using Microsoft.UI.Xaml;
using Microsoft.UI.Dispatching;
using Microsoft.UI.Windowing;
using Playhub.Services;
using System;
using System.Threading.Tasks;
using System.Runtime.InteropServices;
using System.Linq;

namespace Playhub;

public partial class App : Application
{
    private Window? _window;
    private readonly SingleInstanceService _singleInstance = new();
    private bool _launchStarted;

    public App()
    {
        // Playhub is a dark application. Set the application theme before
        // loading XAML resources or constructing any page; otherwise Windows
        // light mode can materialize light card brushes that remain in place
        // even after the window itself is switched to dark mode.
        Diag.Step("App ctor begin");
        DeckyInstallerService.PairingLog = Diag.Step;
#if PLAYHUB_UI_REVIEW
        // Capture the originating managed error before DispatcherQueue converts
        // a callback failure into a native fail-fast. Private review builds only.
        int invalidArgumentDiagnostics = 0;
        AppDomain.CurrentDomain.FirstChanceException += (_, e) =>
        {
            if ((e.Exception.HResult == unchecked((int)0x80070057) || e.Exception.HResult == unchecked((int)0x80004002) || e.Exception is InvalidCastException) &&
                System.Threading.Interlocked.Increment(ref invalidArgumentDiagnostics) <= 12)
                Diag.Crash("Review first-chance UI interop", e.Exception);
        };
#endif
        // Handler globali: catturano le eccezioni gestite da QUALUNQUE thread (non
        // solo il thread UI) e i Task non osservati. I crash NATIVI non sono
        // intercettabili da .NET: per quelli servono i breadcrumb di Diag.Step.
        AppDomain.CurrentDomain.UnhandledException += (_, e) =>
            Diag.Crash("AppDomain.UnhandledException (terminating=" + e.IsTerminating + ")", e.ExceptionObject);
        System.Threading.Tasks.TaskScheduler.UnobservedTaskException += (_, e) =>
        {
            Diag.Crash("TaskScheduler.UnobservedTaskException", e.Exception);
            e.SetObserved();
        };

        RequestedTheme = ApplicationTheme.Dark;
        InitializeComponent();
        UnhandledException += (_, args) =>
        {
            Diag.Crash("Application.UnhandledException", args.Exception);
            // Intenzionale: l'app non deve crashare per un'eccezione UI non gestita.
            args.Handled = true;
        };
        Diag.Step("App ctor end");
    }

    protected override async void OnLaunched(LaunchActivatedEventArgs args)
    {
        Diag.Step("App launch begin");
        if (_launchStarted)
        {
            ActivateMainWindow();
            return;
        }
        _launchStarted = true;
        if (await TryHandleCommandLineLaunch(args.Arguments))
        {
            Environment.Exit(Environment.ExitCode);
            return;
        }

        var dispatcher = DispatcherQueue.GetForCurrentThread();
#if PLAYHUB_UI_REVIEW
        var instanceKey = "Playhub.UiReview." + (Environment.GetEnvironmentVariable("PLAYHUB_REVIEW_SESSION") ?? "default");
#else
        const string instanceKey = "Playhub.MainWindow";
#endif
        try
        {
            if (!await _singleInstance.RegisterAsync(instanceKey, (_, _) =>
                dispatcher.TryEnqueue(() => ActivateMainWindow()), Diag.Step))
            {
                Exit();
                return;
            }
        }
        catch (Exception ex)
        {
            Diag.Crash("Single-instance activation", ex);
            Exit();
            return;
        }

        try
        {
            Diag.Step("Main-window startup begin");
            Playhub.Shared.ShellIdentity.SetMainProcess(Diag.Step);
            _window = new MainWindow();
            _window.Closed += (_, _) =>
            {
                _window = null;
                try { _singleInstance.Dispose(); }
                finally { Exit(); }
            };
            _window.Activate();
            Diag.Step("Main-window startup complete");
        }
        catch (Exception error)
        {
            Diag.Crash("Main-window startup", error);
            try { _singleInstance.Dispose(); }
            finally { Exit(); }
            return;
        }
#if PLAYHUB_UI_REVIEW
        await ((MainWindow)_window).RunUiReviewAsync();
#endif
    }

    private void ActivateMainWindow()
    {
        if (_window == null) return;
        if (_window.AppWindow.Presenter is OverlappedPresenter { State: OverlappedPresenterState.Minimized } presenter)
            presenter.Restore();
        _window.Activate();
        SetForegroundWindow(WinRT.Interop.WindowNative.GetWindowHandle(_window));
    }

    [DllImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool SetForegroundWindow(IntPtr window);

    private static async Task<bool> TryHandleCommandLineLaunch(string? arguments)
    {
        // Unpackaged WinUI can leave LaunchActivatedEventArgs.Arguments empty.
        var parsed = string.IsNullOrWhiteSpace(arguments)
            ? Environment.GetCommandLineArgs().Skip(1).ToList()
            : CommandLine.Parse(arguments);
        if (parsed.Count > 0 && string.Equals(parsed[0], "diagnostics-report", StringComparison.OrdinalIgnoreCase))
        {
            if (parsed.Count == 2 && Guid.TryParseExact(parsed[1], "N", out var requestId))
            {
                try { await SupportReportCommand.RunAsync(requestId); }
                catch (Exception error) { Diag.Crash("Diagnostic command receipt", error); }
            }
            return true;
        }
        // Mark III: the machine half of "Quiet Windows", started elevated by the app itself.
        if (parsed.Count == 2 && string.Equals(parsed[0], "couch-harden", StringComparison.OrdinalIgnoreCase))
        {
            int code = 1;
            try
            {
                string backup = Path.Combine(AppPaths.LocalDataRoot, "couch-machine.json");
                var registry = new Playhub.Shared.CouchRegistryWindows();
                if (string.Equals(parsed[1], "apply", StringComparison.OrdinalIgnoreCase))
                {
                    Playhub.Shared.CouchHardening.Apply(registry, Playhub.Shared.CouchHardening.MachineValues(registry), backup);
                    code = 0;
                    // 3.4.5 (docs/eternal/WINDOWS-UPDATES.md): the same elevation registers Core's Windows update task, so
                    // the TV can install the updates and drivers the user picks without ever asking again. Fails soft.
                    try
                    {
                        string? sid = System.Security.Principal.WindowsIdentity.GetCurrent().User?.Value;
                        if (sid is not null) Playhub.Shared.WindowsUpdateHelperWindows.Install(sid, Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData));
                    }
                    catch (Exception error) { Diag.Crash("Quiet Windows (Windows update task)", error); }
                }
                else if (string.Equals(parsed[1], "undo", StringComparison.OrdinalIgnoreCase))
                {
                    Playhub.Shared.CouchHardening.Undo(registry, true, backup);
                    code = 0;
                    try { Playhub.Shared.WindowsUpdateHelperWindows.Remove(); }
                    catch (Exception error) { Diag.Crash("Quiet Windows (Windows update task undo)", error); }
                }
            }
            catch (Exception error) { Diag.Crash("Quiet Windows (machine)", error); }
            Environment.Exit(code);
            return true;
        }
        // Console guards: the BitLocker parts that need administrator rights, started elevated by the app itself
        // from the desktop (one Windows prompt each; never at the TV). See Shared/BitLockerGuard.cs.
        if (parsed.Count is 2 or 3 && string.Equals(parsed[0], "console-guard", StringComparison.OrdinalIgnoreCase))
        {
            int code = 1;
            try
            {
                string verb = parsed[1].ToLowerInvariant();
                if (verb == "bitlocker-check" && parsed.Count == 2)
                    code = Playhub.Shared.BitLockerGuardWindows.Check(Path.Combine(AppPaths.LocalDataRoot, Playhub.Shared.BitLockerGuard.CheckFileName)) is null ? 1 : 0;
                else if (verb == "bitlocker-guard-on" && parsed.Count == 3 && Playhub.Shared.BitLockerGuard.IsUserSid(parsed[2]))
                    code = Playhub.Shared.BitLockerGuardWindows.Install(parsed[2]) ? 0 : 1;
                else if (verb == "bitlocker-guard-off" && parsed.Count == 2)
                    code = Playhub.Shared.BitLockerGuardWindows.Remove() ? 0 : 1;
            }
            catch (Exception error) { Diag.Crash("Console guards (elevated)", error); }
            Environment.Exit(code);
            return true;
        }
        // Mark III: Core Repair's "Update Decky", started headless by the Gaming Mode agent.
        if (parsed.Count > 0 && string.Equals(parsed[0], "decky-update", StringComparison.OrdinalIgnoreCase))
        {
            // 3.5.8: "decky-update <id> 3|4", the Steam update's Decky swap to a named Eternal-Gauntlet line.
            int? deckyLine = parsed.Count == 3 && parsed[2] is "3" or "4" ? parsed[2][0] - '0' : null;
            if ((parsed.Count == 2 || deckyLine is not null) && Guid.TryParseExact(parsed[1], "N", out var deckyRequest))
            {
                try { await CoreRepairDeckyCommand.RunAsync(deckyRequest, deckyLine); }
                catch (Exception error) { Diag.Crash("Core Repair Decky update receipt", error); }
            }
            return true;
        }
        // Mark IV (docs/eternal/STEAM-ONLY.md): the Xbox launch forms ("uwp-launch <AUMID>" and a bare AUMID, as UWPHook
        // passed them) went with the Xbox integration; Core then opens normally.
        return false;
    }
}
