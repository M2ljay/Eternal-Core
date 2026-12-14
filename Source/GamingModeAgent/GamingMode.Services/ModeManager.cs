using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using System.Runtime.InteropServices;
using System.Threading;
using System.Threading.Tasks;
using GamingMode.Models;

namespace GamingMode.Services;

public sealed class ModeManager
{
	private readonly AppPaths _paths;

	private readonly JsonStore _store;

	private readonly ProcessTools _processTools;

	private readonly ShellTools _shellTools;

	private readonly CursorAutoHideService _cursorAutoHide;

	private readonly GamingWindowFocusService _windowFocus;

	private readonly SystemVolumeKeyService _volumeKeys;

	private readonly FileLogger _logger;
	private readonly SemaphoreSlim _modeSwitch = new(1, 1);
	private readonly object _applyMode = new();
	private readonly SteamModeCommandState _steamModeCommands = new();
	private long _explicitDesktopRevision;
	private Func<bool>? _configuredBootGuard;
	internal bool ConfiguredBootMayProceed => _configuredBootGuard?.Invoke() ?? !SafeModeGuard.ShouldForceDesktop(_paths);
    // Private bootstrap retirement is synchronous and cannot queue behind a
    // successful Desktop transition. Never modifies the configured preference.
    internal bool WithShellBootstrapGaming(Func<bool> action)
    {
#if PLAYHUB_XBOX_SHELL_BOOTSTRAP
        if(!Monitor.TryEnter(_applyMode))return false;
        try{
            var config=_store.LoadConfig();
            if(_store.LoadState().CurrentMode!=ModeKind.Gaming||IsSystemShuttingDown()
                ||!ShellFreeOverlayTrialPolicy.MayRunWithoutExplorer(config.Gaming))return false;
            return action();
        }finally{Monitor.Exit(_applyMode);}
#else
        return false;
#endif
    }
	public event Action? ModeTransitionStarted;
	public event Action<bool>? ModeTransitionCompleted;
	public SteamModeCommand? ReadSteamModeCommand() => _steamModeCommands.Read();
	public bool AcknowledgeSteamModeCommand(long revision, string token, bool completed) =>
		_steamModeCommands.Acknowledge(revision, token, completed);

	public ModeManager(AppPaths paths, JsonStore store, ProcessTools processTools, ShellTools shellTools, CursorAutoHideService cursorAutoHide, GamingWindowFocusService windowFocus, SystemVolumeKeyService volumeKeys, FileLogger logger)
	{
		_paths = paths;
		_store = store;
		_processTools = processTools;
		_shellTools = shellTools;
		_cursorAutoHide = cursorAutoHide;
		_windowFocus = windowFocus;
		_volumeKeys = volumeKeys;
		_logger = logger;
	}

	public async Task ApplyBootModeAsync(bool isShellHost)
	{
		_logger.Info(isShellHost ? "Applying boot mode from Gaming Mode shell." : "Applying boot mode from startup agent.");
		long desktopRevision = Interlocked.Read(ref _explicitDesktopRevision);
		ModeConfig config = _store.LoadConfig();
		ModeKind? requestedNextBootMode = config.NextBootMode;
		ModeKind mode = requestedNextBootMode ?? config.DefaultMode;
		if (SafeModeGuard.ShouldForceDesktop(_paths))
		{
			SafeModeGuard.ApplySafeDefaults(config);
			_store.SaveConfig(config);
			_shellTools.RestoreExplorerShell();
			requestedNextBootMode = null;
			mode = ModeKind.Desktop;
			_logger.Info("Safe desktop bypass was triggered.");
		}
		if (config.NextBootMode.HasValue)
		{
			config.NextBootMode = null;
			_store.SaveConfig(config);
		}
		Func<bool> bootGuard = () => mode == ModeKind.Gaming &&
			Interlocked.Read(ref _explicitDesktopRevision) == desktopRevision && !SafeModeGuard.ShouldForceDesktop(_paths);
		_configuredBootGuard = bootGuard;
		var previousGuard = StartupForegroundGuard;
		StartupForegroundGuard = bootGuard;
		try
		{
		// Process and service readiness may take several seconds during Windows sign-in.
		// Keep that wait off the caller while the independent splash dispatcher paints.
		ApiResult applied = await Task.Run(() => ApplyModeAsync(mode, $"Applied {mode} at login",
			interactive: false, restoreStartupApps: false));
		if (!applied.Ok)
		{
			if (mode == ModeKind.Gaming && !bootGuard())
			{
				ApiResult desktop = await Task.Run(() => ApplyModeAsync(ModeKind.Desktop,
					"Desktop requested during startup", interactive: false, restoreStartupApps: false));
				if (!desktop.Ok) throw new InvalidOperationException("Desktop recovery failed: " + desktop.Message);
			}
			throw new InvalidOperationException("Boot mode could not be applied: " + applied.Message);
		}
		ModeKind modeKind = ((!requestedNextBootMode.HasValue) ? mode : config.DefaultMode);
		// 3.5.3 (Boot into Core): turned on from Settings > Core, the sign-in shell is never written (BootIntoCorePolicy).
		if (BootIntoCorePolicy.WriteShellAtBoot(modeKind == ModeKind.Gaming, _store.LoadConfig().Gaming.BootKeepsWindowsShell))
		{
			_shellTools.SetShellForMode(modeKind);
			_logger.Info($"Future sign-in shell set to {modeKind}.");
		}
		else _logger.Info("Boot into Core: the Windows shell is left as it is (Core starts from its startup entry).");
		}
		finally
		{
			if (ReferenceEquals(StartupForegroundGuard, bootGuard)) StartupForegroundGuard = previousGuard;
		}
	}

	// RIACCENSIONE DEI SERVIZI QUANDO L'AGENTE RIPARTE.
	//
	// Dopo ogni "installa o aggiorna" l'agente viene riavviato con il solo
	// argomento "agent", quindi non passa da ApplyBootModeAsync. Senza questo,
	// il servizio delle finestre senza bordi, i tasti del volume e la scomparsa
	// del puntatore restavano spenti anche con il PC gia' in Gaming Mode: il
	// borderless smetteva di funzionare e per riaverlo bisognava riapplicare la
	// modalita' a mano.
	//
	// Si ripristinano i servizi e, se manca, la shell necessaria ai broker.
	// Non si riavviano Steam/Explorer e non si sposta il primo piano.
	public void ResumeGamingServices()
	{
		try
		{
			ModeConfig config = _store.LoadConfig();
			if (!ShellFreeOverlayTrialPolicy.MayRunWithoutExplorer(config.Gaming) && !_processTools.StartExplorer(background: true))
				throw new InvalidOperationException("The desktop shell required by Gaming Mode overlays is unavailable.");
			_logger.Info($"Resuming Gaming Mode services after agent restart; borderless={config.Gaming.BorderlessFullscreenWindowsInGamingMode}.");
			_volumeKeys.WindowsKeyOpensMenu = config.Gaming.WindowsKeyOpensCoreMenu;
			_volumeKeys.Start();
			_windowFocus.Start(config.Gaming.BorderlessFullscreenWindowsInGamingMode);
			if (config.Gaming.AutoHideMouseCursorInGamingMode)
			{
				_cursorAutoHide.Start(config.Gaming.AutoHideMouseCursorAfterMs);
			}
		}
		catch (Exception exception)
		{
			_logger.Error("Gaming Mode services could not be resumed after the agent restart.", exception);
		}
	}

	public Task<ApiResult> ApplyModeAsync(ModeKind mode, string action, bool interactive = true, bool restoreStartupApps = true, bool updateShell = false)
	{
		if (mode == ModeKind.Desktop) Interlocked.Increment(ref _explicitDesktopRevision);
		lock (_applyMode) return ApplyMode(mode, action, interactive, restoreStartupApps, updateShell);
	}

	private Task<ApiResult> ApplyMode(ModeKind mode, string action, bool interactive, bool restoreStartupApps, bool updateShell)
	{
		ModeConfig config = _store.LoadConfig();
		ModeState modeState = _store.LoadState();
		List<string> messages = new List<string>();
		try
		{
			_windowFocus.SetPostGameReturnTransitioning(true);
			ModeTransitionStarted?.Invoke();
			if (updateShell)
			{
				_shellTools.SetShellForMode(mode);
			}
			if (mode == ModeKind.Gaming)
			{
				ApplyGamingMode(config, messages);
			}
			else
			{
				ApplyDesktopMode(config, messages, interactive, restoreStartupApps);
			}
			modeState.CurrentMode = mode;
			modeState.LastAppliedAt = DateTimeOffset.Now;
			modeState.LastAction = action;
			modeState.LastError = null;
			_store.SaveState(modeState);
			_logger.Info(action);
			ModeStatus status = GetStatus(messages);
			return Task.FromResult(ApiResult.Success(action, status));
		}
		catch (Exception ex)
		{
			modeState.LastError = ex.Message;
			_store.SaveState(modeState);
			_logger.Error($"Failed to apply {mode}.", ex);
			ModeStatus status2 = GetStatus(messages);
			return Task.FromResult(ApiResult.Failure(ex.Message, status2));
		}
		finally
		{
			_windowFocus.SetPostGameReturnTransitioning(false);
			ModeTransitionCompleted?.Invoke(_store.LoadState().CurrentMode == ModeKind.Gaming);
		}
	}

	// Mark III: Windows banners are turned off only while Gaming Mode runs (MarkIIIHost). The
	// desktop may run without the agent, so every way into it puts the user's setting back first.
	private void RestoreWindowsBanners()
	{
		try
		{
			if (Playhub.Shared.CouchHardening.SetGamingToasts(new Playhub.Shared.CouchRegistryWindows(), false, System.IO.Path.Combine(_paths.ConfigDirectory, "quiet-toasts.json")))
				_logger.Info("Windows banners back to the user's setting for the desktop.");
		}
		catch (Exception error) { _logger.Error("Windows banners could not be restored for the desktop.", error); }
	}

	public ApiResult SetDefaultMode(ModeKind mode)
	{
		try
		{
			ModeConfig modeConfig = _store.LoadConfig();
			modeConfig.DefaultMode = mode;
			modeConfig.NextBootMode = null;
			modeConfig.Gaming.BootKeepsWindowsShell = false; // 3.5.3: this route writes the shell itself
			_store.SaveConfig(modeConfig);
			_shellTools.SetShellForMode(mode);
			return ApiResult.Success($"Default startup mode set to {mode}.", GetStatus());
		}
		catch (Exception ex)
		{
			_logger.Error($"Failed to set default mode to {mode}.", ex);
			return ApiResult.Failure("Could not set default startup mode: " + ex.Message, GetStatus());
		}
	}

	// Eternal Core 3.5.3: Settings > Core > Power > Boot into Core (BootIntoCorePolicy). On: Gaming Mode at sign-in, through
	// Core's startup entry; the Windows shell is not written. Off: the desktop at sign-in, and Core's own per-user shell
	// entry (an older setup's) removed if it is there, which gives Windows its own shell back. Turning it on when it is
	// already on changes nothing, so today's startup stays as it is until the setting is used.
	internal ApiResult SetBootIntoCore(bool on, string? currentShell)
	{
		try
		{
			ModeConfig config = _store.LoadConfig();
			BootChange change = BootIntoCorePolicy.Plan(config.DefaultMode == ModeKind.Gaming, currentShell, on);
			if (!change.Changed) return ApiResult.Success(on ? "Boot into Core is already on." : "Boot into Core is already off.", GetStatus());
			config.DefaultMode = change.GamingDefault ? ModeKind.Gaming : ModeKind.Desktop;
			config.NextBootMode = null;
			config.Gaming.BootKeepsWindowsShell = change.KeepsWindowsShell;
			_store.SaveConfig(config);
			if (change.RestoreExplorerShell) _shellTools.RestoreExplorerShell();
			return ApiResult.Success(on ? "Boot into Core on: Gaming Mode starts after Windows signs in." : "Boot into Core off: Windows starts on the desktop.", GetStatus());
		}
		catch (Exception ex)
		{
			_logger.Error("Boot into Core could not be changed.", ex);
			return ApiResult.Failure("Could not change Boot into Core: " + ex.Message, GetStatus());
		}
	}

	public ApiResult SetNextBootMode(ModeKind mode)
	{
		ModeConfig modeConfig = _store.LoadConfig();
		modeConfig.NextBootMode = mode;
		_store.SaveConfig(modeConfig);
		return ApiResult.Success($"Next boot mode set to {mode}.", GetStatus());
	}

	public ApiResult RestartInMode(ModeKind mode)
	{
		if (mode == ModeKind.Desktop) RestoreWindowsBanners();
		try
		{
			ModeConfig modeConfig = _store.LoadConfig();
			modeConfig.NextBootMode = mode;
			_store.SaveConfig(modeConfig);
			_shellTools.SetShellForMode(mode);
			ModeState modeState = _store.LoadState();
			modeState.LastAction = $"Restarting into {mode} Mode";
			modeState.LastError = null;
			_store.SaveState(modeState);
			List<string> messages = new List<string>
			{
				(mode == ModeKind.Gaming) ? "Gaming shell will run after restart." : "Explorer shell will run after restart.",
				"Windows restart requested."
			};
			_shellTools.BeginRestart();
			return ApiResult.Success($"Restarting into {mode} Mode.", GetStatus(messages));
		}
		catch (Exception ex)
		{
			_logger.Error("Failed to restart Windows.", ex);
			return ApiResult.Failure("Could not restart Windows: " + ex.Message, GetStatus());
		}
	}

	internal Func<bool>? StartupForegroundGuard { get; set; }

	// 3.4.5 (docs/eternal/CORE-HEALTH.md, "Renamed plugins"): runs while Decky is not running, right before Core starts
	// it (entering Gaming Mode, Restart plugins). MarkIIIHost puts the old folders of renamed plugins away here, so two
	// copies of one plugin never load side by side. It must never throw into the start path; it is guarded anyway.
	internal Action<string>? BeforeDeckyStart { get; set; }

	private void RunBeforeDeckyStart(string why)
	{
		try { BeforeDeckyStart?.Invoke(why); }
		catch (Exception error) { _logger.Error("Before Decky starts: a step failed; Decky starts anyway.", error); }
	}

	public async Task<ApiResult> OpenSteamBigPictureAsync()
	{
		if (!await _modeSwitch.WaitAsync(0)) return ApiResult.Failure("A mode switch is already in progress.", GetStatus());
		try
		{
			var config = _store.LoadConfig();
			var open = _steamModeCommands.BeginOpen();
			using SplashScreenService curtain = new(_logger);
			using SteamThemeStartupCover theme = new(curtain, _logger, config.Gaming.SteamPath,
				Math.Min(config.Gaming.Splash.MinVisibleMs, 7000), 8000, settlingDeliveredExit: open.Command?.Kind == "barrier");
			curtain.ShowTransition(ModeKind.Gaming, config.Language, config.Gaming.Splash, failSafeCloseMs: 8000);
			if (open.Command is not null)
			{
				var settled = await SteamModeSettlement.WaitAsync(open.Completed, () => theme.CanProceed, theme.DeadlineTick);
				if (settled != SteamModeSettlementResult.Complete) return ApiResult.Failure(
					settled == SteamModeSettlementResult.Cancelled ? "Steam opening was cancelled." : "Steam could not complete the previous mode switch.", GetStatus());
			}
			if (!theme.CanProceed) return ApiResult.Failure("Steam opening was cancelled.", GetStatus());
			// This explicit request launches one URI. It never changes the current
			// session mode, Explorer, startup preferences or Winlogon configuration.
			if (!_processTools.OpenUri("steam://open/bigpicture"))
				return ApiResult.Failure("Steam could not be opened.", GetStatus());
			await theme.WaitAsync();
			return ApiResult.Success("Steam Big Picture opening requested.", GetStatus());
		}
		finally { _modeSwitch.Release(); }
	}

	public async Task<ApiResult> SwitchToModeAsync(ModeKind mode, bool forceApply = false)
	{
		if (mode == ModeKind.Desktop) Interlocked.Increment(ref _explicitDesktopRevision);
		if (!await _modeSwitch.WaitAsync(0))
			return ApiResult.Failure("A mode switch is already in progress.", GetStatus());
		try
		{
			// Una richiesta duplicata non deve riaprire l'animazione o rilanciare processi.
            var currentState = _store.LoadState();
            if (!forceApply && currentState.CurrentMode == mode && currentState.LastAppliedAt.HasValue && string.IsNullOrEmpty(currentState.LastError) && (ProcessTools.IsExplorerShellRunning() || (mode == ModeKind.Gaming && ShellFreeOverlayTrialPolicy.MayRunWithoutExplorer(_store.LoadConfig().Gaming))))
                return ApiResult.Success($"Already in {mode} Mode.", GetStatus());
            using SplashScreenService transition = new(_logger);
            SteamThemeStartupCover? themedStartup = null;
			try
			{
				// A session switch must not touch DefaultMode, NextBootMode or Winlogon.
				var transitionConfig = _store.LoadConfig();
                SteamModeCommandWait? open = null;
				if (mode == ModeKind.Gaming)
                {
                    open = _steamModeCommands.BeginOpen();
                    themedStartup = new(transition, _logger, transitionConfig.Gaming.SteamPath,
                        Math.Min(transitionConfig.Gaming.Splash.MinVisibleMs, 7000), 8000,
                        settlingDeliveredExit: open.Command?.Kind == "barrier");
                }
                transition.ShowTransition(mode, transitionConfig.Language, transitionConfig.Gaming.Splash,
                    failSafeCloseMs: mode == ModeKind.Gaming ? 8000 : 90000);
				if (themedStartup is not null)
				{
					if (open!.Command is not null)
					{
						var settled = await SteamModeSettlement.WaitAsync(open.Completed, () => themedStartup.CanProceed, themedStartup.DeadlineTick);
						if (settled != SteamModeSettlementResult.Complete) return ApiResult.Failure(
							settled == SteamModeSettlementResult.Cancelled ? "Gaming Mode opening was cancelled." : "Steam could not complete the previous mode switch.", GetStatus());
					}
					if (!themedStartup.CanProceed) return ApiResult.Failure("Gaming Mode opening was cancelled.", GetStatus());
					StartupForegroundGuard = () => themedStartup.MayLaunch;
				}
				if (mode == ModeKind.Desktop)
				{
					_windowFocus.SetPostGameReturnTransitioning(true);
					var exit = _steamModeCommands.RequestDesktop();
					// Ask the still-running frontend before changing services/shell.
					// Explorer recovery remains bounded when Steam is unavailable;
					// the same pending exit can still settle on a later native read.
					for (int attempt = 0; attempt < 24 && !exit.Completed.IsCompleted; attempt++)
						await Task.Delay(50);
					if (!exit.Completed.IsCompletedSuccessfully || !exit.Completed.Result)
						_logger.Info("Steam desktop exit is pending; continuing Explorer recovery with Decky running.");
				}
				ApiResult result = await Task.Run(() => ApplyModeAsync(mode, $"Switched to {mode} Mode", updateShell: false));
				if (result.Ok && themedStartup is not null) await themedStartup.WaitAsync();
				return result;
			}
			finally
			{
				StartupForegroundGuard = null;
				if (mode == ModeKind.Desktop) _windowFocus.SetPostGameReturnTransitioning(false);
				if (mode == ModeKind.Gaming) { themedStartup?.Dispose(); transition.CancelImmediately(); }
                else await transition.HideAsync(minVisibleMs: 700, fade: true, fadeMs: 300);
			}
		}
		finally { _modeSwitch.Release(); }
	}

	public async Task<ApiResult> RestartSteamAsync()
	{
		try
		{
			ModeConfig modeConfig = _store.LoadConfig();
			string configuredPath = modeConfig.Gaming.SteamPath ?? "";
			string[] fallbackPaths = _processTools.GetSteamFallbackPaths();
			_processTools.RestartProcesses(configuredPath, fallbackPaths.FirstOrDefault() ?? "", modeConfig.Gaming.SteamArguments, false, "steam");
			for (int launchAttempt = 0; launchAttempt < 2; launchAttempt++)
			{
				int stableTicks = 0;
				for (int attempt = 0; attempt < 30; attempt++)
				{
					if (Process.GetProcessesByName("steam").Length > 0)
					{
						stableTicks++;
						if (stableTicks >= 6)
						{
							_logger.Info("Steam restarted and remained stable without reapplying Gaming Mode.");
							return ApiResult.Success("Steam restarted.", GetStatus());
						}
					}
					else
					{
						stableTicks = 0;
					}
					await Task.Delay(500);
				}

				if (launchAttempt == 0)
				{
					_logger.Info("Steam bootstrap did not remain alive; performing one clean retry.");
					_processTools.EnsureProcess(configuredPath, fallbackPaths, modeConfig.Gaming.SteamArguments, "steam");
				}
			}
			_logger.Error("Steam did not remain alive within the restart timeout.");
			return ApiResult.Failure("Steam did not restart successfully within 30 seconds.", GetStatus());
		}
		catch (Exception ex)
		{
			_logger.Error("Failed to restart Steam.", ex);
			return ApiResult.Failure("Could not restart Steam: " + ex.Message, GetStatus());
		}
	}

	public async Task<ApiResult> RestartDeckyAsync()
	{
		ModeConfig modeConfig = _store.LoadConfig();
		_processTools.CleanupDeckyOrphanedForks();
		_processTools.EnsureDeckyPluginHelperCompatibilityServices();
		_processTools.RestartDeckyWithEnvironment(modeConfig.Gaming.DeckyPath ?? "", _processTools.GetDeckyFallbackPaths().FirstOrDefault() ?? "", "", _processTools.BuildDeckyPluginHelperEnvironment(),
			() => RunBeforeDeckyStart("restarting plugins"));
		_processTools.CleanupDeckyOrphanedForks();
		// NON si riapplica la modalita'. Prima qui c'era
		// ApplyModeAsync(Gaming): riavviare Decky faceva ripartire l'INTERA
		// procedura di ingresso in Gaming Mode, shell e Steam compresi. E' un
		// rischio sproporzionato per un'operazione che deve solo far ripartire
		// un processo. A ricaricare l'interfaccia pensa il plugin, che vive
		// dentro Steam e puo' chiedergli di rigenerare il proprio contesto.
		await Task.CompletedTask;
		return new ApiResult
		{
			Ok = true,
			Message = "Decky Loader restarted. The Steam interface will reload.",
			Status = GetStatus()
		};
	}

	public ModeStatus GetStatus(IReadOnlyCollection<string>? messages = null)
	{
		ModeConfig modeConfig = _store.LoadConfig();
		ModeState modeState = _store.LoadState();
		ModeStatus modeStatus = new ModeStatus();
		modeStatus.AgentRunning = true;
		modeStatus.CurrentMode = modeState.CurrentMode;
		modeStatus.DefaultMode = modeConfig.DefaultMode;
		modeStatus.NextBootMode = modeConfig.NextBootMode;
		modeStatus.LastAppliedAt = modeState.LastAppliedAt;
		modeStatus.LastAction = modeState.LastAction;
		modeStatus.LastError = modeState.LastError;
		ProcessState[] processes = ModeStatusProcessSnapshot.Capture(Process.GetProcesses,
			process => process.Id, process => process.ProcessName,
			process => process.MainModule?.FileName, process => process.Dispose());
		modeStatus.Steam = processes[0];
		modeStatus.Decky = processes[1];
		modeStatus.Sunshine = processes[2];
		modeStatus.Explorer = processes[3];
		modeStatus.MouseCursorAutoHide = _cursorAutoHide.Running;
		modeStatus.MouseCursorHidden = _cursorAutoHide.CursorHidden;
		modeStatus.SplashLogoPath = modeConfig.Gaming.Splash.LogoPath;
		modeStatus.ConfigPath = _paths.ConfigPath;
		modeStatus.Messages = messages?.ToArray() ?? Array.Empty<string>();
		return modeStatus;
	}

	// Mark III: while Core Repair or the Steam update job has closed Steam on purpose, the
	// Desktop safety watchdog must not read "no Steam" as "Gaming Mode broke".
	private int _steamMaintenance;
	internal bool SteamMaintenanceActive => Volatile.Read(ref _steamMaintenance) > 0;
	internal IDisposable BeginSteamMaintenance()
	{
		Interlocked.Increment(ref _steamMaintenance);
		return new SteamMaintenanceLease(this);
	}
	private sealed class SteamMaintenanceLease : IDisposable
	{
		private ModeManager? _owner;
		internal SteamMaintenanceLease(ModeManager owner) => _owner = owner;
		public void Dispose() { if (Interlocked.Exchange(ref _owner, null) is { } owner) Interlocked.Decrement(ref owner._steamMaintenance); }
	}

	public async Task RunSafetyWatchdogAsync(CancellationToken cancellationToken)
	{
		int deckyCleanupTicks = 0;
		var recovery = new DesktopRecoveryPolicy();
		Func<bool> isGaming = () => _store.LoadState().CurrentMode == ModeKind.Gaming;
		while (!cancellationToken.IsCancellationRequested)
		{
			await Task.Delay(TimeSpan.FromSeconds(5.0), cancellationToken);
			if (IsSystemShuttingDown() || SteamMaintenanceActive)
			{
				recovery.Reset();
				continue;
			}
			try
			{
			deckyCleanupTicks++;
			if (deckyCleanupTicks >= 3)
			{
				deckyCleanupTicks = 0;
				try { _processTools.CleanupDeckyOrphanedForks(); }
				catch (Exception error) { _logger.Error("Decky cleanup failed; Desktop safety remains active.", error); }
			}
				// An Explorer folder window is not the desktop shell. Recovery must
				// also work after a configuration change or a failed plugin startup.
				Task? restore = recovery.TryRestoreCurrent(_applyMode, ProcessTools.IsExplorerShellRunning,
					isGaming, IsSteamProcessRunning, IsSystemShuttingDown,
					() => ApplyModeAsync(ModeKind.Desktop, "Safety watchdog restored Desktop Mode", interactive: false, restoreStartupApps: false, updateShell: false));
				if (restore is not null) await restore;
			}
			catch (Exception error)
			{
				recovery.Reset();
				_logger.Error("Desktop safety check failed; it will retry on the next check.", error);
			}
		}
	}

	private static bool IsSteamProcessRunning()
	{
		var processes = Process.GetProcessesByName("steam");
		try { return processes.Length > 0; }
		finally { foreach (var process in processes) process.Dispose(); }
	}

	private static bool IsSystemShuttingDown()
	{
		return GetSystemMetrics(8192) != 0;
	}

	[DllImport("user32.dll")]
	private static extern int GetSystemMetrics(int nIndex);

	private void ApplyGamingMode(ModeConfig config, ICollection<string> messages)
	{
		// The exact Explorer shell is a runtime dependency of both Win32 and
		// packaged-game overlay/HUD brokers. Keep it behind the fullscreen UI.
        bool shellFree = ShellFreeOverlayTrialPolicy.MayRunWithoutExplorer(config.Gaming);
        if (shellFree)
        {
            if (StartupForegroundGuard?.Invoke() == false) throw new OperationCanceledException("Gaming Mode opening was cancelled.");
            if (!_processTools.StopExplorer()) throw new InvalidOperationException("Explorer could not remain stopped for the shell-free overlay trial.");
            messages.Add("Explorer-free overlay trial is active.");
        }
        else
        {
            if (!_processTools.StartExplorer(background: true, canContinue: StartupForegroundGuard))
                throw new InvalidOperationException("The desktop shell required by Gaming Mode overlays is unavailable.");
            messages.Add("Desktop shell is available in the background for overlay compatibility.");
        }
		if (config.Gaming.EnsureSunshineCompatibilityInGamingMode)
		{
			_processTools.EnsureSunshineCompatibilityServices();
		}
		// 3.3.12: a tap of the Windows key opens Core's menu (WindowsKeyMenu.cs), on the same hook as the volume keys.
		_volumeKeys.WindowsKeyOpensMenu = config.Gaming.WindowsKeyOpensCoreMenu;
		_volumeKeys.Start();
		_windowFocus.Start(config.Gaming.BorderlessFullscreenWindowsInGamingMode);
		if (config.Gaming.CloseExplorerInGamingMode && !shellFree)
			messages.Add("Windows shell stays in the background for overlay compatibility.");
		if (config.Gaming.AutoHideMouseCursorInGamingMode)
		{
			_cursorAutoHide.Start(config.Gaming.AutoHideMouseCursorAfterMs);
			messages.Add("Mouse cursor will hide while idle.");
		}
		else
		{
			_cursorAutoHide.Stop();
			messages.Add("Mouse cursor auto-hide is disabled.");
		}
		if (config.Gaming.EnsureInputCompatibilityInGamingMode)
		{
			int value = _processTools.EnsureInputCompatibilityServices();
			messages.Add($"DirectInput compatibility checked ({value} service(s) ready).");
		}
		if (config.Gaming.EnsureHandheldVendorCompatibilityInGamingMode)
		{
			// Preserve the user's chosen OEM or alternative hardware controller.
			int vendor = _processTools.EnsureHandheldVendorCompatibilityServices();
			if (vendor > 0) messages.Add($"Observed {vendor} running handheld vendor service(s).");
		}
		_processTools.EnsureDeckyPluginHelperCompatibilityServices();
		int num = _processTools.StartCustomGamingApps(config.Gaming.CustomStartupApps);
		if (num > 0)
		{
			messages.Add($"Started {num} custom gaming app(s).");
		}
		if (config.Gaming.SunshineRequired)
		{
			bool flag2 = _processTools.EnsureProcess(config.Gaming.SunshinePath, _processTools.GetSunshineFallbackPaths(), "", "sunshine", "apollo", "vibepollo", "vibeshine");
			messages.Add(flag2 ? "Remote-play host is running." : "No remote-play host was found. Configure SunshinePath in config.json if needed.");
		}
		if (config.Gaming.DeckyRequired)
		{
			_processTools.CleanupDeckyOrphanedForks();
			IReadOnlyDictionary<string, string> environment = _processTools.BuildDeckyPluginHelperEnvironment();
			if (!_processTools.GetState("PluginLoader", "PluginLoader_noconsole").Running) RunBeforeDeckyStart("entering Gaming Mode");
			bool flag3 = _processTools.EnsureProcessWithEnvironment(config.Gaming.DeckyPath, _processTools.GetDeckyFallbackPaths(), "", environment, "PluginLoader", "PluginLoader_noconsole");
			messages.Add(flag3 ? "Decky Loader is running." : "Decky Loader was not found. Configure DeckyPath in config.json if needed.");
			if (flag3 && config.Gaming.DelaySteamAfterDeckyMs > 0)
			{
				Thread.Sleep(config.Gaming.DelaySteamAfterDeckyMs);
			}
		}
		if (StartupForegroundGuard?.Invoke() == false)
			throw new OperationCanceledException("Gaming Mode opening was cancelled after the foreground window changed.");
		SyncSteamStartupMovie(config);
		bool flag4 = _processTools.LaunchOrFocusSteamGamepad(config.Gaming.SteamPath, _processTools.GetSteamFallbackPaths(), config.Gaming.SteamArguments);
		messages.Add(flag4 ? "Steam is running in gamepad mode." : "Steam was not found. Configure SteamPath in config.json if needed.");
		if (!flag4)
		{
			throw new InvalidOperationException("Steam could not be opened; Gaming Mode was not applied.");
		}

	}

	// Eternal Core: "Skip Steam's startup animation" (Shared/SteamStartupMovie.cs). Applied
	// just before Steam starts, while it is not running (Steam rewrites config.vdf from
	// memory); with Steam already up it takes effect at its next start. Never blocks Steam.
	private void SyncSteamStartupMovie(ModeConfig config)
	{
		try
		{
			string? root = SteamInstallationPath.FindRoot(config.Gaming.SteamPath);
			if (root is null) return;
			var outcome = Playhub.Shared.SteamStartupMovie.Apply(root, System.IO.Path.Combine(_paths.ConfigDirectory, Playhub.Shared.SteamStartupMovie.RecordFileName),
				config.Gaming.Splash.SkipSteamStartupMovie, _processTools.GetState("steam").Running,
				() => typeof(ModeManager).Assembly.GetManifestResourceStream("GamingMode.SkipStartupMovie.webm"));
			if (outcome is not (Playhub.Shared.StartupMovieOutcome.Kept or Playhub.Shared.StartupMovieOutcome.NothingToRestore or Playhub.Shared.StartupMovieOutcome.Unchanged))
				_logger.Info($"Steam startup movie: {outcome}.");
		}
		catch (Exception error) { _logger.Error("Steam startup movie setting could not be applied; Steam starts as usual.", error); }
	}

	private void ApplyDesktopMode(ModeConfig config, ICollection<string> messages, bool interactive, bool restoreStartupApps)
	{
		RestoreWindowsBanners();
		// A healthy loader belongs to Steam in both modes. Stopping it here
		// invalidates the outstanding native Exit readback and reloads every
		// plugin. The owned DeckyHost health monitor handles proven EOF/hangs.
		_volumeKeys.Stop();
		_windowFocus.Stop();
		_cursorAutoHide.Stop();
		messages.Add("Mouse cursor was restored.");
		if (config.Gaming.RestoreExplorerOnDesktop || !ProcessTools.IsExplorerShellRunning())
		{
			bool flag = _processTools.StartExplorer();
			messages.Add(flag ? "Explorer is running." : "Explorer could not be started.");
			if (!flag) throw new InvalidOperationException("Explorer could not be restored.");
		}
		if (restoreStartupApps && config.Gaming.RestoreStartupAppsOnDesktop)
		{
			int num = _processTools.RunUserStartupApps();
			messages.Add((num > 0) ? $"Restored {num} startup item(s)." : "No startup items needed restoring.");
		}
	}
}

internal static class ModeStatusProcessSnapshot
{
	private static readonly string[][] Aliases =
	{
		new[] { "steam" }, new[] { "PluginLoader", "PluginLoader_noconsole" },
		new[] { "sunshine", "apollo", "vibepollo", "vibeshine" }, new[] { "explorer" }
	};

	// One enumeration per status response. Keep handles alive only while reading
	// the selected paths, then release every process, including unrelated ones.
	internal static ProcessState[] Capture<TProcess>(Func<TProcess[]> enumerate,
		Func<TProcess, int> readId, Func<TProcess, string> readName,
		Func<TProcess, string?> readPath, Action<TProcess> dispose)
	{
		TProcess[] snapshot = enumerate();
		try
		{
			var selected = new List<(TProcess Process, int Id, string Name)>();
			foreach (TProcess process in snapshot)
			{
				try
				{
					string name = readName(process);
					if (Aliases.Any(group => group.Contains(name, StringComparer.OrdinalIgnoreCase)))
						selected.Add((process, readId(process), name));
				}
				catch { } // A process can exit between enumeration and identity reads.
			}
			return Aliases.Select(group =>
			{
				var matches = group.SelectMany(alias => selected.Where(process =>
					process.Name.Equals(alias, StringComparison.OrdinalIgnoreCase))).DistinctBy(process => process.Id).ToArray();
				string? path = null;
				foreach (var process in matches)
				{
					try { path = readPath(process.Process); } catch { path = null; }
					if (!string.IsNullOrWhiteSpace(path)) break;
				}
				return new ProcessState { Running = matches.Length != 0,
					ProcessIds = matches.Select(process => process.Id).Order().ToArray(), Path = path };
			}).ToArray();
		}
		finally
		{
			foreach (TProcess process in snapshot)
			{
				try { dispose(process); } catch { }
			}
		}
	}
}
