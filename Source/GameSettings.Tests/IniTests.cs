using GamingMode.Services;

static class IniTests
{
	// The part of OptiScaler 0.9.5's OptiScaler.ini the rows write (keys and defaults as released; comments shortened).
	internal const string Ini = "[Upscalers]\r\n; Dx11 upscaler\r\nDx11Upscaler=auto\r\nDx12Upscaler=auto\r\nVulkanUpscaler=auto\r\n\r\n[FrameGen]\r\nEnabled=auto\r\nFGInput=auto\r\nFGOutput=auto\r\n\r\n[FSR]\r\nUpscalerIndex=auto\r\n\r\n[Sharpness]\r\nOverrideSharpness=auto\r\nSharpness=auto\r\n\r\n[OutputScaling]\r\nEnabled=auto\r\nMultiplier=auto\r\n";

	internal static void Run(Action<bool, string> check)
	{
		check(OptiScalerPolicy.ReadOptions(Ini).Values.All(value => value is "auto" or "off"), "INI: a fresh install reads Automatic / Off");
		string text = Ini;
		foreach ((string id, string value) in new[] { ("dx12", "fsr"), ("dx11", "xess"), ("vulkan", "fsr"), ("fsr", "fsr4"), ("fg", "optifg"), ("output", "1.5"), ("sharpness", "0.4") })
			foreach ((string section, string key, string setting) in OptiScalerPolicy.Edits(id, value)!) text = OptiIni.Set(text, section, key, setting);
		Dictionary<string, string> read = OptiScalerPolicy.ReadOptions(text);
		check(read["dx12"] == "fsr" && read["dx11"] == "xess" && read["vulkan"] == "fsr" && read["fsr"] == "fsr4" && read["fg"] == "optifg" && read["output"] == "1.5" && read["sharpness"] == "0.4", "INI: every row reads back what it wrote");
		check(OptiIni.Get(text, "Upscalers", "Dx12Upscaler") == "fsr31" && OptiIni.Get(text, "Upscalers", "Dx11Upscaler") == "xess_12" && OptiIni.Get(text, "FSR", "UpscalerIndex") == "0", "INI: OptiScaler's own values (fsr31, xess_12, index 0 = FSR 4)");
		check(OptiIni.Get(text, "FrameGen", "FGInput") == "upscaler" && OptiIni.Get(text, "FrameGen", "FGOutput") == "fsrfg", "INI: OptiFG is upscaler input with FSR FG output");
		check(text.Contains("; Dx11 upscaler\r\n") && !text.Replace("\r\n", "").Contains('\n'), "INI: comments and CRLF kept");
		string added = OptiIni.Set("[FSR]\nVerticalFov=auto\n\n[Menu]\nScale=1\n", "FSR", "UpscalerIndex", "1");
		check(added == "[FSR]\nVerticalFov=auto\nUpscalerIndex=1\n\n[Menu]\nScale=1\n", "INI: a missing key goes at the end of its section");
		check(OptiIni.Set("[Menu]\nScale=1\n", "Sharpness", "Sharpness", "0.2") == "[Menu]\nScale=1\n\n[Sharpness]\nSharpness=0.2\n", "INI: a missing section is appended");
		check(OptiScalerPolicy.ReadOptions(OptiIni.Set(Ini, "Upscalers", "Dx12Upscaler", "dlss"))["dx12"] == "custom", "INI: a value no row writes reads as custom");
		check(OptiScalerPolicy.Edits("fg", "nofg") is null && OptiScalerPolicy.Edits("output", "9.0") is null, "INI: nothing outside the rows' values");
		bool threw = false;
		try { OptiIni.Set(Ini, "FSR", "UpscalerIndex", "0\r\n[Evil]"); } catch (ArgumentException) { threw = true; }
		check(threw, "INI: a value cannot add lines");
	}
}
