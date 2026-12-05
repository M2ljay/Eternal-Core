using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Windows.Media;
using System.Windows.Media.Imaging;

namespace GamingMode.Services;

// Eternal Core 3.4.5: the Dashboard's per-app mixer. Windows' audio sessions on the default playback device (Core Audio:
// IAudioSessionManager2, ISimpleAudioVolume), the same COM path as the game volume (GameAudioVolumeService.cs). No
// administrator rights. GET /dash/mixer lists the apps; POST /dash/mixer/volume and /dash/mixer/mute set one app (by
// process id; 0 is Windows' system sounds). Every call answers within the request; a failure answers ok=false.
internal static class AppAudioMixer
{
	internal sealed record MixerEntry(int Pid, string Name, int Volume, bool Muted, bool System, string IconBase64);

	internal static IReadOnlyList<MixerEntry> List()
	{
		var reads = new List<AppAudioSessionRead>();
		Walk((control, volume, pid, system, state) =>
		{
			volume.GetMasterVolume(out float level);
			volume.GetMute(out int muted);
			(string? name, string? description) = system ? (null, null) : Describe(pid);
			reads.Add(new AppAudioSessionRead(pid, name, description, level, muted != 0, system, state));
			return false;
		});
		return AppAudioMixerPolicy.Rows(reads).Select(row => new MixerEntry(row.ProcessId, row.Name, row.Volume, row.Muted, row.System, row.System ? "" : Icon(row.ProcessId))).ToList();
	}

	internal static bool SetVolume(int pid, int percent) => Apply(pid, volume => volume.SetMasterVolume(AppAudioMixerPolicy.Level(percent), 0) == 0);

	internal static bool SetMute(int pid, bool muted) => Apply(pid, volume => volume.SetMute(muted ? 1 : 0, 0) == 0);

	private static bool Apply(int pid, Func<ISimpleAudioVolume, bool> change)
	{
		bool any = false, ok = true;
		Walk((control, volume, owner, system, state) =>
		{
			if (state is not (0 or 1) || (pid == 0 ? !system : system || owner != pid)) return false;
			any = true;
			ok &= change(volume);
			return false;
		});
		return any && ok;
	}

	private static (string? Name, string? Description) Describe(int pid)
	{
		try
		{
			using Process process = Process.GetProcessById(pid);
			string? path = null;
			try { path = process.MainModule?.FileName; } catch (Exception) { }
			string? description = null;
			if (path is not null) try { description = FileVersionInfo.GetVersionInfo(path).FileDescription; } catch (Exception) { }
			return (process.ProcessName, description);
		}
		catch (Exception) { return (null, null); }
	}

	private static string Icon(int pid)
	{
		try
		{
			using Process process = Process.GetProcessById(pid);
			string? path = process.MainModule?.FileName;
			if (path is null || !File.Exists(path)) return "";
			if (OverlayWindowTools.LoadFileIcon(path) is not BitmapSource bitmap) return "";
			var encoder = new PngBitmapEncoder();
			encoder.Frames.Add(BitmapFrame.Create(bitmap));
			using var stream = new MemoryStream();
			encoder.Save(stream);
			return Convert.ToBase64String(stream.ToArray());
		}
		catch (Exception) { return ""; }
	}

	// Every session of the default render device; `visit` answers true to stop. COM objects are released after.
	private static void Walk(Func<IAudioSessionControl2, ISimpleAudioVolume, int, bool, int, bool> visit)
	{
		var owned = new List<object>();
		try
		{
			var deviceClass = Type.GetTypeFromCLSID(new Guid("BCDE0395-E52F-467C-8E3D-C4579291692E"), true)!;
			var enumerator = (IMMDeviceEnumerator)Activator.CreateInstance(deviceClass)!;
			owned.Add(enumerator);
			if (enumerator.GetDefaultAudioEndpoint(0, 1, out IMMDevice device) != 0) return; // eRender, eMultimedia
			owned.Add(device);
			Guid iid = typeof(IAudioSessionManager2).GUID;
			if (device.Activate(in iid, 23, 0, out object manager) != 0) return;
			owned.Add(manager);
			if (((IAudioSessionManager2)manager).GetSessionEnumerator(out IAudioSessionEnumerator sessions) != 0) return;
			owned.Add(sessions);
			if (sessions.GetCount(out int count) != 0) return;
			for (int index = 0; index < count && index < 200; index++)
			{
				if (sessions.GetSession(index, out object controlObject) != 0) continue;
				owned.Add(controlObject);
				if (controlObject is not IAudioSessionControl2 control || controlObject is not ISimpleAudioVolume volume) continue;
				control.GetState(out int state);
				control.GetProcessId(out uint pid);
				bool system = control.IsSystemSoundsSession() == 0; // S_OK means it is the system sounds session
				if (visit(control, volume, (int)pid, system, state)) break;
			}
		}
		catch (Exception error) when (error is COMException or InvalidCastException or InvalidComObjectException) { }
		finally
		{
			for (int index = owned.Count - 1; index >= 0; index--)
				try { Marshal.ReleaseComObject(owned[index]); } catch (Exception) { }
		}
	}

	[ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
	private interface IMMDeviceEnumerator
	{
		[PreserveSig] int EnumAudioEndpoints(int flow, uint stateMask, out nint devices);
		[PreserveSig] int GetDefaultAudioEndpoint(int flow, int role, out IMMDevice device);
	}

	[ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
	private interface IMMDevice
	{
		[PreserveSig] int Activate(in Guid iid, uint context, nint activation, [MarshalAs(UnmanagedType.IUnknown)] out object instance);
	}

	[ComImport, Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
	private interface IAudioSessionManager2
	{
		[PreserveSig] int GetAudioSessionControl(nint session, uint flags, out nint control);
		[PreserveSig] int GetSimpleAudioVolume(nint session, uint flags, out nint volume);
		[PreserveSig] int GetSessionEnumerator(out IAudioSessionEnumerator enumerator);
	}

	[ComImport, Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DEE8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
	private interface IAudioSessionEnumerator
	{
		[PreserveSig] int GetCount(out int count);
		[PreserveSig] int GetSession(int index, [MarshalAs(UnmanagedType.IUnknown)] out object control);
	}

	[ComImport, Guid("BFB7FF88-7239-4FC9-8FA2-07C950BE9C6D"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
	private interface IAudioSessionControl2
	{
		[PreserveSig] int GetState(out int state);
		[PreserveSig] int GetDisplayName(out nint name);
		[PreserveSig] int SetDisplayName(nint name, nint context);
		[PreserveSig] int GetIconPath(out nint path);
		[PreserveSig] int SetIconPath(nint path, nint context);
		[PreserveSig] int GetGroupingParam(out Guid grouping);
		[PreserveSig] int SetGroupingParam(in Guid grouping, nint context);
		[PreserveSig] int RegisterAudioSessionNotification(nint events);
		[PreserveSig] int UnregisterAudioSessionNotification(nint events);
		[PreserveSig] int GetSessionIdentifier(out nint id);
		[PreserveSig] int GetSessionInstanceIdentifier(out nint id);
		[PreserveSig] int GetProcessId(out uint pid);
		[PreserveSig] int IsSystemSoundsSession();
	}

	[ComImport, Guid("87CE5498-68D6-44E5-9215-6DA47EF883D8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
	private interface ISimpleAudioVolume
	{
		[PreserveSig] int SetMasterVolume(float level, nint context);
		[PreserveSig] int GetMasterVolume(out float level);
		[PreserveSig] int SetMute(int muted, nint context);
		[PreserveSig] int GetMute(out int muted);
	}
}
