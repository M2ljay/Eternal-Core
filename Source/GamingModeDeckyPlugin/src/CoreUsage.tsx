import { DFL, SP_REACT as React } from "./decky";
import { TbArrowLeft } from "react-icons/tb";
import { CORE } from "./corePalette";
import { readUsage, type UsageReport } from "./api";
import { pushSamples, readPcInfo, sparkPoints, temperature, usageDetails, type PcInfo } from "./dashboardTasks";
import { core345Copy } from "./core345Locale";
import { formatRate, tasksCopy, usageHigh } from "./coreTasksLocale";

// Eternal Core 3.4.17 (QUEUE-3.4.15 G8, Vonn: retire the Core Dashboard): Usage, a pane of Quick Access > Core (its
// "Usage" row, ControlCenter.tsx QuickPanel), with what the Dashboard's Usage page showed (DashboardPage.tsx SystemTab's
// usage half, moved here): CPU, GPU, memory, each disk and the network, live, each with its recent history. One line
// per reading on the Starfield (no cards); nothing in it takes focus but Back, so the pane never scrolls to nothing.
const { Focusable, DialogButton } = DFL as any;
const { useEffect, useState } = React;

export const USAGE_POLL_MS = 2500;

// The history lives for the session: closing the pane and opening it again keeps the lines. What Steam says about the PC
// (its CPU and GPU names) is asked once.
let usageHistory: Record<string, number[]> = {};
let pcInfo: PcInfo | undefined;
let pcInfoRequest: Promise<PcInfo> | undefined;
function readPc(): Promise<PcInfo> {
  if (pcInfo) return Promise.resolve(pcInfo);
  pcInfoRequest ??= Promise.resolve().then(() => (window as any).SteamClient?.System?.GetSystemInfo?.()).then(answer => (pcInfo = readPcInfo(answer))).catch(() => (pcInfo = {}));
  return pcInfoRequest;
}

// A detail line as its name and the values after it ("RX 9070 XT", "16 GB", "59 °C").
export function usageDetailParts(detail: string): string[] {
  const parts = String(detail ?? "").split(" · ");
  return parts.length > 1 ? [parts[0], parts.slice(1).join(" · ")] : parts;
}
export type UsageLine = { key: string; title: string; value: string; detail: string; series: number[]; peak?: number; high?: boolean };
// The pane's lines from one answer: CPU, GPU, memory, then each disk, then the network.
export function usageLines(usage: UsageReport | null, history: Record<string, number[]>, details: Record<string, string>,
  words: { cpu: string; gpu: string; memory: string; disk: string; network: string }): UsageLine[] {
  const disks = Array.isArray(usage?.disks) ? usage!.disks : [];
  return [
    { key: "cpu", title: words.cpu, value: `${Math.round(usage?.cpuPercent ?? 0)}%`, detail: details.cpu ?? "", series: history.cpu ?? [], peak: 100, high: usageHigh(usage?.cpuPercent) },
    { key: "gpu", title: words.gpu, value: usage?.gpuAvailable ? `${Math.round(usage.gpuPercent)}%` : "--", detail: details.gpu ?? "", series: history.gpu ?? [], peak: 100, high: !!usage?.gpuAvailable && usageHigh(usage.gpuPercent) },
    { key: "memory", title: words.memory, value: `${Math.round(usage?.memoryPercent ?? 0)}%`, detail: `${((usage?.memoryUsedMb ?? 0) / 1024).toFixed(1)} / ${((usage?.memoryTotalMb ?? 0) / 1024).toFixed(1)} GB`,
      series: history.memory ?? [], peak: 100, high: usageHigh(usage?.memoryPercent) },
    ...disks.map(disk => ({ key: `disk:${disk.name}`, title: `${words.disk} ${disk.name}`, value: formatRate(disk.bytesPerSecond),
      detail: [disk.kind ? String(disk.kind).toUpperCase() : "", details[`disk:${disk.name}`] ?? ""].filter(Boolean).join(" · "), series: history[`disk:${disk.name}`] ?? [] })),
    { key: "network", title: words.network, value: formatRate(usage?.networkBytesPerSecond ?? 0), detail: details.network ?? "", series: history.network ?? [] },
  ];
}

const css = `
.core-usage{display:flex;flex-direction:column;gap:2px;min-width:0}
.core-usage-line{display:grid;grid-template-columns:minmax(0,1fr) auto;grid-template-rows:auto auto;column-gap:10px;align-items:baseline;padding:6px 6px 4px}
.core-usage-title{font-size:12px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:${CORE.hint};min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.core-usage-value{font-size:16px;font-weight:700;color:${CORE.white};font-variant-numeric:tabular-nums}
.core-usage-value.high{color:${CORE.warning}}
.core-usage-chart{grid-column:1 / -1;display:block;width:100%;height:18px;margin-top:2px;overflow:visible}
.core-usage-chart polyline{fill:none;stroke:${CORE.steel};stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round;vector-effect:non-scaling-stroke}
.core-usage-detail{grid-column:1 / -1;font-size:12px;color:${CORE.hint};display:flex;min-width:0;white-space:nowrap}
/* 3.4.18 (V9): only the name gives way; the values after it (memory, temperature) are never cut. */
.core-usage-detail-name{flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis}
.core-usage-detail-value{flex:0 0 auto}
`;

export function UsagePane({ locale, onBack, backLabel, title }: { locale: string; onBack: () => void; backLabel: string; title: string }) {
  const copy = tasksCopy(locale);
  const words = core345Copy(locale);
  const [usage, setUsage] = useState<UsageReport | null>(null);
  const [history, setHistory] = useState<Record<string, number[]>>(() => usageHistory);
  const [pc, setPc] = useState<PcInfo>(() => pcInfo ?? {});
  useEffect(() => {
    let alive = true;
    void readPc().then(info => { if (alive) setPc(info); });
    const read = () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      void readUsage().then(next => {
        if (!alive || !next || !Array.isArray(next.disks)) return;
        setUsage(next);
        const samples: Record<string, number> = { cpu: next.cpuPercent, gpu: next.gpuAvailable ? next.gpuPercent : 0, memory: next.memoryPercent, network: next.networkBytesPerSecond };
        next.disks.forEach(disk => { samples[`disk:${disk.name}`] = disk.bytesPerSecond; });
        setHistory(current => (usageHistory = pushSamples(current, samples)));
      }).catch(() => {});
    };
    read();
    const timer = window.setInterval(read, USAGE_POLL_MS);
    return () => { alive = false; window.clearInterval(timer); };
  }, []);
  const temps = { cpu: temperature((usage as any)?.cpuTemperatureC), gpu: temperature((usage as any)?.gpuTemperatureC) };
  const cores = pc.cores || (typeof navigator !== "undefined" ? navigator.hardwareConcurrency : 0);
  const details = usageDetails(cores ? { ...pc, cores } : pc, words, history, temps, formatRate);
  const lines = usageLines(usage, history, details, { cpu: copy.cpu, gpu: copy.gpu, memory: copy.memory, disk: copy.disk, network: copy.network });
  return <Focusable className="ph-quick ph-quick-usage" flow-children="column" data-core-quick-panel="usage">
    <style>{css}</style>
    <Focusable className="ph-quick-header" flow-children="row">
      <DialogButton className="ph-quick-icon" data-core-quick-icon="back" aria-label={backLabel} onOKActionDescription={backLabel} onClick={onBack}><TbArrowLeft /></DialogButton>
      <span className="ph-quick-title">{title}</span>
    </Focusable>
    <div className="core-usage" role="status" aria-live="off">
      {lines.map(line => <div key={line.key} className="core-usage-line" data-core-usage={line.key}>
        <span className="core-usage-title">{line.title}</span>
        <span className={`core-usage-value${line.high ? " high" : ""}`}>{line.value}</span>
        <svg className="core-usage-chart" viewBox="0 0 184 40" preserveAspectRatio="none" aria-hidden="true"><polyline points={sparkPoints(line.series, line.peak)} /></svg>
        {line.detail ? <span className="core-usage-detail">{usageDetailParts(line.detail).map((part, i) => <span key={i} className={i ? "core-usage-detail-value" : "core-usage-detail-name"}>{i ? ` · ${part}` : part}</span>)}</span> : null}
      </div>)}
    </div>
  </Focusable>;
}
