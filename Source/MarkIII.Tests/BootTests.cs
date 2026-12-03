using GamingMode.Services;

// Eternal Core Mark III tests: boot sequence.
static class BootTests
{
	internal static async Task Run(Action<bool, string> Check)
	{
		await Task.CompletedTask;
		// boot sequence
		{
			var power = BootSequencePolicy.Decide(BootSequenceTrigger.PowerOn, true, true, true, true, false, false);
			Check(power.Play && power.Sound, "power-on into Gaming Mode: play with sound");
			Check(BootSequencePolicy.Decide(BootSequenceTrigger.PowerOn, true, false, true, true, false, false) is { Play: true, Sound: false }, "sound can be off on its own");
			Check(!BootSequencePolicy.Decide(BootSequenceTrigger.PowerOn, false, true, true, true, false, false).Play, "sequence can be off");
			Check(!BootSequencePolicy.Decide(BootSequenceTrigger.PowerOn, true, true, false, true, false, false).Play, "no sequence when the startup splash itself is off");
			Check(!BootSequencePolicy.Decide(BootSequenceTrigger.Wake, true, true, true, false, false, false).Play, "not in Desktop Mode");
			Check(!BootSequencePolicy.Decide(BootSequenceTrigger.Wake, true, true, true, true, true, false).Play, "wake with a game open: no overlay");
			Check(!BootSequencePolicy.Decide(BootSequenceTrigger.PowerOn, true, true, true, true, false, true).Play
				&& !BootSequencePolicy.Decide(BootSequenceTrigger.Wake, true, true, true, true, false, true).Play, "anti-cheat safe mode engaged: never an overlay");
			Check(BootSequencePolicy.Length < BootSequencePolicy.HardLimit && BootSequencePolicy.MaxStartDelay + BootSequencePolicy.Length <= BootSequencePolicy.HardLimit, "the sequence fits inside its hard time box");

			// Mark IV form: the prelude (BootPreludeTimeline), the same numbers as the plugin's coreBootTimeline.ts.
			Check(Math.Abs(BootPreludeTimeline.Length - 4.7) < 1e-9 && BootSequencePolicy.Length == TimeSpan.FromSeconds(4.7), "the prelude is glint, Eternal, the family and the dive: 4.7 s");
			var first = BootPreludeTimeline.At(0);
			Check(first.EternalAlpha == 0 && first.Crimson == 0 && first.Stars == 0 && first.GlintSize > 0, "it opens on black with a small glint");
			var eternal = BootPreludeTimeline.At(0.9 + 1.4 - 1e-6);
			Check(Math.Abs(eternal.EternalAlpha - 1) < 1e-3 && eternal.GlintAlpha < 1e-3 && eternal.StreakAlpha < 1e-3, "Eternal is assembled, the glint gone into the diamond, the streak done");
			var settled = BootPreludeTimeline.At(3.9 - 1e-6);
			Check(Math.Abs(Math.Sin(settled.Worlds[0].T) - 1) < 1e-3 && settled.Worlds.Count == 5, "Core's world settles front and centre");
			var crimson = BootPreludeTimeline.At(4.7);
			Check(Math.Abs(crimson.Crimson - 1) < 1e-9 && crimson.Camera > 14, "the dive ends on full crimson");
			bool smooth = true;
			for (double t = 0; t < 4.7; t += 0.01)
			{
				var a = BootPreludeTimeline.At(t); var b = BootPreludeTimeline.At(t + 0.01);
				if (Math.Abs(a.EternalAlpha - b.EternalAlpha) > 0.1 || Math.Abs(a.Crimson - b.Crimson) > 0.1 || Math.Abs(a.Stars - b.Stars) > 0.1) smooth = false;
			}
			Check(smooth, "every hand-off flows: no jump between beats");
			Check(BootPreludeTimeline.At(0.2, reduced: true).Camera == 1 && Math.Abs(BootPreludeTimeline.At(1.6, reduced: true).Crimson - 1) < 1e-9, "reduced motion: no zoom, a fade to crimson");
			Check(BootPreludeArt.EternalHeart.Length == 4 && BootPreludeArt.Lock.StartsWith("M") && BootPreludeArt.Back.StartsWith("M"), "Eternal's mark comes from the brand masters");
			var json = System.Text.Json.JsonDocument.Parse(BootHandoff.Json("boot", "id-1", 1700000000000, "prelude", false)).RootElement;
			Check(json.GetProperty("kind").GetString() == "boot" && json.GetProperty("state").GetString() == "prelude" && json.GetProperty("at").GetInt64() == 1700000000000, "the cue's shape is what core_boot_cue.py reads");
			string folder = Path.Combine(Path.GetTempPath(), "core-boot-cue-" + Guid.NewGuid().ToString("N"));
			BootHandoffWriter.Folder = folder;
			Check(!BootHandoffWriter.HandedOff(), "no cue, nothing to hand off");
			Check(BootHandoffWriter.Begin("boot", false) && BootHandoffWriter.HandedOff(), "boot cue written and handed off");
			var written = System.Text.Json.JsonDocument.Parse(File.ReadAllText(Path.Combine(folder, BootHandoff.FileName))).RootElement;
			Check(written.GetProperty("state").GetString() == "handedOff", "the hand-off is recorded");
			Check(BootHandoffWriter.Begin("wake", true, "handedOff") && !BootHandoffWriter.HandedOff() && BootHandoffWriter.Skipped(), "a wake cue is never 'handed off' again, but can be skipped");
			BootHandoffWriter.Forget(); BootHandoffWriter.Folder = null;
			try { Directory.Delete(folder, true); } catch { }

			var skip = new BootSkipDetector();
			Check(!skip.Observe(new ulong[] { 0, 0b100 }), "first sample only records what is already held");
			Check(!skip.Observe(new ulong[] { 0, 0b100 }), "a key held since the start does not skip");
			Check(skip.Observe(new ulong[] { 0x1000, 0b100 }), "a newly pressed controller button skips");
			var again = new BootSkipDetector();
			again.Observe(new ulong[] { 0b1 });
			again.Observe(new ulong[] { 0 });
			Check(again.Observe(new ulong[] { 0b1 }), "releasing and pressing again skips");
			var late = new BootSkipDetector();
			late.Observe(new ulong[] { 0 });
			Check(late.Observe(new ulong[] { 0, 0x10 }), "a controller connected during the sequence can skip too");
		}
	}
}
