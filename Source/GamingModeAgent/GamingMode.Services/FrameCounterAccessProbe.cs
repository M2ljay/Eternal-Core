// SPDX-License-Identifier: MIT
// Eternal Core 3.5.4 (item 3): where the frame counter's permission stands for the signed-in user, for Core's overlay
// status and its one-time "sign out and back in" toast (Playhub.Shared.FrameCounterAccess). Reads the token's groups (does
// this sign-in carry BUILTIN\Performance Log Users, S-1-5-32-559?) and the marker Core Setup wrote in HKCU. The token does
// not change during a sign-in, so it is read once; the marker at most every 30 s.
using System;
using System.Security.Principal;
using Microsoft.Win32;
using Playhub.Shared;

namespace GamingMode.Services;

internal sealed class FrameCounterAccessProbe
{
    private readonly object _gate = new();
    private bool? _token;
    private long _readAt = long.MinValue;
    private (string Access, string? Stamp) _last = ("unknown", null);

    internal (string Access, string? Stamp) Read()
    {
        lock (_gate) {
            long now = Environment.TickCount64;
            if (_readAt != long.MinValue && now - _readAt < 30_000) return _last;
            _readAt = now;
            _token ??= TokenHasGroup();
            FrameCounterMarker? marker = null;
            try {
                using var key = Registry.CurrentUser.OpenSubKey(FrameCounterAccess.RegistryKey);
                marker = FrameCounterAccess.Parse(key?.GetValue(FrameCounterAccess.MarkerValue) as string);
            } catch (Exception error) when (error is System.Security.SecurityException or UnauthorizedAccessException or System.IO.IOException) { marker = null; }
            _last = _token is null ? ("unknown", null)
                : (FrameCounterAccess.AccessWord(_token.Value, marker), FrameCounterAccess.SignOutStamp(_token.Value, marker));
            return _last;
        }
    }

    internal static bool? TokenHasGroup()
    {
        try {
            using var identity = WindowsIdentity.GetCurrent();
            var group = new SecurityIdentifier(FrameCounterAccess.GroupSid);
            if (identity.Groups is null) return null;
            foreach (var reference in identity.Groups) if (reference is SecurityIdentifier sid && sid.Equals(group)) return true;
            return false;
        } catch (Exception error) when (error is System.Security.SecurityException or UnauthorizedAccessException or PlatformNotSupportedException) { return null; }
    }
}
