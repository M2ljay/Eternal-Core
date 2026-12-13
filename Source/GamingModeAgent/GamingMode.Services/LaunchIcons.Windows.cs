using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;

namespace GamingMode.Services;

// Eternal Core 3.5.2 (Warp): a game's own executable icon at its largest size, read from the file's resources as data
// (LOAD_LIBRARY_AS_DATAFILE: nothing of the game runs). The first group icon is the one Explorer shows; its largest image
// is taken as it is (a PNG) or encoded (a 32-bit bitmap, LaunchIconPolicy.IconImageToPng). Never scaled: under
// LaunchIconPolicy.MinShownPx there is no icon.
internal static class ExecutableIconReader
{
	private const uint LoadLibraryAsDatafile = 0x00000002, LoadLibraryAsImageResource = 0x00000020;
	private static readonly IntPtr RtIcon = new(3), RtGroupIcon = new(14);

	public static byte[]? LargestPng(string executable)
	{
		if (!OperatingSystem.IsWindows() || !File.Exists(executable)) return null;
		IntPtr module = LoadLibraryEx(executable, IntPtr.Zero, LoadLibraryAsDatafile | LoadLibraryAsImageResource);
		if (module == IntPtr.Zero) return null;
		try
		{
			// The first group icon, read inside the enumeration: a string name's pointer is valid only there.
			byte[]? directory = null;
			EnumResourceNames(module, RtGroupIcon, (handle, type, name, param) => { directory = Resource(handle, name, type); return false; }, IntPtr.Zero);
			if (directory is null) return null;
			IconDirEntry? entry = LaunchIconPolicy.LargestEntry(LaunchIconPolicy.ParseGroupIcon(directory));
			if (entry is null) return null;
			return LaunchIconPolicy.IconImageToPng(Resource(module, new IntPtr(entry.Id), RtIcon));
		}
		catch (Exception error) when (error is ExternalException or ArgumentException or OverflowException) { return null; }
		finally { FreeLibrary(module); }
	}

	// A resource's bytes, copied out before the module is freed.
	private static byte[]? Resource(IntPtr module, IntPtr name, IntPtr type)
	{
		IntPtr info = FindResource(module, name, type);
		if (info == IntPtr.Zero) return null;
		uint size = SizeofResource(module, info);
		if (size == 0 || size > LaunchIconPolicy.MaxBytes) return null;
		IntPtr loaded = LoadResource(module, info);
		IntPtr data = loaded == IntPtr.Zero ? IntPtr.Zero : LockResource(loaded);
		if (data == IntPtr.Zero) return null;
		var bytes = new byte[size];
		Marshal.Copy(data, bytes, 0, (int)size);
		return bytes;
	}

	private delegate bool EnumResNameProc(IntPtr module, IntPtr type, IntPtr name, IntPtr param);

	[DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
	private static extern IntPtr LoadLibraryEx(string fileName, IntPtr reserved, uint flags);
	[DllImport("kernel32.dll", SetLastError = true)]
	private static extern bool FreeLibrary(IntPtr module);
	[DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
	private static extern bool EnumResourceNames(IntPtr module, IntPtr type, EnumResNameProc callback, IntPtr param);
	[DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
	private static extern IntPtr FindResource(IntPtr module, IntPtr name, IntPtr type);
	[DllImport("kernel32.dll", SetLastError = true)]
	private static extern uint SizeofResource(IntPtr module, IntPtr info);
	[DllImport("kernel32.dll", SetLastError = true)]
	private static extern IntPtr LoadResource(IntPtr module, IntPtr info);
	[DllImport("kernel32.dll")]
	private static extern IntPtr LockResource(IntPtr data);
}
