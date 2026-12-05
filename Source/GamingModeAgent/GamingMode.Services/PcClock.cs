using System;
using System.Buffers.Binary;
using System.Globalization;
using System.Linq;
using System.Text.Json;

namespace GamingMode.Services;

// Eternal Core 3.4.10 (docs/eternal/CLOCK.md): the PC clock. Big Picture's clock is Steam's, drawn from Windows' clock, so
// a Windows clock that drifted (after sleep, or with the Windows Time service not running) shows the wrong time on the
// TV. Everything here is pure (Source/ControllerWake.Tests runs it on Linux): the SNTP request and reply, the HTTP Date
// fallback, the threshold, when to measure and when to ask the SYSTEM helper to resync. The network reads are
// PcClock.Windows.cs; the schedule, endpoint and Health row MarkIIIHost.PcClock.cs; the privileged half is the helper's
// "clock-sync" job (Shared/WindowsUpdateHelper.cs).
//
// Measurement: SNTP (RFC 4330) to time.windows.com, Windows Time's own default server, so Core compares the clock with the
// source the fix syncs it to, to a few milliseconds, with no new dependency (one UDP packet). When UDP 123 is blocked, the
// Date header of an HTTPS request to api.github.com (which Core already talks to for updates) is good to about a second,
// plenty for a 30-second threshold. Neither answering: unknown (offline), never a problem.

internal sealed record ClockReading(DateTimeOffset At, TimeSpan? Offset, string Source, string? Error)
{
	// Positive: the PC is behind (true time is later than the PC's).
	public bool Known => Offset is not null;
}

internal static class Sntp
{
	internal const string Server = "time.windows.com";
	internal const int Port = 123;
	private static readonly DateTime Era = new(1900, 1, 1, 0, 0, 0, DateTimeKind.Utc);

	// A client request (LI 0, version 4, mode 3) carrying our send time as its transmit timestamp, which a real reply
	// echoes as its originate timestamp (a stray or spoofed packet does not).
	internal static byte[] Request(DateTimeOffset sent)
	{
		var packet = new byte[48];
		packet[0] = 0x23;
		Write(packet, 40, sent);
		return packet;
	}

	internal static void Write(byte[] packet, int at, DateTimeOffset time)
	{
		double seconds = (time.UtcDateTime - Era).TotalSeconds;
		ulong whole = (ulong)Math.Floor(seconds);
		ulong fraction = (ulong)((seconds - Math.Floor(seconds)) * 4294967296.0);
		BinaryPrimitives.WriteUInt32BigEndian(packet.AsSpan(at), (uint)whole);
		BinaryPrimitives.WriteUInt32BigEndian(packet.AsSpan(at + 4), (uint)Math.Min(fraction, uint.MaxValue));
	}

	internal static DateTimeOffset Read(byte[] packet, int at)
	{
		uint whole = BinaryPrimitives.ReadUInt32BigEndian(packet.AsSpan(at));
		uint fraction = BinaryPrimitives.ReadUInt32BigEndian(packet.AsSpan(at + 4));
		// NTP era 0 ends in 2036; times before 1968 (top bit clear) belong to era 1.
		DateTime era = (whole & 0x80000000) == 0 ? Era.AddSeconds(4294967296.0) : Era;
		return new DateTimeOffset(era.AddSeconds(whole).AddTicks((long)(fraction / 4294967296.0 * TimeSpan.TicksPerSecond)), TimeSpan.Zero);
	}

	// The clock offset from one exchange: ((T2 - T1) + (T3 - T4)) / 2, with T1 our send time, T2 the server's receive
	// time, T3 its transmit time and T4 our receive time. Null for anything that is not a sane reply to this request.
	internal static TimeSpan? Offset(byte[]? reply, byte[] request, DateTimeOffset received)
	{
		if (reply is not { Length: >= 48 } || request.Length < 48) return null;
		int leap = reply[0] >> 6, version = (reply[0] >> 3) & 7, mode = reply[0] & 7, stratum = reply[1];
		if (leap == 3 || version is < 3 or > 4 || mode != 4 || stratum is < 1 or > 15) return null;
		if (!reply.AsSpan(24, 8).SequenceEqual(request.AsSpan(40, 8))) return null;
		DateTimeOffset t1 = Read(request, 40), t2 = Read(reply, 32), t3 = Read(reply, 40);
		if (t3 < t2 || received < t1 || received - t1 > TimeSpan.FromSeconds(10)) return null;
		return TimeSpan.FromTicks(((t2 - t1) + (t3 - received)).Ticks / 2);
	}
}

internal static class HttpDateClock
{
	// The Date header (RFC 9110: IMF-fixdate, whole seconds, truncated) against the middle of the request. Half a second
	// is added for the truncation. Null when absent, unreadable or the request took longer than 10 seconds.
	internal static TimeSpan? Offset(string? date, DateTimeOffset sent, DateTimeOffset received)
	{
		if (string.IsNullOrWhiteSpace(date) || received < sent || received - sent > TimeSpan.FromSeconds(10)) return null;
		if (!DateTimeOffset.TryParseExact(date.Trim(), "r", CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal | DateTimeStyles.AdjustToUniversal, out DateTimeOffset server)) return null;
		DateTimeOffset middle = sent + TimeSpan.FromTicks((received - sent).Ticks / 2);
		return server.AddMilliseconds(500) - middle;
	}
}

// The helper's record (%ProgramData%\Core\WindowsUpdates\clock-sync.json, readable by users): what it found and changed.
internal sealed record ClockSyncRecord(int Helper, DateTimeOffset? At, string? StartBefore, string? Server, string? Type, string[] Changed, int? Resync)
{
	internal static ClockSyncRecord? Parse(string? json)
	{
		try
		{
			using JsonDocument document = JsonDocument.Parse(json ?? "");
			JsonElement root = document.RootElement;
			if (root.ValueKind != JsonValueKind.Object) return null;
			string? text(string name) => root.TryGetProperty(name, out JsonElement value) && value.ValueKind == JsonValueKind.String && value.GetString() is { Length: > 0 } got ? ControllerWakeCatalog.Clean(got, 120) : null;
			int? number(string name) => root.TryGetProperty(name, out JsonElement value) && value.ValueKind == JsonValueKind.Number && value.TryGetInt32(out int got) ? got : null;
			string[] changed = root.TryGetProperty("changed", out JsonElement list)
				? (list.ValueKind == JsonValueKind.Array ? list.EnumerateArray() : list.ValueKind == JsonValueKind.String ? new[] { list }.AsEnumerable() : Array.Empty<JsonElement>())
					.Where(item => item.ValueKind == JsonValueKind.String).Select(item => item.GetString()!).Where(item => item is "start" or "server" or "type" or "running").Distinct().ToArray()
				: Array.Empty<string>();
			DateTimeOffset? at = DateTimeOffset.TryParse(text("at"), CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal, out DateTimeOffset when) ? when : null;
			return new ClockSyncRecord(number("helper") ?? 0, at, text("startBefore"), text("server"), text("type"), changed, number("resync"));
		}
		catch (JsonException) { return null; }
	}
}

internal sealed record ClockView(string State, string Level, long? OffsetSeconds, string? Source, DateTimeOffset? MeasuredAt)
{
	public string? Fix { get; init; }
}

internal static class PcClockPolicy
{
	internal const string SyncAction = "clock-sync-now";
	internal static readonly TimeSpan Threshold = TimeSpan.FromSeconds(30);
	internal static readonly TimeSpan MeasureEvery = TimeSpan.FromMinutes(30);
	internal static readonly TimeSpan OfflineRetry = TimeSpan.FromMinutes(5);
	internal static readonly TimeSpan AfterStart = TimeSpan.FromMinutes(2);
	internal static readonly TimeSpan AfterResume = TimeSpan.FromSeconds(60);
	internal static readonly TimeSpan AfterSync = TimeSpan.FromSeconds(20);
	// A resync the offset asked for is not repeated within this time (a clock Windows can't set stays on Health instead).
	internal static readonly TimeSpan SyncAtMostEvery = TimeSpan.FromMinutes(30);

	internal static bool Off(TimeSpan? offset) => offset is { } value && value.Duration() > Threshold;

	internal static bool MeasureDue(ClockReading? last, DateTimeOffset? dueAt, DateTimeOffset now) =>
		dueAt is { } at ? now >= at : last is null || now - last.At >= (last.Known ? MeasureEvery : OfflineRetry);

	// After a measurement: resync when the clock is off (at most every 30 minutes), or when a resume or the agent's start
	// asked for one (Windows' own sync may lag after a long sleep).
	internal static bool SyncWanted(ClockReading reading, bool asked, DateTimeOffset? lastSync, DateTimeOffset now) =>
		asked || Off(reading.Offset) && (lastSync is not { } at || now - at >= SyncAtMostEvery);

	internal static ClockView Evaluate(ClockReading? reading, bool helper, string? syncError)
	{
		if (reading is null) return new ClockView("checking", "info", null, null, null);
		long? seconds = reading.Offset is { } offset ? (long)Math.Round(offset.TotalSeconds) : null;
		if (!reading.Known) return new ClockView("unknown", "info", null, null, reading.At);
		if (!Off(reading.Offset)) return new ClockView("ok", "ok", seconds, reading.Source, reading.At);
		// Off: Core resyncs it (with its helper), or, without the helper, says so.
		return new ClockView(helper ? (syncError is null ? "off" : "sync-failed") : "off-permission", "attention", seconds, reading.Source, reading.At) { Fix = helper ? SyncAction : null };
	}

	// "2 minutes behind", "45 seconds ahead" (English, for agent.log and Health's fix text; the TV's words are the plugin's).
	internal static string Describe(TimeSpan offset)
	{
		double seconds = Math.Abs(offset.TotalSeconds);
		string direction = offset > TimeSpan.Zero ? "behind" : "ahead";
		string amount = seconds < 90 ? Plural((long)Math.Round(seconds), "second")
			: seconds < 5400 ? Plural((long)Math.Round(seconds / 60), "minute")
			: seconds < 129600 ? Plural((long)Math.Round(seconds / 3600), "hour")
			: Plural((long)Math.Round(seconds / 86400), "day");
		return amount + " " + direction;
	}

	private static string Plural(long n, string unit) => n + " " + unit + (n == 1 ? "" : "s");
}
