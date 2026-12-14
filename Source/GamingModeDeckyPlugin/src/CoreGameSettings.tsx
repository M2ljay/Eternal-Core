import { DFL, SP_REACT as React } from "./decky";
import { call as backendCall } from "./controlBackend";
import { KitHint, KitPage, KitRow, KitSection, KitToggle } from "./eternalKit";
import { CoreThisGame } from "./CoreThisGame";
import {
  amdLabel, amdNext, amdValue, amdVisible, gsCopy, gsGroups, lsLabel, lsNext, lsValue, optiLabel, optiNext, optiResult, optiStatus, optiValue,
  parseAmd, parseLs, parseOpti, OPTI_OPTION_IDS, type AmdRow, type AmdState, type LsRow, type LsState, type OptiOptionId, type OptiState,
} from "./core3504GameSettings";

// Eternal Core 3.5.4, Core game settings (docs/eternal/GAME-SETTINGS.md): one pane for the running game (Quick Access > Core's
// game pane) or the selected game (its page, Game Info), in four groups drawn with Eternal's kit (Option B rows on the
// starfield, crimson, the #4B545D focus plate, never Steam's blue):
//   Display & HDR   the Living room rows (CoreThisGame.tsx), unchanged;
//   AMD Radeon      the Radeon Chill frame cap and the driver features the GPU supports (hidden on other GPUs);
//   Lossless Scaling  on/off for the game and its main options (only when Lossless Scaling is installed);
//   OptiScaler      install / update / restore and the INI's main options (per game, opt-in; refused with anti-cheat).
// Each row steps to its next value when pressed. The pure half is core3504GameSettings.ts.
const { useEffect, useState, useCallback } = React;
const { showModal, ConfirmModal } = DFL as any;

export function CoreGameSettings({ appId, locale, title = true }: { appId?: number; locale: string; title?: boolean }) {
  const words = gsCopy(locale);
  const id = typeof appId === "number" && Number.isInteger(appId) && appId > 0 ? appId : null;
  const [amd, setAmd] = useState<AmdState | null>(null);
  const [ls, setLs] = useState<LsState | null>(null);
  const [opti, setOpti] = useState<OptiState | null>(null);
  const [note, setNote] = useState("");
  const loadOpti = useCallback(() => id === null ? Promise.resolve() : backendCall<[number], unknown>("core_optiscaler", id).then(answer => setOpti(parseOpti(answer))).catch(() => setOpti(null)), [id]);
  useEffect(() => {
    if (id === null) return;
    let alive = true;
    void backendCall<[number], unknown>("core_game_settings_amd", id).then(answer => { if (alive) setAmd(parseAmd(answer)); }).catch(() => {});
    void backendCall<[number], unknown>("core_game_settings_ls", id).then(answer => { if (alive) setLs(parseLs(answer)); }).catch(() => {});
    void loadOpti();
    return () => { alive = false; };
  }, [id, loadOpti]);
  // While OptiScaler works (download, verify, copy), read its state again every two seconds.
  useEffect(() => {
    if (!opti?.busy) return;
    const timer = window.setInterval(() => void loadOpti(), 2000);
    return () => window.clearInterval(timer);
  }, [opti?.busy, loadOpti]);
  useEffect(() => { if (opti && !opti.busy && opti.last) setNote(optiResult(opti.last, words)); }, [opti?.busy, opti?.last]);
  if (id === null) return null;
  const groups = gsGroups(amd, ls, opti);

  const stepAmd = (row: AmdRow) => {
    const value = amdNext(row);
    setAmd(current => current ? { ...current, rows: current.rows.map(item => item.id === row.id ? { ...item, choice: value } : item) } : current);
    void backendCall<[Record<string, unknown>], unknown>("core_game_settings_amd_set", { appId: id, control: row.id, value })
      .then(answer => { const next = parseAmd(answer); if (next) setAmd(next); }).catch(() => {});
  };
  const toggleLs = () => {
    const on = !ls?.on;
    setLs(current => current ? { ...current, on } : current);
    void backendCall<[Record<string, unknown>], unknown>("core_game_settings_set", { appId: id, enabled: true, lossless: on })
      .then(() => backendCall<[number], unknown>("core_game_settings_ls", id)).then(answer => { const next = parseLs(answer); if (next) setLs(next); }).catch(() => {});
  };
  const stepLs = (row: LsRow) => {
    const value = lsNext(row);
    setLs(current => current ? { ...current, rows: current.rows.map(item => item.id === row.id ? { ...item, value } : item) } : current);
    void backendCall<[Record<string, unknown>], unknown>("core_game_settings_ls_set", { appId: id, option: row.id, value })
      .then(answer => { const next = parseLs(answer); if (next) setLs(next); }).catch(() => {});
  };
  const optiAction = (action: "install" | "update" | "restore", confirm = false) => {
    setNote("");
    void backendCall<[number, string, boolean], unknown>("core_optiscaler_action", id, action, confirm).then((answer: any) => {
      const next = parseOpti(answer);
      if (next) setOpti(next);
      setNote(optiResult(answer?.result, words));
    }).catch(() => setNote(words.rFailed));
  };
  // The ban warning before every install (a game with anti-cheat never gets this far: the agent refuses it).
  const install = () => {
    if (typeof showModal !== "function" || !ConfirmModal) return;
    showModal(<ConfirmModal strTitle={words.warnTitle} strDescription={words.warnBody} strOKButtonText={words.installOk} strCancelButtonText={words.cancel}
      onOK={() => optiAction("install", true)} />);
  };
  const stepOpti = (option: OptiOptionId) => {
    if (!opti) return;
    const value = optiNext(opti, option);
    if (value === null) return;
    setOpti({ ...opti, options: { ...opti.options, [option]: value } });
    void backendCall<[number, string, string], unknown>("core_optiscaler_option", id, option, value).then((answer: any) => {
      const next = parseOpti(answer);
      if (next) setOpti(next); else void loadOpti();
      if (answer?.ok === false) setNote(optiResult(answer.result, words));
    }).catch(() => void loadOpti());
  };

  const amdRows = amdVisible(amd);
  return <div className="core-game-settings" data-core-game-settings={id} data-core-gs-groups={groups.join(" ")}
    data-core-gs-amd={amd?.available ? amd.rows.map(row => row.id).join(" ") : ""} data-core-gs-ls={ls ? (ls.found ? "found" : "missing") : "unknown"}
    data-core-gs-opti={opti ? (opti.busy ? "busy" : opti.state) : "unknown"}>
    <KitPage>
      {title ? <KitSection title={words.title} /> : null}
      <KitSection title={words.display} />
    </KitPage>
    <CoreThisGame appId={id} locale={locale} title={false} omit={["frameCap"]} />
    {groups.includes("amd") ? <KitPage>
      <KitSection title={words.amd} />
    </KitPage> : null}
    {groups.includes("amd") ? <CoreThisGame appId={id} locale={locale} title={false} only={["frameCap"]} label={words.chill} hint={false} /> : null}
    {groups.includes("amd") ? <KitPage>
      {amdRows.map(row => <KitRow key={row.id} testId={"gs-amd-" + row.id} label={amdLabel(row.id, words)} value={amdValue(row, words)} onActivate={() => stepAmd(row)} />)}
      <KitHint>{words.amdHint}</KitHint>
    </KitPage> : null}
    {groups.includes("lossless") && ls ? <KitPage>
      <KitSection title={words.lossless} />
      <KitToggle testId="gs-ls-use" label={words.lsUse} checked={ls.on} onChange={toggleLs} />
      {ls.rows.map(row => <KitRow key={row.id} testId={"gs-ls-" + row.id} label={lsLabel(row.id, words)} value={lsValue(row, words)} onActivate={() => stepLs(row)} />)}
      <KitHint>{words.lsHint}</KitHint>
    </KitPage> : null}
    {groups.includes("optiscaler") && opti ? <KitPage>
      <KitSection title={words.optiscaler} />
      <KitRow testId="gs-opti-state" label={optiStatus(opti, words)} />
      {opti.state === "none" && !opti.busy ? <KitRow testId="gs-opti-install" label={words.optiInstall} disabled={opti.running} onActivate={install} /> : null}
      {opti.state === "installed" && opti.update && opti.latest && !opti.busy ? <KitRow testId="gs-opti-update" label={`${words.optiUpdate} ${opti.latest}`} disabled={opti.running} onActivate={() => optiAction("update")} /> : null}
      {opti.state === "installed" && !opti.busy ? OPTI_OPTION_IDS.filter(option => (opti.choices[option] ?? []).length > 0).map(option =>
        <KitRow key={option} testId={"gs-opti-" + option} label={optiLabel(option, words)} value={optiValue(opti, option, words)} onActivate={() => stepOpti(option)} />) : null}
      {opti.state === "installed" && !opti.busy ? <KitRow testId="gs-opti-restore" label={words.optiRestore} disabled={opti.running} onActivate={() => optiAction("restore")} /> : null}
      {note ? <KitHint tone="attention">{note}</KitHint> : null}
      <KitHint>{opti.running && opti.state !== "refused" ? words.rCloseGame : opti.state === "installed" ? words.optiNext : words.optiHint}</KitHint>
    </KitPage> : null}
  </div>;
}
