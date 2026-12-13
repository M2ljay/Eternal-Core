# Moving the Eternal repositories to M2Eternity

Plan and checklist for transferring every Eternal repository from the personal account **M2ljay** to the organization
**M2Eternity** (display name "Eternal"), keeping every repository's name. Written 13 Dec 2026 from a sweep of the
five repositories cloned here (Eternal-Core, Eternal-Collector, Eternal-Mix, Eternal-Forge, Eternal-Assemble).
Eternal-Gauntlet, Eternal-Armory and Eternal-Latveria were swept the same day.

**Status (13 Dec 2026):** the three remaining repositories are swept (below), and the bridge half of the Core list is
done on `m5/logos`, so it ships with the Mark V repo-move release. Nothing has moved yet.

Standing rule: **never create a repository with a moved repository's name under M2ljay.** GitHub deletes a transfer's
redirects permanently when the old owner/name is taken again ([GitHub Docs, Transferring a repository][transfer]).

## What GitHub redirects, and what we have not proven

- Documented: web links and Git (`clone`, `fetch`, `push`) redirect to the new owner; issues, pull requests, stars,
  releases, webhooks, secrets and deploy keys move with the repository. GitHub Pages do not redirect.
- API: `api.github.com/repos/M2ljay/<name>/...` answers 301 for a renamed or moved repository ([GitHub, repository redirects in
  API v3][api]); confirm it for a transfer in step 3. .NET's `HttpClient` and Python's `urllib` follow it.
- `raw.githubusercontent.com`: not documented for transfers. The Collector's own channel showed raw kept serving the old
  name after the Eternal-Romm rename (`py_modules/domain/plugin_release.py`, `LEGACY_RELEASE_REPO`), so it very
  likely holds, but **test it on one repository before relying on it** (step 3 below).
- Actions: not documented. Run one workflow on the moved repository before the first real release from it.

## The trap: installed Core refuses installers from another owner

Redirects keep the **requests** working, but every installed copy also checks **where the download lives**, and those
checks name the owner literally:

| Where | What it checks | After the transfer, on 3.4.28 |
| --- | --- | --- |
| `Shared/CoreUpdateFlow.cs` `CanInstall` (agent) | the installer URL starts with `/M2ljay/Eternal-Core/releases/download/` | The API answers with `/M2Eternity/...` URLs: **"no-installer", Core cannot update** |
| `Playhub/Services/PlayhubUpdateService.cs` `FindPublishedInstallerAsync` (app) | links on the release page start with `/<repository>/releases/download/<tag>/` | Same: **no installer found** |
| `Shared/PluginForkUpdates.cs` `IsReleaseDownload` | the plugin ZIP is under the fork's repository or an alias in `ProtectedPluginForks.json` | 3.4.28's JSON lists only M2ljay names: **companion plugin updates stop** |
| `Playhub/Services/PlayhubUpdatePolicy.cs` `ResolveConfigured` | keeps any persisted repository that is not upstream's | 3.4.x persisted `M2ljay/Eternal-Core` (`MigratePersisted`): the app keeps asking M2ljay even after `UpdateRepository` changes |

So the order matters: **a bridge release that accepts both owners must be published from M2ljay and installed before
any repository moves.** Moving first strands the installed copy on 3.4.28 with no way to update itself (only a manual
`Core-Setup.exe` would recover it).

## Order of work

1. ~~Sweep the three unswept repositories~~ (done 13 Dec; their sites are listed below).
2. **Bridge release** (from M2ljay, the Mark V repo-move release): every check above accepts M2ljay and M2Eternity;
   every request still goes to M2ljay (it works before the move and redirects after it). Build, publish, install, UI
   Tour on the TV, and confirm Core shows "up to date" and a companion plugin update check succeeds.
3. **Prove the redirects on one repository.** Transfer a low-risk one first (Eternal-Assemble): check its release
   download, `raw.githubusercontent.com/M2ljay/Eternal-Assemble/...`, the API's `releases/latest`, and one Actions run.
4. **Transfer the rest** (Settings > Danger Zone > Transfer, to M2Eternity, same names): Eternal-Core, Eternal-Gauntlet,
   Eternal-Collector, Eternal-Forge, Eternal-Mix, Eternal-Armory, Eternal-Latveria. Then on every clone:
   `git remote set-url origin https://github.com/M2Eternity/<name>`.
5. **Switch release** (from M2Eternity): requests go to M2Eternity directly; M2ljay stays accepted for one more release.
   Publish, install, TV check.
6. **Cleanup release**, one release later: drop the M2ljay aliases (the bridge has run on the one install by then), as
   the upstream mapping was dropped after Mark IV's first release.

## Eternal-Core: code that names M2ljay

Bridge release (step 2) unless noted.

- [x] `Shared/EternalRelease.cs`: `UpdateRepository` stays `M2ljay/Eternal-Core` in the bridge;
      `UpdateRepositories` (both owners), `IsOwnRepository` and `ReleaseOwners` let the checks below accept both. Switch release: becomes
      `M2Eternity/Eternal-Core`, M2ljay moves to the legacy list.
- [x] `Shared/CoreUpdateFlow.cs` `CanInstall`: accept the installer under either owner. `SafetyNet.Tests` (lines
      312-326) pins today's rule: add both-owner cases and keep the "someone else" refusal.
- [x] `Playhub/Services/PlayhubUpdateService.cs`: the release-page, latest-redirect and feed fallbacks accept either
      owner (`OwnerPrefix`). The API path takes the asset URL GitHub gives and needed no change.
- [x] `Playhub/Services/PlayhubUpdatePolicy.cs`: treat a persisted `M2ljay/Eternal-Core` as ours (map it to
      `UpdateRepository`, and rewrite it once, like `MigratePersisted` did for upstream). Change the agent's
      `PlayhubUpdateNotice.cs` / `MarkIIIHost.CoreUpdate.cs` with it (CLAUDE.md: two update checkers, change both):
      the agent uses `EternalRelease.UpdateRepository` directly and `CanInstall`, so it needed nothing more.
- [x] `Shared/ProtectedPluginForks.json` (app embedded + Decky plugin): add `M2Eternity/<name>` to every fork's
      `repositoryAliases` in the bridge; switch release swaps primary and alias. Tests: `ForkProtectionTests.cs`,
      `PluginForkUpdates.Tests`, `Playhub.BundledPlugin.Tests`.
- [x] `GamingModeDeckyPlugin/src/corePluginLogos.ts`: add the `m2eternity/<name>` keys (tiles are keyed by repository).
      Test: `coreUiPhase2.test.mjs` 304-305.
- [x] (bridge half) `Shared/GauntletPackage.cs` (refuses a package whose repository is not `M2ljay/Eternal-Gauntlet`),
      `Playhub/Assets/DeckyRuntime/gauntlet.json`, `PlayhubSetup/build-update-preview.ps1` (lines 249, 267): accept
      both in the bridge; the pin file moves to M2Eternity in the switch release. Tests: `MarkIII.Tests/GauntletLineTests.cs`,
      `CoreHealth.Tests/GauntletHealthTests.cs`.
- [ ] `Shared/CoreContentSources.json` and both `quick_settings/content_sources.json` copies (byte-identical): the
      catalog and "On this day" fork repository. Switch release (raw redirects cover the bridge). Tests:
      `ContentSourceTests.cs`, `coreContentSources.test.mjs`, `test_history_remote.py`.
- [ ] `GamingModeDeckyPlugin/src/historyImages.ts` (2,554 sha256-bound raw URLs at a pinned commit) and
      `catalog/plugins.json` / `catalog/on-this-day.json` cover URLs: leave them until step 3 proves raw redirects;
      then regenerate on the next content republish, not in a release.
- [ ] `.github/workflows/eternal-release.yml`: the tag check and any owner-specific paths; the release commands become
      `gh workflow run eternal-release.yml -R M2Eternity/Eternal-Core ...`.
- [ ] Comments only (no behaviour): `GauntletLine.cs`, `ArmoryCleanup.cs`, `PerfectArtworkState.cs`, the workflow's
      Gauntlet note. Switch release.
- [ ] Tests that name the fork: `EternalRelease.Tests/Program.cs` (`Fork`), the files above.
- [ ] Docs: `README.md`, `ARCHITECTURE-NOTES.md`, `PLUGIN-UPDATES.md`, `UPDATES.md`, `CORE-HEALTH.md`, `HANDOFF.md`,
      `GAUNTLET.md`, `REBRAND.md`, `CORE-UI.md`, and CLAUDE.md's update-repository trap. Switch release.

Unchanged on purpose: upstream discovery and update checks that point at LoZazaMastro (CLAUDE.md), and
`UpstreamUpdateRepository`.

## The companion plugins

Under Core each plugin's self-update is off (Core is the updater), so Core's `ProtectedPluginForks.json` is what
matters to the TV. Their own channels matter only for an install without Core. For each: bridge-style first (accept
both), then switch.

- [ ] **Eternal-Collector**: `py_modules/domain/plugin_release.py` (`RELEASE_REPO`, `ACCEPTED_ARTIFACT_URLS`: add the
      M2Eternity URLs beside the two M2ljay ones), `py_modules/adapters/eternal_core.py` (docstring),
      `package.json`, `plugin.json`, `README.md`, `docs/architecture/plugin-self-update.md`,
      `docs/user-guide/windows.md`, `tests/domain/test_plugin_release.py`. Its docs rule: docs in the same PR.
- [ ] **Eternal-Mix**: `mix_update.py` (`RELEASE_REPO`, `RELEASE_BASE_URL`, `verify_installer_layout` sources),
      `mix_identity.py` (`REPOSITORY_URL`, shown in settings), `package.json`, `plugin.json`, `README.md`, `CLAUDE.md`,
      `tests/test_mix_update.py`.
- [ ] **Eternal-Forge**: `main.py` (`FORK_REPO`, `FORK_RAW`), `src/pluginUpdate.ts`, `tools/make_release.sh`,
      `package.json`, `plugin.json`, `README.md`, `tests/pluginUpdate.test.mjs`, `tests/test_mod_tools.py`.
      Its RedRanger14 (upstream) URLs stay.
- [ ] **Eternal-Assemble**: `defaults/updater.py`, `package.json`, `plugin.json`, `docs/WINDOWS.md`, `README.md`,
      `NOTICE.md`.
- [ ] **Eternal-Gauntlet**: only its build commands name M2ljay (`.github/workflows/eternal-build-windows.yml`
      comment, `ETERNAL.md`). Its builds write their own repository into the package manifest, which Core now accepts
      under either owner.
- [ ] **Eternal-Armory**: `.playhub-release.json` (`repository`), `package.json`, `README.md`, `NOTICE.md`,
      `tests/test_eternal_identity.py`. Its author line "M2ljay (Eternal)" is a credit: change it only if you want.
- [ ] **Eternal-Latveria**: docs only (`docs/server.md` clone command still says `M2ljay/Aincrad`; `docs/decisions.md`
      is history and stays).

## After the move

- [ ] GitHub labels `core-foundation` / `core-companion` survive the transfer; check them, and set the organization's
      profile, avatar (the Eternal mark) and member permissions.
- [ ] Re-attach the moved repositories wherever sessions or connectors name M2ljay (the Project's synced sources).
- [ ] Confirm nothing was ever created under an old M2ljay name.

[transfer]: https://docs.github.com/en/repositories/creating-and-managing-repositories/transferring-a-repository
[api]: https://developer.github.com/changes/2015-07-21-automatic-redirects-for-renamed-repositories
