using System;
using System.Runtime.InteropServices;
using System.Threading;

namespace GamingMode.Services;

// Stato del volume di sistema in un dato istante.
public sealed record SystemVolumeSnapshot(bool Available, int Level, bool Muted);

public sealed class SystemVolumeKeyService : IDisposable
{
	// L'INDICATORE DEL VOLUME A SCHERMO.
	//
	// In Gaming Mode Explorer non e' in esecuzione, e l'indicatore del volume di
	// Windows lo disegna Explorer: senza di lui, alzando il volume non si
	// vedrebbe nulla. Questo evento e' cio' che lo fa comparire.
	//
	// Scatta sia quando il volume lo cambiamo noi (tasti multimediali
	// intercettati qui) sia quando lo cambia chiunque altro: manopola sulle
	// cuffie, mixer di un gioco, Quick Settings. Per il secondo caso serve un
	// sorvegliante, perche' nessuno ci avvisa.
	private Action<SystemVolumeSnapshot>? _volumeChanged;
	public event Action<SystemVolumeSnapshot>? VolumeChanged
	{
		add
		{
			lock (_sync)
			{
				_volumeChanged += value;
				if (_thread is { IsAlive: true }) StartVolumeWatcher();
			}
		}
		remove
		{
			lock (_sync)
			{
				_volumeChanged -= value;
				if (_volumeChanged is null) StopVolumeWatcher();
			}
		}
	}
	private delegate nint HookProc(int nCode, nint wParam, nint lParam);

	private readonly struct KeyboardHookStruct
	{
		public readonly uint VirtualKeyCode;

		public readonly uint ScanCode;

		public readonly uint Flags;

		public readonly uint Time;

		public readonly nint ExtraInfo;
	}

	private struct Message
	{
		public nint Window;

		public uint Value;

		public nint WParam;

		public nint LParam;

		public uint Time;

		public Point Position;
	}

	private struct Point
	{
		public int X;

		public int Y;
	}

	private static class SystemVolume
	{
		private enum AudioDataFlow
		{
			Render,
			Capture,
			All
		}

		private enum AudioRole
		{
			Console,
			Multimedia,
			Communications
		}

		[Flags]
		private enum ClassContext : uint
		{
			InprocServer = 1u,
			InprocHandler = 2u,
			LocalServer = 4u,
			RemoteServer = 0x10u,
			All = 0x17u
		}

		[ComImport]
		[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6")]
		[InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
		private interface IMMDeviceEnumerator
		{
			[PreserveSig]
			int EnumAudioEndpoints(AudioDataFlow dataFlow, uint stateMask, out object devices);

			[PreserveSig]
			int GetDefaultAudioEndpoint(AudioDataFlow dataFlow, AudioRole role, out IMMDevice endpoint);

			[PreserveSig]
			int GetDevice([MarshalAs(UnmanagedType.LPWStr)] string id, out IMMDevice device);

			[PreserveSig]
			int RegisterEndpointNotificationCallback(nint client);

			[PreserveSig]
			int UnregisterEndpointNotificationCallback(nint client);
		}

		[ComImport]
		[Guid("D666063F-1587-4E43-81F1-B948E807363F")]
		[InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
		private interface IMMDevice
		{
			[PreserveSig]
			int Activate(ref Guid iid, ClassContext classContext, nint activationParameters, [MarshalAs(UnmanagedType.IUnknown)] out object instance);

			[PreserveSig]
			int OpenPropertyStore(int access, out object properties);

			[PreserveSig]
			int GetId([MarshalAs(UnmanagedType.LPWStr)] out string id);

			[PreserveSig]
			int GetState(out uint state);
		}

		[ComImport]
		[Guid("5CDF2C82-841E-4546-9722-0CF74078229A")]
		[InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
		private interface IAudioEndpointVolume
		{
			[PreserveSig]
			int RegisterControlChangeNotify(nint notify);

			[PreserveSig]
			int UnregisterControlChangeNotify(nint notify);

			[PreserveSig]
			int GetChannelCount(out uint channelCount);

			[PreserveSig]
			int SetMasterVolumeLevel(float levelDb, ref Guid eventContext);

			[PreserveSig]
			int SetMasterVolumeLevelScalar(float level, ref Guid eventContext);

			[PreserveSig]
			int GetMasterVolumeLevel(out float levelDb);

			[PreserveSig]
			int GetMasterVolumeLevelScalar(out float level);

			[PreserveSig]
			int SetChannelVolumeLevel(uint channel, float levelDb, ref Guid eventContext);

			[PreserveSig]
			int SetChannelVolumeLevelScalar(uint channel, float level, ref Guid eventContext);

			[PreserveSig]
			int GetChannelVolumeLevel(uint channel, out float levelDb);

			[PreserveSig]
			int GetChannelVolumeLevelScalar(uint channel, out float level);

			[PreserveSig]
			int SetMute([MarshalAs(UnmanagedType.Bool)] bool mute, ref Guid eventContext);

			[PreserveSig]
			int GetMute([MarshalAs(UnmanagedType.Bool)] out bool mute);

			[PreserveSig]
			int GetVolumeStepInfo(out uint step, out uint stepCount);

			[PreserveSig]
			int VolumeStepUp(ref Guid eventContext);

			[PreserveSig]
			int VolumeStepDown(ref Guid eventContext);

			[PreserveSig]
			int QueryHardwareSupport(out uint hardwareSupportMask);

			[PreserveSig]
			int GetVolumeRange(out float volumeMinDb, out float volumeMaxDb, out float volumeIncrementDb);
		}

		private static readonly Guid MMDeviceEnumeratorClsid = new Guid("BCDE0395-E52F-467C-8E3D-C4579291692E");

		// Stato attuale: livello da 0 a 100 e silenziamento.
		public static SystemVolumeSnapshot GetSnapshot()
		{
			int level = 0;
			bool muted = false;
			bool available = false;
			try
			{
				WithEndpoint(delegate(IAudioEndpointVolume endpoint)
				{
					Marshal.ThrowExceptionForHR(endpoint.GetMasterVolumeLevelScalar(out float scalar));
					Marshal.ThrowExceptionForHR(endpoint.GetMute(out bool isMuted));
					level = (int)Math.Round(Math.Clamp(scalar, 0f, 1f) * 100f);
					muted = isMuted;
					available = true;
				});
			}
			catch
			{
				available = false;
			}
			return new SystemVolumeSnapshot(available, level, muted);
		}

		public static void StepUp()
		{
			WithEndpoint(delegate(IAudioEndpointVolume endpoint)
			{
				Guid eventContext = Guid.Empty;
				Marshal.ThrowExceptionForHR(endpoint.VolumeStepUp(ref eventContext));
			});
		}

		public static void StepDown()
		{
			WithEndpoint(delegate(IAudioEndpointVolume endpoint)
			{
				Guid eventContext = Guid.Empty;
				Marshal.ThrowExceptionForHR(endpoint.VolumeStepDown(ref eventContext));
			});
		}

		public static void ToggleMute()
		{
			WithEndpoint(delegate(IAudioEndpointVolume endpoint)
			{
				Marshal.ThrowExceptionForHR(endpoint.GetMute(out var mute));
				Guid eventContext = Guid.Empty;
				Marshal.ThrowExceptionForHR(endpoint.SetMute(!mute, ref eventContext));
			});
		}

		private static void WithEndpoint(Action<IAudioEndpointVolume> action)
		{
			object instance = null;
			IMMDevice endpoint = null;
			IMMDeviceEnumerator iMMDeviceEnumerator = null;
			try
			{
				iMMDeviceEnumerator = (IMMDeviceEnumerator)Activator.CreateInstance(Type.GetTypeFromCLSID(MMDeviceEnumeratorClsid, throwOnError: true));
				Marshal.ThrowExceptionForHR(iMMDeviceEnumerator.GetDefaultAudioEndpoint(AudioDataFlow.Render, AudioRole.Multimedia, out endpoint));
				Guid iid = typeof(IAudioEndpointVolume).GUID;
				Marshal.ThrowExceptionForHR(endpoint.Activate(ref iid, ClassContext.All, IntPtr.Zero, out instance));
				action((IAudioEndpointVolume)instance);
			}
			finally
			{
				ReleaseCom(instance);
				ReleaseCom(endpoint);
				ReleaseCom(iMMDeviceEnumerator);
			}
		}

		private static void ReleaseCom(object? instance)
		{
			if (instance != null && Marshal.IsComObject(instance))
			{
				Marshal.FinalReleaseComObject(instance);
			}
		}
	}

	private const int WhKeyboardLl = 13;

	private const int WmKeyDown = 256;

	private const int WmSysKeyDown = 260;

	private const int WmQuit = 18;

	private const int VkVolumeMute = 173;

	private const int VkVolumeDown = 174;

	private const int VkVolumeUp = 175;

	private readonly FileLogger _logger;

	private readonly object _sync = new object();

	private readonly ManualResetEventSlim _ready = new ManualResetEventSlim(initialState: false);

	private Thread? _thread;

	private HookProc? _hookProc;

	private nint _hook;

	private uint _threadId;

	private DateTimeOffset _lastErrorAt = DateTimeOffset.MinValue;

	public bool Running
	{
		get
		{
			lock (_sync)
			{
				Thread thread = _thread;
				return thread != null && thread.IsAlive && _hook != IntPtr.Zero;
			}
		}
	}

	public SystemVolumeKeyService(FileLogger logger)
	{
		_logger = logger;
	}

	// Eternal Core 3.3.12: the Windows key (WindowsKeyMenu.cs) rides on this same hook, so it exists only in Gaming
	// Mode and goes away with the hook whenever anti-cheat safe mode pauses it. ModeManager sets the switch
	// (gaming.windowsKeyOpensCoreMenu) before each Start; the tap callback runs off the hook thread.
	private readonly WindowsKeyTapPolicy _windowsKey = new WindowsKeyTapPolicy();

	internal bool WindowsKeyOpensMenu
	{
		get { lock (_windowsKey) return _windowsKey.Enabled; }
		set { lock (_windowsKey) { _windowsKey.Enabled = value; _windowsKey.Reset(); } }
	}

	internal event Action? WindowsKeyTapped;

	// 3.5.8: whether Core's menu can be shown (WindowsKeyTapPolicy.MenuReachable); a tap goes to Windows when it cannot.
	internal Func<bool>? WindowsKeyMenuReachable
	{
		get { lock (_windowsKey) return _windowsKey.MenuReachable; }
		set { lock (_windowsKey) _windowsKey.MenuReachable = value; }
	}

	// The Windows key was held for Windows (the escape hatch): the hidden taskbar shows again for a while.
	internal event Action? WindowsKeyHeld;

	// Anti-cheat safe mode removes only the global keyboard hook. Start/Stop keep
	// recording what Gaming Mode wants, so the hook comes back when the protected
	// game exits, and only if Gaming Mode still wants it.
	private readonly object _pauseSync = new object();

	private bool _wanted;

	private bool _antiCheatPaused;

	public void Start()
	{
		lock (_pauseSync)
		{
			_wanted = true;
			lock (_sync)
			{
				StartVolumeWatcher();
			}
			if (_antiCheatPaused)
			{
				_logger.Info("System volume key hook stays off while anti-cheat safe mode is engaged.");
				return;
			}
			StartHook();
		}
	}

	public void Stop()
	{
		lock (_pauseSync)
		{
			_wanted = false;
			StopVolumeWatcher();
			StopHook();
		}
	}

	internal void SetAntiCheatPaused(bool paused)
	{
		lock (_pauseSync)
		{
			if (_antiCheatPaused == paused) return;
			_antiCheatPaused = paused;
			if (!_wanted) return;
			if (paused)
			{
				StopHook();
				_logger.Info("System volume key hook removed for anti-cheat safe mode.");
			}
			else
			{
				StartHook();
			}
		}
	}

	private void StartHook()
	{
		lock (_sync)
		{
			Thread thread = _thread;
			if (thread != null && thread.IsAlive)
			{
				return;
			}
			_ready.Reset();
			_thread = new Thread(RunHookLoop)
			{
				IsBackground = true,
				Name = "Gaming Mode Volume Keys"
			};
			_thread.Start();
		}
		if (_ready.Wait(TimeSpan.FromSeconds(2.0)) && Running)
		{
			_logger.Info("System volume keys are handled by Gaming Mode.");
		}
	}

	private void StopHook()
	{
		lock (_windowsKey) _windowsKey.Reset();
		Thread thread;
		uint threadId;
		lock (_sync)
		{
			thread = _thread;
			threadId = _threadId;
		}
		if (thread == null)
		{
			return;
		}
		if (threadId != 0)
		{
			PostThreadMessage(threadId, 18, IntPtr.Zero, IntPtr.Zero);
		}
		if (thread.IsAlive && !thread.Join(TimeSpan.FromSeconds(2.0)))
		{
			_logger.Info("System volume key hook did not stop within the expected time.");
		}
		lock (_sync)
		{
			if (_thread == thread)
			{
				_thread = null;
				_threadId = 0u;
			}
		}
	}

	private void PublishVolumeChanged()
	{
		if (_volumeChanged is null) return;
		SystemVolumeSnapshot snapshot = SystemVolume.GetSnapshot();
		RememberPublished(snapshot);
		_volumeChanged?.Invoke(snapshot);
	}

	// SORVEGLIANZA DEL VOLUME DI SISTEMA.
	//
	// I tasti multimediali li intercettiamo, ma il volume si cambia anche in
	// mille altri modi: manopola sulle cuffie, mixer di un gioco, Quick
	// Settings, tasti di una tastiera che non passano dal nostro gancio. In
	// quei casi nessuno ci avvisa e l'indicatore non comparirebbe.
	//
	// Only an active native volume indicator needs observation. The current
	// Steam dashboard uses Quick Settings; no subscriber means no polling,
	// no endpoint activation and no watcher thread.
	private Thread? _watcherThread;
	private CancellationTokenSource? _watcherCancellation;
	private int _lastPublishedLevel = -1;
	private bool _lastPublishedMuted;

	private void RememberPublished(SystemVolumeSnapshot snapshot)
	{
		_lastPublishedLevel = snapshot.Level;
		_lastPublishedMuted = snapshot.Muted;
	}

	private void StartVolumeWatcher()
	{
		if (_volumeChanged is null || _watcherThread is { IsAlive: true }) return;
		_watcherCancellation = new CancellationTokenSource();
		CancellationToken token = _watcherCancellation.Token;
		_watcherThread = new Thread(() => WatchVolume(token))
		{
			IsBackground = true,
			Name = "Playhub volume watcher",
			Priority = ThreadPriority.BelowNormal
		};
		_watcherThread.Start();
	}

	private void StopVolumeWatcher()
	{
		try { _watcherCancellation?.Cancel(); } catch { }
		_watcherCancellation = null;
		_watcherThread = null;
	}

	private void WatchVolume(CancellationToken token)
	{
		// Il primo giro fissa solo il punto di partenza: entrare in Gaming Mode
		// non deve far comparire l'indicatore dal nulla.
		try
		{
			SystemVolumeSnapshot first = SystemVolume.GetSnapshot();
			if (first.Available) RememberPublished(first);
		}
		catch
		{
		}

		while (!token.IsCancellationRequested)
		{
			try
			{
				if (token.WaitHandle.WaitOne(250)) return;
				if (token.IsCancellationRequested) return;
				SystemVolumeSnapshot snapshot = SystemVolume.GetSnapshot();
				if (!snapshot.Available) continue;
				if (snapshot.Level == _lastPublishedLevel && snapshot.Muted == _lastPublishedMuted) continue;
				RememberPublished(snapshot);
				_volumeChanged?.Invoke(snapshot);
			}
			catch
			{
				if (token.WaitHandle.WaitOne(1500)) return;
			}
		}
	}

	public void Dispose()
	{
		Stop();
		_ready.Dispose();
	}

	private void RunHookLoop()
	{
		_threadId = GetCurrentThreadId();
		_hookProc = HookCallback;
		try
		{
			_hook = SetWindowsHookEx(13, _hookProc, GetModuleHandle(null), 0u);
			if (_hook == IntPtr.Zero)
			{
				_logger.Error($"System volume key hook could not be installed. Win32 error: {Marshal.GetLastWin32Error()}");
				_ready.Set();
			}
			else
			{
				_ready.Set();
				Message lpMsg;
				while (GetMessage(out lpMsg, IntPtr.Zero, 0u, 0u) > 0)
				{
					TranslateMessage(ref lpMsg);
					DispatchMessage(ref lpMsg);
				}
			}
		}
		catch (Exception exception)
		{
			_logger.Error("System volume key service crashed.", exception);
		}
		finally
		{
			if (_hook != IntPtr.Zero)
			{
				UnhookWindowsHookEx(_hook);
			}
			lock (_sync)
			{
				_hook = IntPtr.Zero;
				_threadId = 0u;
				_hookProc = null;
			}
			_ready.Set();
		}
	}

	private nint HookCallback(int nCode, nint wParam, nint lParam)
	{
		if (nCode >= 0)
		{
			KeyboardHookStruct key = Marshal.PtrToStructure<KeyboardHookStruct>(lParam);
			bool down = wParam == 256 || wParam == 260;
			bool up = wParam == 257 || wParam == 261;
			if (down && HandleVolumeKey((int)key.VirtualKeyCode))
			{
				return 1;
			}
			if ((down || up) && HandleWindowsKey(key, down))
			{
				return 1;
			}
		}
		return CallNextHookEx(_hook, nCode, wParam, lParam);
	}

	// A tap's key-up is held back and replayed after the mask key (WindowsKeyMenu.cs); everything else passes.
	private bool HandleWindowsKey(KeyboardHookStruct key, bool down)
	{
		try
		{
			bool ours = (key.Flags & 0x10) != 0 && key.ExtraInfo == (nint)WindowsKeyTapPolicy.InjectedMarker;
			bool modifiers = down && (key.VirtualKeyCode is WindowsKeyTapPolicy.VkLeftWindows or WindowsKeyTapPolicy.VkRightWindows)
				&& (KeyHeld(0x10) || KeyHeld(0x11) || KeyHeld(0x12));
			WindowsKeyVerdict verdict;
			lock (_windowsKey) verdict = _windowsKey.Observe((int)key.VirtualKeyCode, down, Environment.TickCount64, modifiers, ours);
			if (verdict == WindowsKeyVerdict.HeldToWindows)
			{
				Action? held = WindowsKeyHeld;
				if (held is not null) ThreadPool.QueueUserWorkItem(_ => { try { held(); } catch (Exception error) { _logger.Error("Windows key: the hold could not be handled.", error); } });
				return false;
			}
			if (verdict != WindowsKeyVerdict.TapToMenu) return false;
			if (!SendMaskedWindowsKeyUp((ushort)key.VirtualKeyCode))
			{
				// Nothing could be replayed: let the real key-up through, so Windows never keeps the key down.
				return false;
			}
			Action? tapped = WindowsKeyTapped;
			if (tapped is not null) ThreadPool.QueueUserWorkItem(_ => { try { tapped(); } catch (Exception error) { _logger.Error("Windows key: Core's menu request failed.", error); } });
			return true;
		}
		catch (Exception exception)
		{
			if (DateTimeOffset.UtcNow - _lastErrorAt > TimeSpan.FromSeconds(10.0))
			{
				_lastErrorAt = DateTimeOffset.UtcNow;
				_logger.Error("Windows key could not be handled; it was left to Windows.", exception);
			}
			return false;
		}
	}

	// One batch, in order: mask key down, mask key up, the Windows key up. Windows then saw "Win, another key, Win up"
	// and opens no Start menu. No Windows key-down is ever sent.
	private static bool SendMaskedWindowsKeyUp(ushort windowsKey)
	{
		Input[] inputs =
		{
			KeyInput(WindowsKeyTapPolicy.MaskKey, 0),
			KeyInput(WindowsKeyTapPolicy.MaskKey, 0x0002),
			KeyInput(windowsKey, 0x0002 | 0x0001),
		};
		return SendInput((uint)inputs.Length, inputs, Marshal.SizeOf<Input>()) == inputs.Length;
	}

	private static Input KeyInput(ushort virtualKey, uint flags) => new Input
	{
		Type = 1,
		Keyboard = new KeyboardInput { VirtualKey = virtualKey, Flags = flags, ExtraInfo = (nint)WindowsKeyTapPolicy.InjectedMarker }
	};

	[StructLayout(LayoutKind.Sequential)]
	private struct KeyboardInput
	{
		public ushort VirtualKey;
		public ushort ScanCode;
		public uint Flags;
		public uint Time;
		public nint ExtraInfo;
	}

	// INPUT with the union sized for MOUSEINPUT, the largest member, so Marshal.SizeOf matches Windows' cbSize.
	[StructLayout(LayoutKind.Explicit)]
	private struct Input
	{
		[FieldOffset(0)] public uint Type;
		[FieldOffset(8)] public KeyboardInput Keyboard;
		[FieldOffset(8)] public MouseInputPadding Padding;
	}

	[StructLayout(LayoutKind.Sequential)]
	private struct MouseInputPadding
	{
		public int X, Y;
		public uint Data, Flags, Time;
		public nint ExtraInfo;
	}

	[DllImport("user32.dll", SetLastError = true)]
	private static extern uint SendInput(uint count, Input[] inputs, int size);

	[DllImport("user32.dll")]
	private static extern short GetAsyncKeyState(int virtualKey);

	private static bool KeyHeld(int virtualKey) => (GetAsyncKeyState(virtualKey) & 0x8000) != 0;

	private bool HandleVolumeKey(int virtualKey)
	{
		try
		{
			switch (virtualKey)
			{
			case 175:
				SystemVolume.StepUp();
				PublishVolumeChanged();
				return true;
			case 174:
				SystemVolume.StepDown();
				PublishVolumeChanged();
				return true;
			case 173:
				SystemVolume.ToggleMute();
				PublishVolumeChanged();
				return true;
			default:
				return false;
			}
		}
		catch (Exception exception)
		{
			if (DateTimeOffset.UtcNow - _lastErrorAt > TimeSpan.FromSeconds(10.0))
			{
				_lastErrorAt = DateTimeOffset.UtcNow;
				_logger.Error("System volume key could not be handled.", exception);
			}
			return false;
		}
	}

	[DllImport("user32.dll", SetLastError = true)]
	private static extern nint SetWindowsHookEx(int idHook, HookProc lpfn, nint hMod, uint dwThreadId);

	[DllImport("user32.dll", SetLastError = true)]
	private static extern bool UnhookWindowsHookEx(nint hhk);

	[DllImport("user32.dll")]
	private static extern nint CallNextHookEx(nint hhk, int nCode, nint wParam, nint lParam);

	[DllImport("user32.dll", SetLastError = true)]
	private static extern int GetMessage(out Message lpMsg, nint hWnd, uint wMsgFilterMin, uint wMsgFilterMax);

	[DllImport("user32.dll")]
	private static extern bool TranslateMessage(ref Message lpMsg);

	[DllImport("user32.dll")]
	private static extern nint DispatchMessage(ref Message lpMsg);

	[DllImport("user32.dll", SetLastError = true)]
	private static extern bool PostThreadMessage(uint idThread, int msg, nint wParam, nint lParam);

	[DllImport("kernel32.dll")]
	private static extern uint GetCurrentThreadId();

	[DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
	private static extern nint GetModuleHandle(string? lpModuleName);
}
