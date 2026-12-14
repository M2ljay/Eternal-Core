// SPDX-License-Identifier: MIT
// Eternal Core 3.5.4 (docs/eternal/CORE-UI.md "3.5.4 fixes", item 3): the frame counter's permission.
//
// The 3.5.3 in-game tour: "perfOverlay3503: Core's overlay not up (status PermissionDenied, stage OnRender)". The stage is
// only the HUD's last diagnostics stage; the status is PresentMon's: its ETW session needs administrator rights or the
// local "Performance Log Users" group, and Gaming Mode's agent runs as the user. Core Setup adds the installing user to
// that group once (by its well-known SID, S-1-5-32-559, so it works in every Windows language), asking for elevation
// only in an attended install; Windows applies a new group at the next sign-in, which Core then tells the user once.
//
// Pure (no Windows call): Source/CoreHealth.Tests runs it on Linux. The Windows halves are PlayhubSetup/FrameCounterGroup.cs
// (the group change) and the agent's FrameCounterAccessProbe.cs (the token and the marker).
using System;
using System.Globalization;
using System.Text.RegularExpressions;

namespace Playhub.Shared;

internal enum FrameCounterSetupStep { Nothing, AskElevation }

internal sealed record FrameCounterMarker(string State, DateTimeOffset? At, int Code = 0);

internal static class FrameCounterAccess
{
    // BUILTIN\Performance Log Users.
    internal const string GroupSid = "S-1-5-32-559";
    // Core Setup started elevated with this flag and the user's SID adds that user to the group and exits with the result.
    internal const string GrantFlag = "--grant-frame-counter";
    // HKCU\Software\Eternal\Core, value FrameCounterAccess: "added|<when>", "member|<when>", "declined|<when>",
    // "failed:<code>|<when>". Written by the setup that ran as the user (never by the elevated copy, whose HKCU may be an
    // administrator's).
    internal const string RegistryKey = @"Software\Eternal\Core";
    internal const string MarkerValue = "FrameCounterAccess";

    // Windows' answers from NetLocalGroupAddMembers and from the elevation prompt.
    internal const int Success = 0, AlreadyMember = 1378, Cancelled = 1223;

    // A user's SID as the flag carries it: a local or Microsoft account (S-1-5-21-...) or an Entra account (S-1-12-1-...).
    private static readonly Regex UserSid = new(@"^S-1-(?:5-21|12-1)(?:-\d{1,10}){4,5}$", RegexOptions.CultureInvariant);
    internal static bool IsUserSid(string? value) => value is not null && UserSid.IsMatch(value);

    internal static string? SidFromArgs(string[]? args)
    {
        if (args is null) return null;
        for (int i = 0; i + 1 < args.Length; i++)
            if (string.Equals(args[i], GrantFlag, StringComparison.OrdinalIgnoreCase)) return IsUserSid(args[i + 1]) ? args[i + 1] : null;
        return null;
    }
    internal static bool HasFlag(string[]? args)
    {
        if (args is null) return false;
        foreach (string arg in args) if (string.Equals(arg, GrantFlag, StringComparison.OrdinalIgnoreCase)) return true;
        return false;
    }

    internal static string Format(FrameCounterMarker marker) =>
        (marker.State == "failed" ? "failed:" + marker.Code.ToString(CultureInfo.InvariantCulture) : marker.State)
        + "|" + (marker.At ?? DateTimeOffset.UnixEpoch).ToString("o", CultureInfo.InvariantCulture);

    internal static FrameCounterMarker? Parse(string? text)
    {
        if (string.IsNullOrWhiteSpace(text) || text.Length > 80) return null;
        string[] parts = text.Split('|');
        if (parts.Length != 2) return null;
        DateTimeOffset? at = DateTimeOffset.TryParse(parts[1], CultureInfo.InvariantCulture, DateTimeStyles.RoundtripKind, out var when) ? when : null;
        string state = parts[0];
        if (state.StartsWith("failed:", StringComparison.Ordinal))
            return int.TryParse(state.AsSpan(7), NumberStyles.Integer, CultureInfo.InvariantCulture, out int code) ? new("failed", at, code) : null;
        return state is "added" or "member" or "declined" ? new(state, at) : null;
    }

    // The marker for the elevated copy's exit code (or the prompt's refusal).
    internal static FrameCounterMarker FromResult(int code, DateTimeOffset now) => code switch {
        Success => new("added", now),
        AlreadyMember => new("member", now),
        Cancelled => new("declined", now),
        _ => new("failed", now, code),
    };

    // Whether Core Setup asks for elevation now: never when the user already has the group (in the token or registered),
    // never in an unattended update (no one to answer the prompt; the next attended install asks), and once only: after
    // "added", "member" or "declined" it never asks again. A failure is tried again on the next attended install.
    internal static FrameCounterSetupStep Decide(bool tokenHasGroup, bool registeredMember, FrameCounterMarker? marker, bool attended)
    {
        if (tokenHasGroup || registeredMember) return FrameCounterSetupStep.Nothing;
        if (!attended) return FrameCounterSetupStep.Nothing;
        if (marker is { State: "added" or "member" or "declined" }) return FrameCounterSetupStep.Nothing;
        return FrameCounterSetupStep.AskElevation;
    }

    // What the agent reports to Core (the plugin's words): "granted" (this sign-in's token has the group), "signout" (the
    // user was added; Windows applies it at the next sign-in), "declined" (refused in Core Setup), "missing".
    internal static string AccessWord(bool tokenHasGroup, FrameCounterMarker? marker)
    {
        if (tokenHasGroup) return "granted";
        return marker?.State switch {
            "added" or "member" => "signout",
            "declined" => "declined",
            _ => "missing",
        };
    }

    // The stamp the plugin keys its one-time toast on: the marker's time, only while a sign-out is pending.
    internal static string? SignOutStamp(bool tokenHasGroup, FrameCounterMarker? marker) =>
        AccessWord(tokenHasGroup, marker) == "signout" ? (marker!.At ?? DateTimeOffset.UnixEpoch).ToString("o", CultureInfo.InvariantCulture) : null;

    // Frame data the overlay can live without: the panel stays up with the sensors and FPS "—" (status names from the
    // agent's FrameMeasurementStatus).
    internal static bool SensorsOnly(string status) => status is "PermissionDenied" or "ProviderUnavailable";
    // A sample's status the HUD draws: frames measured or waiting, or frames refused (sensors only).
    internal static bool Drawable(string status) => status is "Ready" or "Busy" or "NoData" || SensorsOnly(status);
}
