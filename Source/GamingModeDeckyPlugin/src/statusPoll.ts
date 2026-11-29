/** Background availability checks never notify: startup/offline is not an action failure. */
// 3.3.13 (TV: the controller cursor sometimes lost in Quick Access): the agent's status is read every 5 s and Core's
// Quick Access drew Voice, Home Assistant, Steam updates and the System rows only while it had one. One slow answer
// (4 s) made them vanish and come back, taking the focus with them, and every unchanged answer re-rendered the panel.
// Now an answer equal to the last one is not delivered, and a known status is kept through up to KEEP_THROUGH_FAILURES
// failures in a row (about 15 s) before the panel is told the agent is gone.
export const KEEP_THROUGH_FAILURES = 2;
const same = (a: unknown, b: unknown) => { try { return a === b || JSON.stringify(a) === JSON.stringify(b); } catch { return false; } };
export function pollStatus<T>(read: (signal: AbortSignal) => Promise<T>, update: (value: T | undefined) => void) {
  let stopped = false;
  let failures = 0;
  let delivered = false, last: T | undefined;
  const deliver = (value: T | undefined) => {
    if (stopped) return;
    if (delivered && same(value, last)) return;
    delivered = true; last = value;
    update(value);
  };
  let timer: ReturnType<typeof setTimeout>;
  let controller: AbortController;
  const tick = async () => {
    controller = new AbortController();
    const deadline = setTimeout(() => controller.abort(), 4000);
    try {
      const value = await read(controller.signal);
      failures = 0;
      deliver(value);
    } catch {
      failures++;
      if (!(last !== undefined && failures <= KEEP_THROUGH_FAILURES)) deliver(undefined);
    } finally {
      clearTimeout(deadline);
      if (!stopped) timer = setTimeout(tick, Math.min(30000, 5000 * 2 ** Math.min(failures, 3)));
    }
  };
  void tick();
  return () => { stopped = true; clearTimeout(timer); controller?.abort(); };
}
