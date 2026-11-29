using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using GamingMode.Models;

namespace GamingMode.Services;

// Eternal Core 3.3.12: hides Explorer's taskbars in Gaming Mode (GamingTaskbar.cs explains the rules).
internal sealed class GamingTaskbarService : IDisposable
{
	private readonly JsonStore _store;
	private readonly string _configDirectory;
	private readonly FileLogger _logger;
	private readonly object _sync = new();
	private readonly Timer _timer;
	private bool _gaming, _enabled, _changing, _hiddenByCore, _stopping;
	private long _showUntil;
	private int _ticks, _disposed;

	internal GamingTaskbarService(JsonStore store, string configDirectory, FileLogger logger)
	{
		_store = store;
		_configDirectory = configDirectory;
		_logger = logger;
		// Crash recovery: the marker says an earlier run hid it. Reconcile decides against the current mode.
		_hiddenByCore = GamingTaskbarPolicy.MarkerExists(configDirectory);
		ReadSettings();
		if (_hiddenByCore && !(_gaming && _enabled)) _logger.Info("Taskbar: shown again after an earlier run hid it (agent restart or crash).");
		AppDomain.CurrentDomain.ProcessExit += OnExit;
		AppDomain.CurrentDomain.UnhandledException += OnExit;
		_timer = new Timer(_ => Reconcile(), null, TimeSpan.Zero, GamingTaskbarPolicy.CheckEvery);
	}

	internal void ModeChanging() { lock (_sync) _changing = true; }

	internal void ModeCompleted(bool gaming)
	{
		lock (_sync) { _changing = false; _showUntil = 0; }
		ReadSettings(gaming);
		Reconcile(wait: true);
	}

	// Holding the Windows key for Windows: the user wants the desktop's tools for a moment.
	internal void ShowForEscapeHatch()
	{
		lock (_sync) _showUntil = Environment.TickCount64 + (long)GamingTaskbarPolicy.EscapeHatchFor.TotalMilliseconds;
		Reconcile();
	}

	private void ReadSettings(bool? gaming = null)
	{
		try
		{
			bool enabled = _store.LoadConfig().Gaming.HideTaskbarInGamingMode;
			bool mode = gaming ?? _store.LoadState().CurrentMode == ModeKind.Gaming;
			lock (_sync) { _enabled = enabled; _gaming = mode; }
		}
		catch (Exception error) { _logger.Error("Taskbar: settings unreadable; the taskbar is left visible.", error); lock (_sync) _enabled = false; }
	}

	// The timer skips a round while another one runs; a mode change or the agent stopping waits for its turn.
	private void Reconcile(bool wait = false)
	{
		if (wait) Monitor.Enter(_sync);
		else if (!Monitor.TryEnter(_sync)) return;
		try
		{
			if (Volatile.Read(ref _disposed) != 0 && !_stopping) return;
			// The mode and switch are re-read now and then, so a changed setting needs no mode switch.
			if (!_stopping && ++_ticks % 15 == 0) ReadSettings();
			List<nint> bars = Taskbars();
			bool visible = bars.Exists(IsWindowVisible);
			var input = new TaskbarInputs(_enabled, _gaming, _changing, _stopping, _hiddenByCore, bars.Count > 0, visible, Environment.TickCount64, _showUntil);
			switch (GamingTaskbarPolicy.Decide(input))
			{
				case TaskbarAction.Hide:
					foreach (nint bar in bars) ShowWindow(bar, 0); // SW_HIDE
					if (!_hiddenByCore)
					{
						GamingTaskbarPolicy.WriteMarker(_configDirectory, DateTimeOffset.Now);
						_hiddenByCore = true;
						_logger.Info($"Taskbar hidden for Gaming Mode ({bars.Count} taskbar window(s)).");
					}
					break;
				case TaskbarAction.Show:
					foreach (nint bar in bars) ShowWindow(bar, 8); // SW_SHOWNA: never steals focus
					GamingTaskbarPolicy.DeleteMarker(_configDirectory);
					_hiddenByCore = false;
					_logger.Info(_stopping ? "Taskbar shown again: the agent is stopping." : "Taskbar shown again.");
					break;
			}
		}
		catch (Exception error) { _logger.Error("Taskbar visibility could not be applied.", error); }
		finally { Monitor.Exit(_sync); }
	}

	private void OnExit(object? sender, EventArgs e) => ShowAndStop();

	private void ShowAndStop()
	{
		lock (_sync) _stopping = true;
		Reconcile(wait: true);
	}

	public void Dispose()
	{
		if (Interlocked.Exchange(ref _disposed, 1) != 0) return;
		_timer.Dispose();
		AppDomain.CurrentDomain.ProcessExit -= OnExit;
		AppDomain.CurrentDomain.UnhandledException -= OnExit;
		ShowAndStop();
	}

	private static List<nint> Taskbars()
	{
		var bars = new List<nint>();
		nint primary = FindWindow("Shell_TrayWnd", null);
		if (primary != 0) bars.Add(primary);
		EnumWindows((window, _) =>
		{
			var name = new StringBuilder(64);
			if (GetClassName(window, name, name.Capacity) > 0 && name.ToString() == "Shell_SecondaryTrayWnd") bars.Add(window);
			return true;
		}, 0);
		return bars;
	}

	private delegate bool EnumWindowsProc(nint window, nint value);
	[DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern nint FindWindow(string className, string? windowName);
	[DllImport("user32.dll")] private static extern bool EnumWindows(EnumWindowsProc callback, nint value);
	[DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern int GetClassName(nint window, StringBuilder name, int count);
	[DllImport("user32.dll")] private static extern bool IsWindowVisible(nint window);
	[DllImport("user32.dll")] private static extern bool ShowWindow(nint window, int command);
}
