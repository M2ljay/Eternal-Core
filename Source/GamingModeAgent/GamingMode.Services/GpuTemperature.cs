using System;
using System.Runtime.InteropServices;
using System.Threading;

namespace GamingMode.Services;

// Eternal Core 3.4.5: the graphics card's temperature for the Dashboard's Usage page, from NVIDIA's NVML (nvml.dll, which
// the NVIDIA driver installs in System32; any user may read temperatures through it, no administrator rights, no extra
// driver). Other cards (AMD, Intel) and every failure answer null, and the Usage page leaves the value out. Read at most
// once every two seconds; after a failure to load NVML it is not tried again for ten minutes. The CPU has no such source
// on Windows (its sensors need a kernel driver, which Core does not install), so it is not read at all.
internal static class GpuTemperature
{
	private static readonly object Sync = new();
	private static bool _initialised;
	private static IntPtr _device;
	private static long _retryAfter;
	private static (long At, double? Value) _last = (0, null);

	internal static double? ReadCelsius()
	{
		if (!OperatingSystem.IsWindows()) return null;
		long now = Environment.TickCount64;
		lock (Sync)
		{
			if (now - _last.At < 2000 && _last.At != 0) return _last.Value;
			double? value = null;
			try
			{
				if (!_initialised)
				{
					if (now < _retryAfter) return null;
					if (nvmlInit_v2() != 0 || nvmlDeviceGetHandleByIndex_v2(0, out _device) != 0) { _retryAfter = now + 600_000; return null; }
					_initialised = true;
				}
				if (nvmlDeviceGetTemperature(_device, 0, out uint celsius) == 0 && celsius is > 0 and < 130) value = celsius;
			}
			catch (Exception error) when (error is DllNotFoundException or EntryPointNotFoundException or BadImageFormatException or SEHException)
			{
				_initialised = false;
				_retryAfter = now + 600_000;
			}
			_last = (now, value);
			return value;
		}
	}

	[DllImport("nvml.dll")] private static extern int nvmlInit_v2();
	[DllImport("nvml.dll")] private static extern int nvmlDeviceGetHandleByIndex_v2(uint index, out IntPtr device);
	// sensorType 0 = NVML_TEMPERATURE_GPU.
	[DllImport("nvml.dll")] private static extern int nvmlDeviceGetTemperature(IntPtr device, int sensorType, out uint celsius);
}
