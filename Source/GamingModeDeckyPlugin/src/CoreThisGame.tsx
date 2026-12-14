import { SP_REACT as React } from "./decky";
import { call as backendCall } from "./controlBackend";
import { KitHint, KitPage, KitRow, KitSection, KitToggle } from "./eternalKit";
import { runQuick } from "./core3502ControlRuntime";
import { livingCopy, livingFooter, livingRequest, livingRows, livingStep, livingValue, parseLivingGame, type LivingGame, type LivingRowId } from "./core3503Living";

// Eternal Core 3.5.3, Living room: "This game", the running or the selected game's own settings (display mode, HDR, frame
// cap, sound output, volume, controller layout), drawn with Eternal's kit (Option B rows on the starfield, crimson, the
// #4B545D focus plate; never Steam's blue). On the game page (Game Info, coreGamePage.tsx) and in Quick Access > Core's
// game pane (ControlCenter.tsx). Each row steps to its next value when pressed; the agent stores it and, for the game
// running now, applies it at once (and puts it back when the game ends). The pure half is core3503Living.ts.
const { useEffect, useState, useCallback } = React;

export function CoreThisGame({ appId, locale, title = true }: { appId?: number; locale: string; title?: boolean }) {
  const words = livingCopy(locale);
  const [game, setGame] = useState<LivingGame | null>(null);
  const [note, setNote] = useState<string>("");
  const load = useCallback(() => {
    const id = typeof appId === "number" && appId > 0 ? appId : null;
    return backendCall<[number | null], unknown>("core_game_settings", id).then(answer => setGame(parseLivingGame(answer))).catch(() => setGame(null));
  }, [appId]);
  useEffect(() => { void load(); }, [load]);
  if (!game) return null;
  const step = (row: LivingRowId) => {
    if (row === "controller") {
      const result = runQuick("preset", game.appId);
      setNote(result.startsWith("layout") ? words.layoutChanged : words.noLayout);
      return;
    }
    const patch = livingStep(game, row);
    if (!patch) return;
    setNote("");
    setGame(current => current ? { ...current, profile: { ...current.profile, ...patch } as LivingGame["profile"] } : current);
    void backendCall<[Record<string, unknown>], unknown>("core_game_settings_set", livingRequest(game.appId, patch))
      .then(answer => { const next = parseLivingGame(answer); if (next) setGame(next); else void load(); }).catch(() => void load());
  };
  const rows = livingRows(game);
  return <div className="core-this-game" data-core-this-game={game.appId} data-core-this-game-rows={rows.join(" ")}>
    <KitPage>
      {title ? <KitSection title={words.thisGame} /> : null}
      {rows.map(row => row === "use"
        ? <KitToggle key={row} testId="this-game-use" label={words.use} description={words.useHint} checked={game.profile.enabled} onChange={() => step("use")} />
        : <KitRow key={row} testId={"this-game-" + row} label={labelFor(row, words)} value={row === "controller" ? undefined : livingValue(game, row, words)} onActivate={() => step(row)} />)}
      <KitHint>{note || livingFooter(game, words)}</KitHint>
    </KitPage>
  </div>;
}

function labelFor(row: LivingRowId, words: ReturnType<typeof livingCopy>): string {
  return row === "display" ? words.display : row === "hdr" ? words.hdr : row === "frameCap" ? words.frameCap : row === "sound" ? words.sound
    : row === "volume" ? words.volume : row === "controller" ? words.controller : words.use;
}
