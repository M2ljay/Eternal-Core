using Playhub.Shared;

// Eternal Core 3.5.4 (docs/eternal/CORE-UI.md "3.5.4 fixes", item 3): the frame counter's permission (FrameCounterAccess,
// pure): the group's well-known SID, the flag Core Setup's elevated copy takes, the marker, when Core Setup asks, what
// the agent tells the plugin, and which frame statuses still draw Core's overlay (sensors only).
static class Core3504FrameAccessTests
{
	internal static void Run(Action<bool, string> Check)
	{
		Check(FrameCounterAccess.GroupSid == "S-1-5-32-559", "frames: Performance Log Users by its well-known SID (language independent)");
		const string user = "S-1-5-21-1004336348-1177238915-682003330-1001";
		Check(FrameCounterAccess.IsUserSid(user) && FrameCounterAccess.IsUserSid("S-1-12-1-1234-5678-9012-3456")
			&& !FrameCounterAccess.IsUserSid("S-1-5-32-544") && !FrameCounterAccess.IsUserSid("S-1-5-18") && !FrameCounterAccess.IsUserSid("S-1-5-21-1 & calc"), "frames: only a user's SID is accepted");
		Check(FrameCounterAccess.SidFromArgs(new[] { "--grant-frame-counter", user }) == user && FrameCounterAccess.HasFlag(new[] { "--GRANT-FRAME-COUNTER", user })
			&& FrameCounterAccess.SidFromArgs(new[] { "--grant-frame-counter", "S-1-5-32-544" }) is null && FrameCounterAccess.SidFromArgs(new[] { "--grant-frame-counter" }) is null
			&& !FrameCounterAccess.HasFlag(new[] { "--update" }), "frames: the elevated copy's flag and SID");
		var at = new DateTimeOffset(2026, 12, 14, 3, 0, 0, TimeSpan.Zero);
		foreach (var marker in new[] { new FrameCounterMarker("added", at), new FrameCounterMarker("member", at), new FrameCounterMarker("declined", at), new FrameCounterMarker("failed", at, 5) })
		{
			var back = FrameCounterAccess.Parse(FrameCounterAccess.Format(marker));
			Check(back is not null && back.State == marker.State && back.Code == marker.Code && back.At == at, $"frames: marker {marker.State} round trip");
		}
		Check(FrameCounterAccess.Parse("granted|x") is null && FrameCounterAccess.Parse("") is null && FrameCounterAccess.Parse("failed:x|2026") is null, "frames: a strange marker is none");
		Check(FrameCounterAccess.FromResult(0, at).State == "added" && FrameCounterAccess.FromResult(1378, at).State == "member"
			&& FrameCounterAccess.FromResult(1223, at).State == "declined" && FrameCounterAccess.FromResult(5, at) is { State: "failed", Code: 5 }, "frames: Windows' answers become markers");
		// When Core Setup asks for elevation: once, attended only, never when the user already has the group.
		Check(FrameCounterAccess.Decide(false, false, null, attended: true) == FrameCounterSetupStep.AskElevation, "frames: an attended install asks once");
		Check(FrameCounterAccess.Decide(false, false, null, attended: false) == FrameCounterSetupStep.Nothing, "frames: the TV's unattended update never prompts");
		Check(FrameCounterAccess.Decide(true, false, null, true) == FrameCounterSetupStep.Nothing && FrameCounterAccess.Decide(false, true, null, true) == FrameCounterSetupStep.Nothing, "frames: a member is never asked");
		Check(FrameCounterAccess.Decide(false, false, new("declined", at), true) == FrameCounterSetupStep.Nothing
			&& FrameCounterAccess.Decide(false, false, new("added", at), true) == FrameCounterSetupStep.Nothing, "frames: declined or added is never asked again");
		Check(FrameCounterAccess.Decide(false, false, new("failed", at, 5), true) == FrameCounterSetupStep.AskElevation, "frames: a failure is tried on the next attended install");
		// What the agent reports.
		Check(FrameCounterAccess.AccessWord(true, null) == "granted" && FrameCounterAccess.AccessWord(false, new("added", at)) == "signout"
			&& FrameCounterAccess.AccessWord(false, new("member", at)) == "signout" && FrameCounterAccess.AccessWord(false, new("declined", at)) == "declined"
			&& FrameCounterAccess.AccessWord(false, null) == "missing" && FrameCounterAccess.AccessWord(true, new("added", at)) == "granted", "frames: access words");
		Check(FrameCounterAccess.SignOutStamp(false, new("added", at)) == at.ToString("o", System.Globalization.CultureInfo.InvariantCulture)
			&& FrameCounterAccess.SignOutStamp(true, new("added", at)) is null && FrameCounterAccess.SignOutStamp(false, null) is null, "frames: the toast's stamp only while a sign-out is pending");
		// The HUD keeps the panel up with the sensors when frames are refused.
		Check(FrameCounterAccess.Drawable("PermissionDenied") && FrameCounterAccess.Drawable("ProviderUnavailable") && FrameCounterAccess.Drawable("Ready")
			&& FrameCounterAccess.Drawable("NoData") && !FrameCounterAccess.Drawable("TargetUnavailable") && !FrameCounterAccess.Drawable("GameNotForeground")
			&& !FrameCounterAccess.Drawable("Failed"), "frames: refused frames still draw the panel (sensors, FPS —)");
		Check(FrameCounterAccess.SensorsOnly("PermissionDenied") && !FrameCounterAccess.SensorsOnly("Ready"), "frames: sensors only");
	}
}
