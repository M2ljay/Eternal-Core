using GamingMode.Services;

// Eternal Core tests: the mode-switch transitions (3.4.18, queue V29: Gemini's sequence on the boot's 2.5D mark, never
// slowing the switch, a crossfade under reduced motion, Core's starfield) and their text.
static class TransitionTests
{
	internal static async Task Run(Action<bool, string> Check)
	{
		await Task.CompletedTask;
		const TransitionDirection Gaming = TransitionDirection.ToGaming, Desktop = TransitionDirection.ToDesktop;
		const TransitionMotion Full = TransitionMotion.Full, Static = TransitionMotion.Static;
		static TimeSpan At(double seconds) => TimeSpan.FromSeconds(seconds);
		static bool Near(double a, double b, double e = 1e-9) => Math.Abs(a - b) <= e;
		var directions = new[] { Gaming, Desktop };

		// Gemini's sequence, pinned
		Check(Near(ModeTransitionTimeline.Sweep.Begin, 0.25) && Near(ModeTransitionTimeline.Sweep.End, 1.60)
			&& Near(ModeTransitionTimeline.Blade(Gaming, 0).Begin, 0.55) && Near(ModeTransitionTimeline.Blade(Gaming, 2).End, 1.70)
			&& Near(ModeTransitionTimeline.Shock.Begin, 1.58) && Near(ModeTransitionTimeline.Shock.End, 2.38)
			&& Near(ModeTransitionTimeline.ShockFrom, 1.05) && Near(ModeTransitionTimeline.ShockTo, 2.30)
			&& Near(ModeTransitionTimeline.GamingLabel.Begin, 1.25) && Near(ModeTransitionTimeline.GamingLabel.End, 1.67),
			"into Gaming Mode: Gemini's orbit sweep, blades, shockwave and label times");
		Check(Near(ModeTransitionTimeline.Drain.Begin, 0.25) && Near(ModeTransitionTimeline.Drain.End, 1.60)
			&& Near(ModeTransitionTimeline.DesktopLabel.Begin, 0.65) && Near(ModeTransitionTimeline.DesktopLabel.End, 1.10),
			"to Desktop: Gemini's stand-down and label times");
		Check(Near(ModeTransitionTimeline.GamingStarsFrom, 0.020) && Near(ModeTransitionTimeline.GamingStarsTo, 0.075)
			&& Near(ModeTransitionTimeline.DesktopStarsFrom, 0.045) && Near(ModeTransitionTimeline.DesktopStarsTo, 0.002),
			"the stars speed up into Gaming Mode and slow to Desktop");
		Check(Near(ModeTransitionTimeline.SequenceLength(Gaming), 2.38) && Near(ModeTransitionTimeline.SequenceLength(Desktop), 1.60),
			"full sequences: 2.38 s and 1.60 s (the glide out is the callers' hand-off fade)");

		// what it shows
		var dark = ModeTransitionTimeline.Sequence(Gaming, 0.2);
		Check(dark.Fill == 0 && dark.Core == 0 && dark.Inner == 0 && dark.Outer0 == 0 && dark.LabelAlpha == 0 && dark.EmblemAlpha > 0,
			"into Gaming Mode: the emblem enters with its reactor dark");
		var lit = ModeTransitionTimeline.Settled(Gaming);
		Check(lit.Fill == 1 && lit.Turn == 1 && lit.Outer0 == 1 && lit.Outer1 == 1 && lit.Outer2 == 1 && lit.Inner == 1 && lit.Core == 1
			&& lit.LabelAlpha == 1 && lit.ShockAlpha == 0, "into Gaming Mode: lit (crimson orbit, blades, pupil) with its label, the shockwave spent");
		var mid = ModeTransitionTimeline.Sequence(Gaming, 0.9);
		Check(mid.Turn > 0 && mid.Turn < 1 && mid.Fill == mid.Turn, "the world sweeps clockwise and the crimson fills the orbit behind it");
		Check(mid.Outer0 > mid.Outer1 && mid.Outer1 >= mid.Outer2, "the outer blades light in turn");
		var start = ModeTransitionTimeline.Sequence(Desktop, 0.1);
		Check(start.Fill == 1 && start.Core == 1 && start.Outer0 == 1, "to Desktop: it starts lit at full power");
		var stand = ModeTransitionTimeline.Sequence(Desktop, 0.9);
		Check(stand.Turn < 0 && Near(stand.Fill, 1 + stand.Turn), "to Desktop: the world sweeps back counter-clockwise, draining the crimson");
		Check(stand.Outer2 < stand.Outer1 && stand.Outer1 <= stand.Outer0, "to Desktop: the blades dim in reverse");
		var off = ModeTransitionTimeline.Settled(Desktop);
		Check(off.Fill == 0 && off.Core == 0 && off.Outer0 == 0 && off.Outer2 == 0 && off.LabelAlpha == 1 && off.ShockAlpha == 0
			&& Near(off.Glow, ModeTransitionTimeline.DesktopEmber), "to Desktop: dark, platinum orbit, its label, a faint ember");
		int shocks = 0; double previous = 0;
		for (double s = 0; s <= 3; s += 0.01)
		{
			double a = ModeTransitionTimeline.Sequence(Gaming, s).ShockAlpha;
			if (a > 0 && previous == 0) shocks++;
			previous = a;
		}
		Check(shocks == 1, "one crimson shockwave");
		Check(directions.All(d => Enumerable.Range(0, 300).All(i => ModeTransitionTimeline.Sequence(d, i * 0.01).ShockAlpha == 0 || d == Gaming)),
			"no shockwave to Desktop");
		Check(ModeTransitionTimeline.Sequence(Gaming, 0).StarSpeed < ModeTransitionTimeline.Sequence(Gaming, 2.38).StarSpeed
			&& ModeTransitionTimeline.Sequence(Desktop, 0).StarSpeed > ModeTransitionTimeline.Sequence(Desktop, 1.6).StarSpeed,
			"star speed follows the direction");

		// never slows the switch
		foreach (var direction in directions)
		{
			double floor = ModeTransitionTimeline.Floor(direction).TotalSeconds, length = ModeTransitionTimeline.SequenceLength(direction);
			double quick = ModeTransitionTimeline.PlannedRate(direction, null);
			Check(Near(ModeTransitionTimeline.IntroLength(direction, Full, quick), floor, 1e-6),
				$"{direction}: with no earlier switch the sequence compresses to the floor ({floor:0.0} s)");
			var clock = new TransitionClock(direction, Full, quick);
			var atFloor = clock.FrameAt(floor);
			Check(direction == Gaming ? atFloor.Fill == 1 && atFloor.Core == 1 && atFloor.LabelAlpha == 1 : atFloor.Fill == 0 && atFloor.Core == 0 && atFloor.LabelAlpha == 1,
				$"{direction}: compressed, it is {(direction == Gaming ? "lit" : "dark")} by the floor");
			Check(ModeTransitionTimeline.PlannedRate(direction, length - 0.01) > 1 && ModeTransitionTimeline.PlannedRate(direction, length + 2) == 1,
				$"{direction}: the full sequence plays only after a switch that took that long anyway");
			Check(ModeTransitionTimeline.PlannedRate(direction, double.NaN) == quick, $"{direction}: a bad measure plans a quick switch");
			// planned slow, ready early: the rest catches up by the hand-off, never slower than its own pace
			var slow = new TransitionClock(direction, Full, 1);
			slow.Ready(0.2, floor);
			Check(slow.SequenceAt(floor) >= length - 1e-9 && Near(slow.DoneAt, floor, 1e-9),
				$"{direction}: a hand-off sooner than planned: the rest catches up by the fade");
			var late = new TransitionClock(direction, Full, 1);
			late.Ready(floor + 0.1, floor + 0.1);
			Check(Near(late.DoneAt, floor + 0.1 + ModeTransitionTimeline.CatchUpMin), $"{direction}: a late hand-off never waits for the sequence (the catch-up runs with the fade)");
			var paced = new TransitionClock(direction, Full, quick);
			paced.Ready(0.2, floor);
			Check(Near(paced.DoneAt, floor, 1e-6), $"{direction}: a compressed sequence keeps its own pace after the switch is ready");
			bool monotone = true; double last = -1;
			for (double t = 0; t < 5; t += 0.005) { double s = slow.SequenceAt(t); if (s < last - 1e-12) monotone = false; last = s; }
			Check(monotone, $"{direction}: the sequence never runs backwards");
			// the wait: the core breathes
			var waiting = new TransitionClock(direction, Full, quick);
			double done = waiting.DoneAt, low = 1, high = 0;
			for (double t = done; t < done + 4; t += 0.01) { double b = ModeTransitionTimeline.Breath(t - done); low = Math.Min(low, b); high = Math.Max(high, b); }
			Check(Near(low, ModeTransitionTimeline.BreathLow, 1e-3) && Near(high, 1, 1e-9) && Near(ModeTransitionTimeline.BreathPeriod, 1.8),
				$"{direction}: waiting past the sequence, the core breathes 0.82 to 1.0 every 1.8 s");
			Check(Near(ModeTransitionTimeline.Breath(ModeTransitionTimeline.BreathPeriod / 2), ModeTransitionTimeline.BreathLow)
				&& Near(ModeTransitionTimeline.Breath(ModeTransitionTimeline.BreathPeriod), 1, 1e-9), "one breath: down and back in 1.8 s");
			Check(waiting.FrameAt(done - 0.01).Glow == ModeTransitionTimeline.Sequence(direction, length).Glow || direction == Desktop,
				$"{direction}: no breathing during the sequence");
			Check(ModeTransitionTimeline.PhaseAt(direction, Full, At(0), quick) == TransitionPhase.Intro
				&& ModeTransitionTimeline.PhaseAt(direction, Full, At(30), quick) == TransitionPhase.Hold, $"{direction}: the sequence, then the hold");
		}
		Check(ModeTransitionTimeline.HandoffFade == TimeSpan.FromMilliseconds(300), "hand-off fade matches the callers' 300 ms hide");
		Check(ModeTransitionTimeline.GamingFloor == TimeSpan.FromMilliseconds(1200) && ModeTransitionTimeline.DesktopFloor == TimeSpan.FromMilliseconds(700),
			"the floors stay 1.2 s and 0.7 s");
		ModeTransitionPace.Remember(Gaming, 4.2);
		ModeTransitionPace.Remember(Desktop, double.NaN);
		Check(ModeTransitionPace.Last(Gaming) == 4.2 && ModeTransitionPace.Last(Desktop) is null, "the last switch's length is remembered per direction");

		// reduced motion
		Check(ModeTransitionTimeline.MotionFor(true, true) == Full, "transition animates when both Core and Windows allow it");
		Check(ModeTransitionTimeline.MotionFor(true, false) == Static, "Windows animation effects off: reduced motion");
		Check(ModeTransitionTimeline.MotionFor(false, true) == Static, "Core's Gaming Mode animation toggle off: reduced motion");
		foreach (var direction in directions)
		{
			var still = new TransitionClock(direction, Static, 1);
			var settled = ModeTransitionTimeline.Settled(direction);
			var half = still.FrameAt(0.125);
			var after = still.FrameAt(5);
			Check(ModeTransitionTimeline.StaticFade == TimeSpan.FromMilliseconds(250) && Near(half.EmblemAlpha, 0.5) && Near(half.LabelAlpha, 0.5)
				&& after.EmblemAlpha == 1 && after.LabelAlpha == 1, $"{direction}: reduced motion is a 250 ms crossfade to the emblem and label");
			Check(half.Fill == settled.Fill && half.Core == settled.Core && half.Turn == settled.Turn && half.ShockAlpha == 0 && half.StarSpeed == 0
				&& after.Glow == settled.Glow, $"{direction}: reduced motion: steady, no sweep, shockwave, star motion or breathing");
			Check(ModeTransitionTimeline.PhaseAt(direction, Static, At(60)) == TransitionPhase.Still, $"{direction}: reduced motion holds still");
		}

		// the art: Core's keyhole family mark (Mark V, the locked core-reference trace)
		var (outer, inner) = ModeTransitionTimeline.BladeOrder(ModeTransitionArt.Blades, ModeTransitionArt.ChamberX, ModeTransitionArt.ChamberY);
		Check(outer.Length == 3 && inner.Length == 3 && outer.Concat(inner).OrderBy(i => i).SequenceEqual(Enumerable.Range(0, 6)),
			"three outer blades and the inner ring, from Core's reactor");
		Check(outer.SequenceEqual(new[] { 0, 1, 2 }), "the outer blades light clockwise from twelve o'clock");
		double dx = ModeTransitionArt.WorldX - ModeTransitionArt.OrbitX, dy = ModeTransitionArt.WorldY - ModeTransitionArt.OrbitY, rot = ModeTransitionArt.OrbitRotation * Math.PI / 180;
		double qx = dx * Math.Cos(-rot) - dy * Math.Sin(-rot), qy = dx * Math.Sin(-rot) + dy * Math.Cos(-rot);
		double rx = ModeTransitionArt.OrbitRx, ry = ModeTransitionArt.OrbitRy;
		Check(Math.Abs(Math.Sqrt(qx * qx / (rx * rx) + qy * qy / (ry * ry)) - 1) < 0.03 && Near(Math.Atan2(qy / ry, qx / rx), ModeTransitionArt.WorldT, 1e-5)
			&& Near(ModeTransitionArt.OrbitRotation, -26.76, 1e-9),
			"the world rides the orbit's chrome tube, the orbit at -26.76 degrees");

		// the stars: Core's starfield, as the boot draws it
		bool sameSky = true;
		foreach (double seconds in new[] { 0.0, 1.3, 7.75 })
		{
			var boot = BootPreludeTimeline.Stars(seconds).ToArray();
			var ours = ModeTransitionTimeline.Stars(seconds * BootPreludeArt.StarSpeed, seconds).ToArray();
			if (boot.Length != ours.Length || boot.Length < 100) sameSky = false;
			else for (int i = 0; i < boot.Length; i++)
				if (!Near(boot[i].X, ours[i].X, 1e-9) || !Near(boot[i].Y, ours[i].Y, 1e-9) || !Near(boot[i].Radius, ours[i].Radius, 1e-9) || !Near(boot[i].Alpha, ours[i].Alpha, 1e-9) || boot[i].Kind != ours[i].Kind) sameSky = false;
		}
		Check(sameSky, "the stars are Core's starfield (the boot's seeded stars, show profile), not a new set");
		Check(BootPreludeArt.Stars.Length == 420 && ModeTransitionTimeline.StageWidth == BootPreludeTimeline.StageWidth,
			"all 420 stars on the boot's stage");

		// text
		Check(CoreText.Get("en", "transition.gaming") == "Gaming Mode" && CoreText.Get("en", "transition.desktop") == "Desktop",
			"the labels read Gaming Mode and Desktop (shown in capitals)");
		Check(CoreText.Get("it", "transition.desktop") == "Desktop" && CoreText.Get("fr", "transition.desktop") == "Bureau"
			&& CoreText.Get("ja", "transition.gaming") == "ゲーミングモード" && CoreText.Get("ua", "transition.desktop") == "Робочий стіл",
			"the labels follow Core's language");
		bool noPlayhub = true;
		foreach (string key in new[] { "transition.gaming", "transition.desktop" })
			foreach (string language in CoreText.Languages)
				if (CoreText.Get(language, key).Contains("Playhub", StringComparison.OrdinalIgnoreCase)) noPlayhub = false;
		Check(noPlayhub, "no Playhub on the transitions");

		// the drawing (WPF, built on Windows): Core's look only
		string visual = File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "ModeTransitionVisual.cs.txt"));
		string splash = File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "SplashScreenService.cs.txt"));
		Check(!visual.Contains("D7263D", StringComparison.OrdinalIgnoreCase) && !visual.Contains("0xD7, 0x26", StringComparison.OrdinalIgnoreCase)
			&& !visual.Contains("CoreMarkDrawing") && !visual.Contains("Tick") && !visual.Contains("AnimationColor") && !visual.Contains("\"CORE\""),
			"the mode switch draws no old crimson, no ring-and-ticks dial, no CORE wordmark and no AnimationColor tint");
		Check(visual.Contains("ModeTransitionArt.") && visual.Contains("ModeTransitionTimeline.Stars(") && visual.Contains("BootPreludeArt.StarColours") && visual.Contains("#E0314A"),
			"it draws the boot's 2.5D mark over Core's starfield in Core's crimson");
		Check(System.Text.RegularExpressions.Regex.IsMatch(splash, @"ShowTransition\([^)]*\)\r?\n\t\{\r?\n\t\tShowCore\(surface =>\r?\n\t\t\{\r?\n\t\t\tsurface\.FadeToBlack = true;\r?\n\t\t\tWindow window = CreateSplashWindow\(null, glows: false\);"),
			"a mode switch's window carries no splash glows");
	}
}
