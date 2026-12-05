# Queued for Core 3.4.7

Source: Gemini's code audit (Dec 5), kept verbatim in `docs/eternal/audit-gemini-2026-12-05.txt`. Checked against
3.4.6: items 2-7 hold; item 1 is already handled differently in 3.4.6.

1. Boot PowerShell flash: 3.4.6 launches Decky's sign-in script through `conhost.exe --headless`. If the TV still shows
   a flash, switch to a GUI-subsystem launcher (agent subcommand with CreateNoWindow, or a wscript shim) and migrate
   existing Run entries.
2. Windows updates runner: `lastChange` resets on every poll while a status file exists, so a hung helper keeps the UI
   waiting up to 4.5 h; advance it only when the status file's write time or timestamp moves. In the helper script,
   `Fail` must never be blocked by `RestoreDrivers` (try/catch around it).
3. AMD Adrenalin release lookup caches a failed lookup for 24 h (e.g. at a cold boot before the network): cache a miss
   for 15-30 min only, and invalidate on Check again.
4. JarvisClient.HaSpeakAsync: send the Bearer token on the second GET too, and return fail-soft codes for
   OperationCanceledException ("cancelled") and IOException ("unreachable"), as SendTextAsync does.
5. CoreRepairWindow: guard FindIndex returning -1 before setting `_selected`.
6. WindowsUpdateHelperWindows.Execute: observe the stdout/stderr ReadToEndAsync tasks so disposing the process leaves
   no unobserved exceptions.
7. Cleanups: release the intermediate COM objects in ConsoleGuards' BitLockerProtection; pause CoreStars' animation
   loop while the document is hidden; a shared AtomicFile.WriteAllText (unique temp name, short retry on Windows file
   locks) used by CoreSecretStore, JarvisSecretStore, StreamSettings, WindowsUpdates and CoreUpdateFlow; the AMD
   download through HttpClient with a timeout instead of Invoke-WebRequest; pin pnpm in the release workflow.
