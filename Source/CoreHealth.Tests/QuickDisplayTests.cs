using GamingMode.Services;

// Eternal Core 3.4.15 (QUEUE-3.4.15 item 27): Quick Access > Core's display mode and Windows' VRR switch: which TV-first
// modes a display offers, which one it is in, the request checks and the registry value (every other entry kept).
static class QuickDisplayTests
{
	internal static void Run(Action<bool, string> Check)
	{
		var c9 = new List<(int, int, int)> { (3840, 2160, 120), (3840, 2160, 119), (3840, 2160, 60), (3840, 2160, 59), (2560, 1440, 120), (1920, 1080, 120), (1920, 1080, 60), (1280, 720, 60) };
		var offered = QuickDisplayPolicy.Offered(c9);
		Check(string.Join(",", offered.Select(choice => choice.Id)) == "4k120,4k60,1440p120,1080p120", "display: an LG C9 over HDMI 2.1 offers all four TV modes, in order");
		Check(offered[0].RefreshHz == 120 && offered[1].RefreshHz == 60, "display: each choice uses the exact refresh the display lists (the highest within 1 Hz)");
		Check(QuickDisplayPolicy.Offered(new List<(int, int, int)> { (3840, 2160, 60), (1920, 1080, 60) }).Select(choice => choice.Id).SequenceEqual(new[] { "4k60" }), "display: an HDMI 2.0 TV offers 4K60 only");
		Check(QuickDisplayPolicy.Current(3840, 2160, 119) == "4k120" && QuickDisplayPolicy.Current(3840, 2160, 59) == "4k60" && QuickDisplayPolicy.Current(1280, 720, 60) is null, "display: the mode now, 59.94 and 119.88 included; another mode is none of them");

		Dictionary<string, string?> Body(params (string Key, string? Value)[] items) => items.ToDictionary(item => item.Key, item => item.Value);
		Check(QuickDisplayPolicy.ParseSet(Body(("mode", "4k120"), ("vrr", "true"))).Request is { Mode: "4k120", Vrr: true }, "display: mode and VRR read");
		Check(QuickDisplayPolicy.ParseSet(Body(("mode", "8k"))).Error == "bad-request" && QuickDisplayPolicy.ParseSet(Body(("vrr", "yes"))).Error == "bad-request"
			&& QuickDisplayPolicy.ParseSet(Body(("hdr", "true"))).Error == "bad-request" && QuickDisplayPolicy.ParseSet(null).Error == "bad-request", "display: unknown modes, values and fields refused");

		Check(QuickDisplayPolicy.VrrSetting("SwapEffectUpgradeEnable=1;VRROptimizeEnable=0;", true) == "VRROptimizeEnable=1;SwapEffectUpgradeEnable=1;", "vrr: on, every other entry kept");
		Check(QuickDisplayPolicy.VrrSetting(null, false) == "VRROptimizeEnable=0;" && QuickDisplayPolicy.VrrOn("VRROptimizeEnable=1;") == true && QuickDisplayPolicy.VrrOn("AutoHDREnable=1;") is null, "vrr: written from nothing, read back");
	}
}
