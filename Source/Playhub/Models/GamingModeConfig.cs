using System.Collections.Generic;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace Playhub.Models;

// LA CONFIGURAZIONE E' CONDIVISA, E QUESTO NE E' SOLO META'.
//
// Lo stesso config.json lo scrivono in due: l'agente Gaming Mode e questa app.
// L'agente ne conosce ogni campo; qui invece c'e' soltanto quello che serve
// all'interfaccia. Fino a poco fa la conseguenza era grave e silenziosa:
// bastava che Playhub leggesse e riscrivesse il file - cosa che fa da sola,
// all'avvio e a ogni riparazione - perche' tutti i campi che questo modello non
// conosce sparissero dal disco.
//
// Si vedeva cosi': le app preferite della Dashboard sparivano al riavvio, e la
// combinazione da tastiera tornava sempre a quella predefinita per quanto la si
// cambiasse. Non e' che non venissero salvate: venivano cancellate subito dopo.
//
// La proprieta' qui sotto raccoglie tutto cio' che il modello non riconosce e
// lo riscrive tale e quale. Vale anche per i campi che verranno aggiunti in
// futuro sul lato agente, senza che nessuno debba ricordarsi di rispecchiarli
// qui.
public sealed class GamingModeConfig
{
    // Playhub is the only UI: the agent and its splash follow the app's language.
    public string? Language { get; set; }
    public string DefaultMode { get; set; } = "Desktop";
    public string? NextBootMode { get; set; }
    public GamingOptions Gaming { get; set; } = new();
    public SafetyOptions Safety { get; set; } = new();

    [JsonExtensionData]
    public Dictionary<string, JsonElement>? Extra { get; set; }
}

public sealed class GamingOptions
{
    public string? SteamPath { get; set; }
    public string SteamArguments { get; set; } = "-gamepadui";
    public string? DeckyPath { get; set; }
    public string? SunshinePath { get; set; }
    public bool DeckyRequired { get; set; } = true;
    public bool SunshineRequired { get; set; } = true;
    public int DelaySteamAfterDeckyMs { get; set; } = 1500;
    public bool CloseExplorerInGamingMode { get; set; } = true;
    public bool AllowExplorerCloseInGamingMode { get; set; } = true;
    public bool RestoreExplorerOnDesktop { get; set; } = true;
    public bool RestoreStartupAppsOnDesktop { get; set; }
    public bool OpenSteamDesktopOnInteractiveDesktopMode { get; set; }
    public bool EnsureInputCompatibilityInGamingMode { get; set; } = true;
    public bool EnsureSunshineCompatibilityInGamingMode { get; set; } = true;
    public bool AutoHideMouseCursorInGamingMode { get; set; } = true;
    public int AutoHideMouseCursorAfterMs { get; set; } = 500;
    public bool BorderlessFullscreenWindowsInGamingMode { get; set; } = true;
    // Anti-cheat safe mode (Eternal Core). Defaults must match the agent's
    // GamingMode.Models/GamingSettings.cs.
    public bool AntiCheatSafeModeEnabled { get; set; } = true;
    public bool AntiCheatTreatEveryGameAsProtected { get; set; }
    public List<string> AntiCheatProtectedExecutables { get; set; } = new();
    // Keep the previous preference when rewriting existing settings files.
    public bool EnableXboxGameBar { get; set; }
    public bool DashboardEnabled { get; set; } = true;
    public bool ManageAudio { get; set; }
    public SplashOptions Splash { get; set; } = new();
    // Mark III (Eternal Core). Defaults must match the agent's GamingMode.Models.
    public TvOptions Tv { get; set; } = new();
    public bool DeckyHealthNoticeEnabled { get; set; } = true;
    public bool QuietWindowsToasts { get; set; } = true;
    public string? CoreHealthServer { get; set; }
    public bool CoreHealthAlertsEnabled { get; set; } = true;
    // Mark IV (Shared/GauntletLine.cs, docs/eternal/GAUNTLET.md): which Eternal-Gauntlet line Core installs; null or
    // "auto" follows the Steam client, "3" or "4" is the manual override. Same key as the agent's GamingSettings.DeckyLine.
    public string? DeckyLine { get; set; }
    // Days a pending Steam client version waits before Core updates Steam (agent SteamUpdateHold.cs).
    public int SteamUpdateSoakDays { get; set; } = 10;
    // Console guards (agent ConsoleGuards.cs): launcher pop-ups pushed behind Big Picture, checks after a wake.
    public bool ConsoleLauncherFocusGuard { get; set; } = true;
    // 3.3.5: close a store launcher after the game it was started for; per launcher id, on unless false here.
    public Dictionary<string, bool>? AutoCloseLaunchers { get; set; }
    public bool ConsoleWakeChecks { get; set; } = true;
    // Batch 1 (docs/eternal/BATCH-1.md): Ludusavi save backup before update night and Steam updates, the bedtime
    // wind-down reminders, and adding 100% games to the Steam collection "Completed".
    public bool SaveBackupBeforeUpdates { get; set; } = true;
    public bool WindDownEnabled { get; set; } = true;
    public string WindDownBedtime { get; set; } = "04:00";
    public string WindDownMinutes { get; set; } = "30, 10";
    public bool AutoCompletedEnabled { get; set; } = true;
    public bool AutoCompletedCreate { get; set; }
    // Batch 2 (docs/eternal/BATCH-2.md): Home Assistant over MQTT (password DPAPI-sealed in home-assistant-secret.json,
    // never here), automations (null = the defaults), sleep after streaming, swipe typing on Steam's keyboard.
    public bool HomeAssistantEnabled { get; set; }
    public string HomeAssistantHost { get; set; } = "serverv3";
    public int HomeAssistantPort { get; set; } = 1883;
    public string? HomeAssistantUser { get; set; }
    public List<Playhub.Shared.CoreAutomationRule>? Automations { get; set; }
    public bool StreamSleepEnabled { get; set; } = true;
    public int StreamSleepMinutes { get; set; } = 10;
    public bool SwipeTypingEnabled { get; set; } = true;
    // Jarvis (docs/eternal/JARVIS.md): the desktop card's settings. Token and keys are DPAPI-sealed in
    // jarvis-secrets.json (Shared/JarvisSecretStore.cs), never here. Config-only Jarvis settings stay in Extra.
    public bool JarvisEnabled { get; set; } = true;
    public string JarvisBackend { get; set; } = "home-assistant";
    public string JarvisHaUrl { get; set; } = "http://serverv3:8123";
    public string? JarvisHaAgent { get; set; } = "conversation.jarvis";
    public string JarvisModel { get; set; } = "claude-haiku-5-5";
    // 3.3.5: dictation and the screen helper have no combo (L4/R4 are A and B); kept so old files still load, ignored.
    public string? JarvisDictateCombo { get; set; } = "";
    public string? JarvisTalkCombo { get; set; } = "L5+R5";
    public string? JarvisScreenCombo { get; set; } = "";
    public bool JarvisTapOpensQuickAccess { get; set; } = true;
    public bool JarvisSpoilerSafe { get; set; } = true;
    public bool JarvisVoice { get; set; } = true;
    public bool JarvisSpeakScreen { get; set; }
    public bool JarvisCloudWhisper { get; set; }
    public List<StartupAppConfig> CustomStartupApps { get; set; } = new();

    // Qui finiscono le opzioni che vivono solo lato agente - fra cui le app
    // preferite della Dashboard e la sua combinazione da tastiera. Vanno
    // riscritte tali e quali.
    [JsonExtensionData]
    public Dictionary<string, JsonElement>? Extra { get; set; }
}

public sealed class SplashOptions
{
    public bool AnimationEnabled { get; set; } = true;
    public string AnimationColor { get; set; } = "#D7263D";
    public double AnimationOpacity { get; set; } = 100;
    public bool AnimationUseCustomColor { get; set; }
    public double AnimationCustomHue { get; set; } = 47;
    public double AnimationCustomSaturation { get; set; } = 94;
    public double AnimationCustomBlackness { get; set; }
    public bool Enabled { get; set; } = true;
    public string? LogoPath { get; set; }
    public int MinVisibleMs { get; set; } = 1200;
    public int MaxVisibleMs { get; set; } = 120000;
    // Mark III boot sequence (Eternal, then Core) and its sound.
    public bool BootSequenceEnabled { get; set; } = true;
    public bool BootSoundEnabled { get; set; } = true;
    // Replace Steam's Big Picture startup movie with an instant of black (Shared/SteamStartupMovie.cs).
    public bool SkipSteamStartupMovie { get; set; } = true;
}

// Mark III LG webOS TV control; must match GamingModeAgent/GamingMode.Models/TvSettings.cs.
// The pairing key is never here: the agent keeps it encrypted in its own file.
public sealed class TvOptions
{
    public bool Enabled { get; set; }
    public string Brand { get; set; } = "lg-webos";
    public string? Address { get; set; }
    public string? MacAddress { get; set; }
    public string CoreInput { get; set; } = "HDMI_2";
    public bool TurnOnWithCore { get; set; } = true;
    public bool TurnOffWithCore { get; set; } = true;
}

public sealed class StartupAppConfig
{
    public string Name { get; set; } = "";
    public string Path { get; set; } = "";
    public string Arguments { get; set; } = "";
    public string? WorkingDirectory { get; set; }
    public string ProcessName { get; set; } = "";
    public bool Enabled { get; set; } = true;
    public bool StartMinimized { get; set; } = true;
    public int DelayAfterStartMs { get; set; }
}

public sealed class SafetyOptions
{
    public int ApiPort { get; set; } = 47991;
    // Loopback basta a Playhub: niente accesso remoto (LAN) di default, per sicurezza.
    public bool AllowRemoteApi { get; set; } = false;
    public bool RestartWithoutPrompt { get; set; } = true;

    [JsonExtensionData]
    public Dictionary<string, JsonElement>? Extra { get; set; }
}
