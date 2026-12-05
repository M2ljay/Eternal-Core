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

			// Mark IV form (3.4.6): the prelude (BootPreludeTimeline), the same numbers as the plugin's coreBootTimeline.ts.
			Check(Math.Abs(BootPreludeTimeline.HandoffAt - 0.42) < 1e-9 && BootSequencePolicy.Length == TimeSpan.FromSeconds(0.42), "the prelude is the spark's first 0.42 s, then it holds");
			var first = BootPreludeTimeline.At(0);
			Check(first.SparkOpacity == 0 && first.SparkScale == 0, "it opens on the stars alone");
			var held = BootPreludeTimeline.At(BootPreludeTimeline.HandoffAt);
			Check(Math.Abs(held.SparkOpacity - 1) < 1e-9 && Math.Abs(held.SparkScale - 1) < 1e-9 && Math.Abs(held.SparkRotate - 14) < 1e-9, "the held frame: the spark at its fullest, turned 14 degrees");
			Check(BootPreludeTimeline.At(5) == held, "after the prelude it holds that frame");
			bool smooth = true;
			for (double t = 0; t < BootPreludeTimeline.HandoffAt; t += 0.005)
			{
				var x = BootPreludeTimeline.At(t); var y = BootPreludeTimeline.At(t + 0.005);
				if (y.SparkOpacity < x.SparkOpacity || y.SparkOpacity - x.SparkOpacity > 0.15) smooth = false;
			}
			Check(smooth, "the spark scales in in one continuous move");
			var r = BootPreludeTimeline.At(0.2, reduced: true);
			Check(r.SparkScale == 1 && r.SparkRotate == 14 && r.SparkOpacity > 0 && r.SparkOpacity < 1 && BootPreludeTimeline.At(0.42, reduced: true) == held, "reduced motion: no movement, a fade to the same held frame");
			var visual = File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "BootSequenceVisual.cs.txt"));
			Check(visual.Contains("BootPreludeArt.Spark") && visual.Contains("yield return to;") && visual.Contains("BootHandoffWriter.StartedAt"), "the splash draws the master's spark, ends its key frames on the held frame, and runs its stars on the cue's clock");
			// 3.4.9 (TV: the boot sat on its first frame): the clock starts on the first presented frame, before the TV gate.
			int start = visual.IndexOf("internal void Start(Dispatcher dispatcher, Task gate)", StringComparison.Ordinal);
			int cue = visual.IndexOf("BootHandoffWriter.Begin(\"boot\", _reduced);", start, StringComparison.Ordinal), sky = visual.IndexOf("_stars.SkyStart = BootHandoffWriter.StartedAt;", start, StringComparison.Ordinal);
			int drift = visual.IndexOf("_stars.Begin();", start, StringComparison.Ordinal), input = visual.IndexOf("_input = BootSequenceInput.TryStart(", start, StringComparison.Ordinal), wait = visual.IndexOf("gate.WaitAsync(", start, StringComparison.Ordinal);
			Check(start > 0 && cue > start && sky > cue && drift > sky && input > drift && wait > input, "boot: the cue, the drifting stars and the skip input start on the first frame; only then the TV gate is awaited");
			int intro = visual.IndexOf("private void BeginIntro(string why)", StringComparison.Ordinal);
			Check(intro > 0 && visual.IndexOf("_intro.Begin(_canvas, true);", StringComparison.Ordinal) > intro && visual.IndexOf("_intro.Begin(", StringComparison.Ordinal) == visual.LastIndexOf("_intro.Begin(", StringComparison.Ordinal)
				&& visual.Contains("BeginIntro(\"Big Picture is ready\");") && visual.Contains("BeginIntro(why)"), "boot: the spark starts once, after the TV gate or as soon as Big Picture is ready, whichever is first");
			Check(visual.Contains("ms after the first frame ({why}).") && visual.Contains("Big Picture ready {Environment.TickCount64 - _shownAt} ms after the first frame.") && visual.Contains("held frame reached {Environment.TickCount64 - _shownAt} ms"),
				"boot: agent.log times each stage from the first frame");
			Check(BootPreludeArt.Spark.StartsWith("M") && BootPreludeArt.Stars.Length == 420, "the spark and the stars come from the masters (the plugin's own seeded field)");
			int red = 0; foreach (var s in BootPreludeArt.Stars) if (s.Kind == 1) red++;
			Check(red > 10 && red < 35, $"about 4.8% of the stars are Core crimson ({red} of 420)");
			var sky0 = new List<BootPreludeTimeline.StarDot>(BootPreludeTimeline.Stars(0)); var sky1 = new List<BootPreludeTimeline.StarDot>(BootPreludeTimeline.Stars(10));
			Check(sky0.Count > 100 && sky1.Count > 100 && (sky0[0].X != sky1[0].X || sky0[0].Y != sky1[0].Y), "the stars drift with the clock");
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
