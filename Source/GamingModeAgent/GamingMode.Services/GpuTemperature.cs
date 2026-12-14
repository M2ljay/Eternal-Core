using System;
using System.Runtime.InteropServices;

namespace GamingMode.Services;

// Eternal Core 3.4.5: the graphics card's temperature for the Dashboard's Usage page, from the card vendor's own library
// that its driver installs in System32, which any user may read (no administrator rights, no extra driver):
// - NVIDIA: NVML (nvml.dll), nvmlDeviceGetTemperature (GPU core);
// - AMD: ADL (atiadlxx.dll), the PM log's edge temperature (ADL2_New_QueryPMLogData_Get, sensor 8), else Overdrive N's.
// Intel and every failure answer null, and the Usage page leaves the value out. Read at most once every two seconds; a
// vendor whose library fails to load is not tried again for ten minutes. The CPU has no such source on Windows (its
// sensors need a kernel driver, which Core does not install), so it is not read at all.
// 3.5.3 (Core performance overlay): ReadSensors adds, from the same libraries and the same calls' neighbours, the
// hotspot temperature, the graphics clock and the board power: AMD's PM log sensors 27 (hotspot), 1 (GFXCLK, MHz) and
// 23 (ASIC power, W); NVIDIA's nvmlDeviceGetClockInfo (graphics, MHz) and nvmlDeviceGetPowerUsage (mW). Cached for one
// second. A sensor the card does not report is null.
internal readonly record struct GpuSensorReading(double? TemperatureC, double? HotspotC, double? ClockMhz, double? PowerW);

internal static class GpuTemperature
{
	private static (long At, GpuSensorReading Value) _lastSensors = (0, default);

	internal static GpuSensorReading ReadSensors()
	{
		if (!OperatingSystem.IsWindows()) return default;
		long now = Environment.TickCount64;
		lock (Sync)
		{
			if (_lastSensors.At != 0 && now - _lastSensors.At < 1000) return _lastSensors.Value;
			GpuSensorReading value = NvidiaSensors(now) ?? AmdSensors(now) ?? default;
			_lastSensors = (now, value);
			return value;
		}
	}

	private static GpuSensorReading? NvidiaSensors(long now)
	{
		double? temperature = Nvidia(now);
		if (!_nvidiaReady) return null;
		try
		{
			double? clock = nvmlDeviceGetClockInfo(_nvidiaDevice, 0, out uint mhz) == 0 && mhz is >= 100 and <= 10000 ? mhz : null;
			double? power = nvmlDeviceGetPowerUsage(_nvidiaDevice, out uint milliwatts) == 0 && milliwatts is > 0 and < 2_000_000 ? milliwatts / 1000.0 : null;
			return new GpuSensorReading(temperature, null, clock, power);
		}
		catch (Exception error) when (error is DllNotFoundException or EntryPointNotFoundException or BadImageFormatException or SEHException)
		{
			return new GpuSensorReading(temperature, null, null, null);
		}
	}

	private static GpuSensorReading? AmdSensors(long now)
	{
		if (now < _amdRetry) return null;
		double? temperature = Amd(now);
		if (_adl == IntPtr.Zero || _adlAdapter < 0) return null;
		try
		{
			var log = new PmLogOutput { Size = Marshal.SizeOf<PmLogOutput>(), Sensors = new int[MaxSensors * 2] };
			if (ADL2_New_QueryPMLogData_Get(_adl, _adlAdapter, ref log) != 0) return new GpuSensorReading(temperature, null, null, null);
			double? Sensor(int index, double minimum, double maximum) =>
				log.Sensors[index * 2] != 0 && log.Sensors[index * 2 + 1] > minimum && log.Sensors[index * 2 + 1] < maximum ? log.Sensors[index * 2 + 1] : null;
			return new GpuSensorReading(temperature, Sensor(HotspotSensor, 0, 130), Sensor(GfxClockSensor, 99, 10001), Sensor(AsicPowerSensor, 0, 2000));
		}
		catch (Exception error) when (error is DllNotFoundException or EntryPointNotFoundException or BadImageFormatException or SEHException)
		{
			return new GpuSensorReading(temperature, null, null, null);
		}
	}

	private static readonly object Sync = new();
	private static (long At, double? Value) _last = (0, null);
	private static long _nvidiaRetry, _amdRetry;
	private static bool _nvidiaReady;
	private static IntPtr _nvidiaDevice;
	private static IntPtr _adl;
	private static int _adlAdapter = -1;

	internal static double? ReadCelsius()
	{
		if (!OperatingSystem.IsWindows()) return null;
		long now = Environment.TickCount64;
		lock (Sync)
		{
			if (_last.At != 0 && now - _last.At < 2000) return _last.Value;
			double? value = Nvidia(now) ?? Amd(now);
			_last = (now, value);
			return value;
		}
	}

	internal static bool Plausible(double celsius) => celsius is > 0 and < 130;

	private static double? Nvidia(long now)
	{
		if (now < _nvidiaRetry) return null;
		try
		{
			if (!_nvidiaReady)
			{
				if (nvmlInit_v2() != 0 || nvmlDeviceGetHandleByIndex_v2(0, out _nvidiaDevice) != 0) { _nvidiaRetry = now + 600_000; return null; }
				_nvidiaReady = true;
			}
			return nvmlDeviceGetTemperature(_nvidiaDevice, 0, out uint celsius) == 0 && Plausible(celsius) ? celsius : null;
		}
		catch (Exception error) when (error is DllNotFoundException or EntryPointNotFoundException or BadImageFormatException or SEHException)
		{
			_nvidiaReady = false;
			_nvidiaRetry = now + 600_000;
			return null;
		}
	}

	private static double? Amd(long now)
	{
		if (now < _amdRetry) return null;
		try
		{
			if (_adl == IntPtr.Zero)
			{
				if (ADL2_Main_Control_Create(Alloc, 1, out _adl) != 0 || _adl == IntPtr.Zero) { _adl = IntPtr.Zero; _amdRetry = now + 600_000; return null; }
				_adlAdapter = -1;
				if (ADL2_Adapter_NumberOfAdapters_Get(_adl, out int count) == 0)
					for (int index = 0; index < count && index < 64; index++)
						if (ADL2_Adapter_Active_Get(_adl, index, out int active) == 0 && active != 0) { _adlAdapter = index; break; }
				if (_adlAdapter < 0) { _amdRetry = now + 600_000; return null; }
			}
			var log = new PmLogOutput { Size = Marshal.SizeOf<PmLogOutput>(), Sensors = new int[MaxSensors * 2] };
			if (ADL2_New_QueryPMLogData_Get(_adl, _adlAdapter, ref log) == 0 && log.Sensors[EdgeSensor * 2] != 0 && Plausible(log.Sensors[EdgeSensor * 2 + 1]))
				return log.Sensors[EdgeSensor * 2 + 1];
			if (ADL2_OverdriveN_Temperature_Get(_adl, _adlAdapter, 1, out int milli) == 0 && Plausible(milli / 1000.0))
				return Math.Round(milli / 1000.0);
			return null;
		}
		catch (Exception error) when (error is DllNotFoundException or EntryPointNotFoundException or BadImageFormatException or SEHException)
		{
			_adl = IntPtr.Zero;
			_amdRetry = now + 600_000;
			return null;
		}
	}

	private const int MaxSensors = 256, EdgeSensor = 8; // ADL_PMLOG_MAX_SENSORS, ADL_PMLOG_TEMPERATURE_EDGE
	// ADL_PMLOG_CLK_GFXCLK, ADL_PMLOG_ASIC_POWER, ADL_PMLOG_TEMPERATURE_HOTSPOT (ADL SDK ADLSensorType).
	private const int GfxClockSensor = 1, AsicPowerSensor = 23, HotspotSensor = 27;

	// ADLPMLogDataOutput: int size; ADLSingleSensorData { int supported; int value; } sensors[256].
	[StructLayout(LayoutKind.Sequential)]
	private struct PmLogOutput
	{
		public int Size;
		[MarshalAs(UnmanagedType.ByValArray, SizeConst = MaxSensors * 2)] public int[] Sensors;
	}

	[UnmanagedFunctionPointer(CallingConvention.StdCall)] private delegate IntPtr AllocDelegate(int size);
	private static readonly AllocDelegate Alloc = size => Marshal.AllocCoTaskMem(size);

	[DllImport("nvml.dll")] private static extern int nvmlInit_v2();
	[DllImport("nvml.dll")] private static extern int nvmlDeviceGetHandleByIndex_v2(uint index, out IntPtr device);
	// sensorType 0 = NVML_TEMPERATURE_GPU.
	[DllImport("nvml.dll")] private static extern int nvmlDeviceGetTemperature(IntPtr device, int sensorType, out uint celsius);
	// clockType 0 = NVML_CLOCK_GRAPHICS (MHz); power in milliwatts.
	[DllImport("nvml.dll")] private static extern int nvmlDeviceGetClockInfo(IntPtr device, int clockType, out uint mhz);
	[DllImport("nvml.dll")] private static extern int nvmlDeviceGetPowerUsage(IntPtr device, out uint milliwatts);

	[DllImport("atiadlxx.dll")] private static extern int ADL2_Main_Control_Create(AllocDelegate callback, int connectedOnly, out IntPtr context);
	[DllImport("atiadlxx.dll")] private static extern int ADL2_Adapter_NumberOfAdapters_Get(IntPtr context, out int count);
	[DllImport("atiadlxx.dll")] private static extern int ADL2_Adapter_Active_Get(IntPtr context, int adapter, out int active);
	[DllImport("atiadlxx.dll")] private static extern int ADL2_New_QueryPMLogData_Get(IntPtr context, int adapter, ref PmLogOutput output);
	// iTemperatureType 1 = edge; millidegrees Celsius.
	[DllImport("atiadlxx.dll")] private static extern int ADL2_OverdriveN_Temperature_Get(IntPtr context, int adapter, int type, out int milli);
}
