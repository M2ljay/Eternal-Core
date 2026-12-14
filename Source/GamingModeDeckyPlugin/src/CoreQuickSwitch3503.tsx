// Eternal Core 3.5.3: Quick Access > Core's Quick switch block, the Players header button and the Players pane
// (core3503Players.ts: model, words, sheet and tour checks; core3503PlayersRuntime.ts: Steam's data and calls).
import { DFL, SP_REACT as React, toaster } from "./decky";
import { TbArrowLeft, TbDeviceGamepad2, TbUsers, TbPlayerPlay } from "react-icons/tb";
import { coreFocus } from "./corePalette";
import { CORE_FOCUS } from "./coreFocus";
import { CONTROLLER_GLYPH_SVG } from "./core3502Control";
import { batteryTone, confirmText, playerMeta, players3503Css, playersWords, quickSwitchPlan, PLAYERS_PANE, QS_ROW_CLASS, type PlayerRow, type QuickSwitchGame } from "./core3503Players";
import { appName, launchGame, quickSwitchArt, playerPicture, readPlayers, readQuickSwitch, resumeGame, runningAppId, runPlayerAction, subscribePlayers, switchGame, type PlayerAction } from "./core3503PlayersRuntime";

const { Focusable, DialogButton, showModal, ConfirmModal } = DFL as any;

let sheet: string | undefined;
function Sheet() {
  sheet ??= players3503Css({ focusRow: coreFocus("row", { important: true }), focusUnder: coreFocus("under", { important: true }), gutterPx: CORE_FOCUS.gutterPx });
  return <style data-core-sheet="players-3503">{sheet}</style>;
}

// ---- Quick switch ----
function QuickSwitchArt({ appid, url }: { appid: number; url: string }) {
  const [failed, setFailed] = React.useState(false);
  React.useEffect(() => setFailed(false), [url]);
  return <span className="core-qs-art" data-core-quick-switch-art={url && !failed ? "steam" : "glyph"} aria-hidden="true">
    {url && !failed ? <img src={url} alt="" draggable={false} decoding="async" onError={() => setFailed(true)} key={`${appid}:${url}`} /> : <TbDeviceGamepad2 />}
  </span>;
}
// The last three games played, at the top of Quick Access > Core. Read on open and every few seconds while it shows (a
// game started or closed changes the running row).
export function QuickSwitchSection({ locale }: { locale: string }) {
  const words = playersWords(locale);
  const [games, setGames] = React.useState<QuickSwitchGame[]>(() => readQuickSwitch());
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => {
    const read = () => { try { setGames(current => { const next = readQuickSwitch(); return JSON.stringify(next) === JSON.stringify(current) ? current : next; }); } catch { /* Last list stands. */ } };
    const timer = window.setInterval(read, 4000);
    return () => window.clearInterval(timer);
  }, []);
  const pick = (game: QuickSwitchGame) => {
    if (busy) return;
    const running = runningAppId();
    const plan = quickSwitchPlan(game, running);
    if (plan === "resume") { resumeGame(game.appid); return; }
    if (plan === "launch") { launchGame(game.appid); return; }
    // Another game runs: ask first. Without Steam's confirm dialog nothing is closed.
    if (typeof showModal !== "function" || !ConfirmModal) return;
    const runningName = appName(running);
    const text = confirmText(words, runningName, game.name);
    showModal(<ConfirmModal strTitle={text.title} strDescription={text.body} strOKButtonText={text.ok} strCancelButtonText={text.cancel}
      onOK={() => {
        setBusy(true);
        void switchGame(running, game.appid).then(result => {
          if (result === "timeout") toaster.toast({ title: words.quickSwitch, body: words.closeFailed.replace("{running}", runningName) });
        }).catch(() => {}).finally(() => setBusy(false));
      }} />);
  };
  return <div className="core-qs" data-core-quick-switch={games.length} data-core-quick="switch">
    <Sheet />
    {games.length ? <div className="core-qs-heading" aria-hidden="true">{words.quickSwitch}</div> : null}
    {games.map(game => {
      const plan = game.running ? "resume" : "switch";
      return <DialogButton key={game.appid} className={QS_ROW_CLASS} data-core-quick-switch-app={game.appid} data-core-quick-switch-plan={plan} data-core-quick-switch-kind={game.shortcut ? "shortcut" : "steam"}
        aria-label={`${game.name} · ${game.running ? words.resume : words.switchTo}`} onOKActionDescription={game.running ? words.resume : words.switchTo} disabled={busy} onClick={() => pick(game)}>
        <QuickSwitchArt appid={game.appid} url={quickSwitchArt(game.appid)} />
        <span className="core-qs-text"><span className="core-qs-name">{game.name}</span>{game.running ? <span className="core-qs-meta">{words.playing}</span> : null}</span>
        <span className="core-qs-action">{game.running ? <TbPlayerPlay aria-hidden="true" style={{ width: 13, height: 13, marginRight: 4, verticalAlign: "-2px" }} /> : null}{game.running ? words.resume : words.switchTo}</span>
      </DialogButton>;
    })}
  </div>;
}

// ---- Players ----
function usePlayers(): PlayerRow[] {
  const [rows, setRows] = React.useState<PlayerRow[]>(() => readPlayers());
  React.useEffect(() => subscribePlayers(() => setRows(current => { const next = readPlayers(); return JSON.stringify(next) === JSON.stringify(current) ? current : next; })), []);
  return rows;
}
// The gamepad on Core's title line: opens Players; its badge is how many controllers Steam lists.
export function PlayersHeaderButton({ locale, onOpen }: { locale: string; onOpen: () => void }) {
  const words = playersWords(locale);
  const rows = usePlayers();
  return <DialogButton className="ph-quick-icon" data-core-quick-icon="players" data-core-players-count={rows.length} aria-label={`${words.players} · ${rows.length}`} onOKActionDescription={words.players} onClick={onOpen}>
    <TbUsers />
  </DialogButton>;
}
function PlayerPicture({ data }: { data: string | undefined }) {
  return <span className="core-pl-pic" aria-hidden="true">{data ? <img src={`data:image/png;base64,${data}`} alt="" /> : <span dangerouslySetInnerHTML={{ __html: CONTROLLER_GLYPH_SVG }} />}</span>;
}
export function PlayersPane({ locale, onBack }: { locale: string; onBack: () => void }) {
  const words = playersWords(locale);
  const rows = usePlayers();
  const [selected, setSelected] = React.useState<number | undefined>(undefined);
  // A picture read through the backend arrives later: the pane draws again then.
  const [, redraw] = React.useReducer((n: number) => n + 1, 0);
  const open = rows.find(row => row.index === selected) ?? rows[0];
  const act = (action: PlayerAction, row: PlayerRow) => { runPlayerAction(action, row.index); };
  const action = (key: PlayerAction, row: PlayerRow, label: string, extra: Record<string, unknown> = {}) =>
    <DialogButton key={key} className="core-pl-action" data-core-player-action={key} onClick={() => act(key, row)} {...extra}>{label}</DialogButton>;
  return <Focusable className="ph-quick ph-quick-players core-pl" flow-children="column" data-core-quick-panel={PLAYERS_PANE} data-core-players-steam={rows.length}>
    <Sheet />
    <Focusable className="ph-quick-header" flow-children="row">
      <DialogButton className="ph-quick-icon" data-core-quick-icon="back" aria-label={words.back} onOKActionDescription={words.back} onClick={onBack}><TbArrowLeft /></DialogButton>
      <span className="ph-quick-title">{words.players}</span>
    </Focusable>
    {rows.length ? null : <div className="core-pl-empty" role="status">{words.noController}</div>}
    {rows.map(row => {
      const meta = playerMeta(row, words);
      const isOpen = open?.index === row.index;
      const picture = playerPicture(row.art, () => redraw());
      return <React.Fragment key={row.index}>
        <DialogButton className="core-pl-row" data-core-player-row="true" data-core-player={row.player} data-core-player-name={row.name} data-core-player-picture={picture ? "photo" : "glyph"}
          data-core-player-battery={row.battery === undefined ? "" : `${row.battery}%${row.charging ? " charging" : ""}`} data-core-player-connection={row.connection} data-core-battery-tone={batteryTone(row.battery)}
          aria-expanded={isOpen} onClick={() => setSelected(row.index)}>
          <span className="core-pl-tag">{words.player.replace("{n}", String(row.player))}</span>
          <PlayerPicture data={picture} />
          <span className="core-pl-text"><span className="core-pl-name">{row.name || words.players}</span>{meta ? <span className="core-pl-meta">{meta}</span> : null}</span>
        </DialogButton>
        {isOpen ? <Focusable className="core-pl-actions" flow-children="row" data-core-player-actions={row.player}>
          {row.up ? action("up", row, words.moveUp) : null}
          {row.down ? action("down", row, words.moveDown) : null}
          {action("rumble-test", row, words.rumbleTest)}
          {action("rumble", row, `${words.rumble}: ${row.rumble ? words.on : words.off}`, { role: "switch", "aria-checked": row.rumble })}
          {action("identify", row, words.identify)}
          {action("settings", row, words.settings)}
        </Focusable> : null}
      </React.Fragment>;
    })}
  </Focusable>;
}
