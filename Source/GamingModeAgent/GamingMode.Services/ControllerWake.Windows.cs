using System;
using System.Collections.Generic;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;

namespace GamingMode.Services;

// Eternal Core 3.4.10 (docs/eternal/CONTROLLER-WAKE.md): the thin Windows half of ControllerWake.cs. Reads only, needs no
// administrator rights and opens no device: SetupAPI lists the present devices with their identifiers, CfgMgr32 names each
// one's parent, powrprof says which sleep the PC uses. Every decision is in the pure file; the change itself is the SYSTEM
// helper's controller-wake job.
internal static class WindowsDeviceTree
{
	private const uint DigcfPresent = 0x2, DigcfAllClasses = 0x4;
	private const uint SpdrpDeviceDesc = 0, SpdrpHardwareId = 1, SpdrpCompatibleIds = 2, SpdrpService = 4, SpdrpClass = 7, SpdrpFriendlyName = 12;
	private const int MaxDevices = 4096;

	internal static IReadOnlyList<WakeDevice>? Read()
	{
		nint set = SetupDiGetClassDevsW(0, 0, 0, DigcfPresent | DigcfAllClasses);
		if (set == 0 || set == -1) return null;
		try
		{
			var devices = new List<WakeDevice>();
			var info = new SpDevinfoData { cbSize = (uint)Marshal.SizeOf<SpDevinfoData>() };
			var id = new char[512];
			for (uint index = 0; index < MaxDevices && SetupDiEnumDeviceInfo(set, index, ref info); index++)
			{
				if (!SetupDiGetDeviceInstanceIdW(set, ref info, id, id.Length, out _)) continue;
				string instance = new string(id).TrimEnd('\0').Split('\0')[0];
				if (instance.Length == 0) continue;
				string? parent = null;
				if (CM_Get_Parent(out uint parentNode, info.DevInst, 0) == 0 && CM_Get_Device_IDW(parentNode, id, id.Length, 0) == 0)
					parent = new string(id).Split('\0')[0];
				string? name = Strings(set, ref info, SpdrpFriendlyName).FirstOrDefault() ?? Strings(set, ref info, SpdrpDeviceDesc).FirstOrDefault();
				devices.Add(new WakeDevice(instance, string.IsNullOrEmpty(parent) ? null : parent, Strings(set, ref info, SpdrpHardwareId), Strings(set, ref info, SpdrpCompatibleIds),
					Strings(set, ref info, SpdrpClass).FirstOrDefault(), Strings(set, ref info, SpdrpService).FirstOrDefault(), name));
			}
			return devices;
		}
		catch (Exception error) when (error is ExternalException or EntryPointNotFoundException or DllNotFoundException) { return null; }
		finally { SetupDiDestroyDeviceInfoList(set); }
	}

	// REG_SZ and REG_MULTI_SZ properties alike: the strings between the nulls.
	private static IReadOnlyList<string> Strings(nint set, ref SpDevinfoData info, uint property)
	{
		var buffer = new byte[4096];
		if (!SetupDiGetDeviceRegistryPropertyW(set, ref info, property, out _, buffer, (uint)buffer.Length, out uint size) || size == 0) return Array.Empty<string>();
		return Encoding.Unicode.GetString(buffer, 0, (int)Math.Min(size, (uint)buffer.Length)).Split('\0', StringSplitOptions.RemoveEmptyEntries);
	}

	[StructLayout(LayoutKind.Sequential)]
	private struct SpDevinfoData { public uint cbSize; public Guid ClassGuid; public uint DevInst; public nint Reserved; }

	[DllImport("setupapi.dll", SetLastError = true)] private static extern nint SetupDiGetClassDevsW(nint classGuid, nint enumerator, nint parent, uint flags);
	[DllImport("setupapi.dll", SetLastError = true)] [return: MarshalAs(UnmanagedType.Bool)] private static extern bool SetupDiEnumDeviceInfo(nint set, uint index, ref SpDevinfoData data);
	[DllImport("setupapi.dll", SetLastError = true, CharSet = CharSet.Unicode)] [return: MarshalAs(UnmanagedType.Bool)] private static extern bool SetupDiGetDeviceInstanceIdW(nint set, ref SpDevinfoData data, [Out] char[] buffer, int size, out int required);
	[DllImport("setupapi.dll", SetLastError = true)] [return: MarshalAs(UnmanagedType.Bool)] private static extern bool SetupDiGetDeviceRegistryPropertyW(nint set, ref SpDevinfoData data, uint property, out uint type, byte[] buffer, uint size, out uint required);
	[DllImport("setupapi.dll")] [return: MarshalAs(UnmanagedType.Bool)] private static extern bool SetupDiDestroyDeviceInfoList(nint set);
	[DllImport("cfgmgr32.dll")] private static extern int CM_Get_Parent(out uint parent, uint devInst, uint flags);
	[DllImport("cfgmgr32.dll", CharSet = CharSet.Unicode)] private static extern int CM_Get_Device_IDW(uint devInst, [Out] char[] buffer, int length, uint flags);
}

internal static class WindowsSleepCapabilities
{
	// SYSTEM_POWER_CAPABILITIES is 76 bytes; the buffer is larger in case a later Windows grows it.
	internal static SleepCapabilities? Read()
	{
		try
		{
			var buffer = new byte[256];
			return GetPwrCapabilities(buffer) ? SleepCapabilities.FromBuffer(buffer) : null;
		}
		catch (Exception error) when (error is ExternalException or EntryPointNotFoundException or DllNotFoundException) { return null; }
	}

	[DllImport("powrprof.dll", SetLastError = true)] [return: MarshalAs(UnmanagedType.U1)] private static extern bool GetPwrCapabilities([Out] byte[] capabilities);
}
