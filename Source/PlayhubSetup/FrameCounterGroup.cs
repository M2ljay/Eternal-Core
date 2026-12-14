// SPDX-License-Identifier: MIT
// Eternal Core 3.5.4 (item 3): Core's performance overlay reads frame timing through PresentMon, whose ETW session needs
// administrator rights or the local "Performance Log Users" group; Gaming Mode's agent runs as the user. Core Setup adds
// the installing user to that group once (Playhub.Shared.FrameCounterAccess has the rules and the marker):
// - by the group's well-known SID, S-1-5-32-559, so the group's name in this Windows language is looked up, never typed;
// - Core Setup runs as the user (asInvoker), so it starts a copy of itself elevated with --grant-frame-counter <the
//   user's SID> (the user's, captured before elevation: an administrator who answers the prompt is someone else), only
//   in an attended install; the copy adds that SID with NetLocalGroupAddMembers and exits with Windows' answer;
// - the copy that ran as the user writes the marker in the user's HKCU; the agent reads it and tells the user once that a
//   sign-out is needed (Windows applies a new group at the next sign-in).
using System;
using System.ComponentModel;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Security.Principal;
using Microsoft.Win32;
using Playhub.Shared;

namespace PlayhubSetup;

internal static class FrameCounterGroup
{
    // Called by InstallAsync after Gaming Mode is in place. Never throws; answers the marker's state ("" when nothing ran).
    internal static string Ensure(bool attended)
    {
        try {
            string? sid = WindowsIdentity.GetCurrent().User?.Value;
            if (!FrameCounterAccess.IsUserSid(sid)) return "";
            bool token = TokenHasGroup();
            bool member = !token && IsMember(sid!);
            var marker = ReadMarker();
            if (member && marker is null) WriteMarker(new("member", DateTimeOffset.Now));
            if (FrameCounterAccess.Decide(token, member, marker, attended) != FrameCounterSetupStep.AskElevation) return marker?.State ?? (token ? "granted" : "");
            int code;
            try {
                using var process = Process.Start(new ProcessStartInfo {
                    FileName = Environment.ProcessPath ?? throw new InvalidOperationException("no setup path"),
                    Arguments = FrameCounterAccess.GrantFlag + " " + sid,
                    UseShellExecute = true, Verb = "runas", WindowStyle = ProcessWindowStyle.Hidden,
                });
                if (process is null) return "";
                if (!process.WaitForExit(60_000)) return "";
                code = process.ExitCode;
            } catch (Win32Exception error) when (error.NativeErrorCode == FrameCounterAccess.Cancelled) { code = FrameCounterAccess.Cancelled; }
            var written = FrameCounterAccess.FromResult(code, DateTimeOffset.Now);
            WriteMarker(written);
            return written.State;
        } catch (Exception error) when (error is InvalidOperationException or Win32Exception or UnauthorizedAccessException or System.Security.SecurityException or System.IO.IOException) {
            Debug.WriteLine("Frame counter group: " + error.Message);
            return "";
        }
    }

    // The elevated copy (App.xaml.cs, --grant-frame-counter <sid>): adds that user to the group. Exit code: 0 added,
    // 1378 already a member, anything else Windows' error.
    internal static int Grant(string userSid)
    {
        if (!FrameCounterAccess.IsUserSid(userSid)) return 87; // ERROR_INVALID_PARAMETER
        try {
            string group = GroupName();
            var sid = new SecurityIdentifier(userSid);
            byte[] bytes = new byte[sid.BinaryLength];
            sid.GetBinaryForm(bytes, 0);
            nint native = Marshal.AllocHGlobal(bytes.Length);
            try {
                Marshal.Copy(bytes, 0, native, bytes.Length);
                var info = new LocalGroupMembersInfo0 { Sid = native };
                return NetLocalGroupAddMembers(null, group, 0, ref info, 1);
            } finally { Marshal.FreeHGlobal(native); }
        } catch (Exception error) when (error is IdentityNotMappedException or SystemException) { return 1332; } // ERROR_NONE_MAPPED
    }

    internal static bool TokenHasGroup()
    {
        try {
            using var identity = WindowsIdentity.GetCurrent();
            var group = new SecurityIdentifier(FrameCounterAccess.GroupSid);
            if (identity.Groups is null) return false;
            foreach (var reference in identity.Groups) if (reference is SecurityIdentifier sid && sid.Equals(group)) return true;
        } catch (Exception error) when (error is System.Security.SecurityException or UnauthorizedAccessException) { }
        return false;
    }

    // Whether the user is already registered in the group (added earlier, not yet signed out and back in).
    internal static bool IsMember(string userSid)
    {
        nint buffer = 0;
        try {
            int status = NetLocalGroupGetMembers(null, GroupName(), 0, out buffer, -1, out int read, out _, 0);
            if (status != 0 || buffer == 0) return false;
            int size = Marshal.SizeOf<LocalGroupMembersInfo0>();
            for (int i = 0; i < read; i++) {
                var entry = Marshal.PtrToStructure<LocalGroupMembersInfo0>(buffer + i * size);
                if (entry.Sid != 0 && new SecurityIdentifier(entry.Sid).Value == userSid) return true;
            }
            return false;
        } catch (Exception error) when (error is IdentityNotMappedException or SystemException) { return false; }
        finally { if (buffer != 0) NetApiBufferFree(buffer); }
    }

    private static string GroupName()
    {
        var account = (NTAccount)new SecurityIdentifier(FrameCounterAccess.GroupSid).Translate(typeof(NTAccount));
        string name = account.Value;
        int slash = name.IndexOf('\\');
        return slash >= 0 ? name[(slash + 1)..] : name;
    }

    private static FrameCounterMarker? ReadMarker()
    {
        try {
            using var key = Registry.CurrentUser.OpenSubKey(FrameCounterAccess.RegistryKey);
            return FrameCounterAccess.Parse(key?.GetValue(FrameCounterAccess.MarkerValue) as string);
        } catch (Exception error) when (error is System.Security.SecurityException or UnauthorizedAccessException or System.IO.IOException) { return null; }
    }
    private static void WriteMarker(FrameCounterMarker marker)
    {
        try {
            using var key = Registry.CurrentUser.CreateSubKey(FrameCounterAccess.RegistryKey);
            key?.SetValue(FrameCounterAccess.MarkerValue, FrameCounterAccess.Format(marker), RegistryValueKind.String);
        } catch (Exception error) when (error is System.Security.SecurityException or UnauthorizedAccessException or System.IO.IOException) { Debug.WriteLine("Frame counter marker: " + error.Message); }
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct LocalGroupMembersInfo0 { public nint Sid; }

    [DllImport("netapi32.dll", CharSet = CharSet.Unicode)]
    private static extern int NetLocalGroupAddMembers(string? server, string group, int level, ref LocalGroupMembersInfo0 buffer, int count);
    [DllImport("netapi32.dll", CharSet = CharSet.Unicode)]
    private static extern int NetLocalGroupGetMembers(string? server, string group, int level, out nint buffer, int preferredMax, out int read, out int total, nint resume);
    [DllImport("netapi32.dll")]
    private static extern int NetApiBufferFree(nint buffer);
}
