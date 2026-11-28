"use client";

import { useId, useState, type KeyboardEvent } from "react";
import { MusicChartTooltip } from "./music-chart-tooltip";
import { MusicHistoryGapBand, MusicHistoryGapNotice } from "./music-history-gap";
import { useMusicChartInteraction } from "./use-music-chart-interaction";
import { useMusicLineMotion } from "./music-motion";
import { musicLinePath } from "@/lib/music/chart-interaction";
import { hasMissingMusicHistory, musicHistoryGap } from "@/lib/music/history-gap";

const number = (value: number) => new Intl.NumberFormat("en-US").format(value);
const percent = (value: number, total: number) => `${new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(total ? value / total * 100 : 0)}%`;
export interface ArtistChartItem { key: string; label: string; value: number; repeat?: number }
type Method = "hover" | "keyboard" | "touch" | "click";

export function ArtistLifetimeChart({ title, description, items, kind, chart }: { title: string; description: string; items: ArtistChartItem[]; kind: "bars" | "line" | "repeat"; chart: string }) {
  const [selection, setSelection] = useState<{ index: number; method: Method } | null>(null);
  const id = useId(), help = useId();
  const peak = kind === "repeat" ? 100 : Math.max(1, ...items.map(item => item.value));
  const selected = selection ? items[selection.index] : null;
  // Bars occupy year-sized bands; line points may sit on the plot edges.
  const x = (i: number) => kind !== "line" ? 44 + (i + .5) / Math.max(1, items.length) * 540 : items.length === 1 ? 314 : 44 + i / (items.length - 1) * 540;
  const y = (value: number) => 190 - value / peak * 160;
  const points = useMusicLineMotion(items.map((item, i) => ({ t: i, x: x(i), y: y(item.value) })), 190);
  const interaction = useMusicChartInteraction<SVGSVGElement>(!!selected, () => setSelection(null), event => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const offset = (event.clientX - bounds.left) / bounds.width * 600;
    const fraction = Math.max(0, Math.min(1, (offset - 44) / 540));
    const index = kind === "line" ? Math.round(fraction * (items.length - 1)) : Math.min(items.length - 1, Math.floor(fraction * items.length));
    if (items[index]) setSelection({ index, method: event.pointerType === "touch" ? "touch" : event.type === "pointerdown" ? "click" : "hover" });
  });
  function key(event: KeyboardEvent<HTMLDivElement>) {
    const current = selection?.index ?? items.length - 1;
    const index = event.key === "ArrowLeft" ? Math.max(0, current - 1) : event.key === "ArrowRight" ? Math.min(items.length - 1, current + 1) : event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 : undefined;
    if (event.key === "Escape") { event.preventDefault(); setSelection(null); }
    else if (index !== undefined && items[index]) { event.preventDefault(); setSelection({ index, method: "keyboard" }); }
  }
  const barWidth = Math.min(32, 460 / Math.max(1, items.length));
  const ticks = [...new Set([0, .25, .5, .75, 1].map(fraction => Math.round(peak * fraction)))];
  return <figure className="music-history-chart panel artist-chart" data-analytics-view={chart} data-analytics-chart={chart} data-analytics-metric={kind === "repeat" ? "play_share" : kind === "line" ? "tracks" : "plays"} data-analytics-period="all" data-analytics-method={selection?.method}>
    <figcaption><h2 className="font-display text-[36px] leading-none">{title}</h2><p className="artist-note mt-3">{description}</p></figcaption>
    {kind === "repeat" && <ul className="artist-chart-legend"><li><span className="music-series-dot" style={{ background: "var(--acc)" }} />First recorded plays</li><li><span className="music-series-dot" style={{ background: "var(--music-insight-teal, #268e88)" }} />Repeat plays</li></ul>}
    <div ref={interaction.ref} className="music-chart-surface mt-7" role="group" tabIndex={0} aria-label={title} aria-describedby={`${help}${selected ? ` ${id}` : ""}`} onKeyDown={key} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setSelection(null); }} onPointerLeave={event => { if (event.pointerType !== "touch" && !event.currentTarget.contains(document.activeElement)) setSelection(null); }}>
      <p id={help} className="sr-only">Use Left and Right to inspect dates, Home and End to jump, and Escape to dismiss details.</p>
      <svg viewBox="0 0 600 225" preserveAspectRatio="none" role="img" aria-label={title} onPointerMove={interaction.onPointerMove} onPointerDown={interaction.onPointerDown} onPointerUp={interaction.onPointerUp} onPointerCancel={interaction.onPointerCancel}>
        <MusicHistoryGapBand range={musicHistoryGap(items.map(item => item.key))} left={44} right={584} top={24} bottom={190} active={!!selected && hasMissingMusicHistory(selected.key)} />
        <g aria-hidden="true">{ticks.map(value => <g key={value}><line x1="44" x2="584" y1={y(value)} y2={y(value)} stroke="var(--line)" strokeDasharray={value ? "3 6" : undefined} /><text x="35" y={y(value) + 4} textAnchor="end">{kind === "repeat" ? `${value}%` : number(value)}</text></g>)}</g>
        {kind === "line" ? <path d={musicLinePath(points)} fill="none" stroke="var(--acc)" strokeWidth="2.5" strokeLinecap="round" /> : items.map((item, i) => {
          const total = item.value + (item.repeat || 0), firstHeight = kind === "repeat" ? (total ? item.value / total * 160 : 0) : item.value / peak * 160, repeatHeight = kind === "repeat" && total ? (item.repeat || 0) / total * 160 : 0;
          return <g key={item.key} opacity={selected && selected.key !== item.key ? .45 : 1}><rect x={x(i) - barWidth / 2} y={190 - firstHeight} width={barWidth} height={firstHeight} rx="2" fill="var(--acc)" /><rect x={x(i) - barWidth / 2} y={190 - firstHeight - repeatHeight} width={barWidth} height={repeatHeight} rx="2" fill="var(--music-insight-teal, #268e88)" /></g>;
        })}
        <g aria-hidden="true">{items.filter((_, i) => i === 0 || i === items.length - 1 || i % Math.max(1, Math.ceil(items.length / 5)) === 0 && x(items.length - 1) - x(i) > 60).map(item => <text key={item.key} x={x(items.indexOf(item))} y="218" textAnchor={item === items[0] ? "start" : item === items.at(-1) ? "end" : "middle"}>{item.key.length === 7 ? item.key.slice(0, 4) : item.key}</text>)}{selected && <line x1={x(selection!.index)} x2={x(selection!.index)} y1="24" y2="190" stroke="var(--acc)" strokeDasharray="3 5" />}</g>
      </svg>
      {selected && <MusicChartTooltip id={id} analyticsBucket={selected.key} title={selected.label} x={x(selection!.index) / 6} preferTop rows={kind === "repeat" ? [{ key: "first", label: "First recorded plays", value: selected.value, formattedValue: `${number(selected.value)} · ${percent(selected.value, selected.value + (selected.repeat || 0))}` }, { key: "repeat", label: "Repeat plays", value: selected.repeat || 0, formattedValue: `${number(selected.repeat || 0)} · ${percent(selected.repeat || 0, selected.value + (selected.repeat || 0))}` }] : [{ key: chart, label: kind === "line" ? "Distinct songs so far" : "Recorded plays", value: selected.value, formattedValue: kind === "line" ? `${number(selected.value)} songs` : undefined }]} notice={hasMissingMusicHistory(selected.key) ? <MusicHistoryGapNotice /> : undefined} />}
    </div>
    <div className="sr-only"><table><caption>{title}</caption><thead><tr><th>Date</th><th>{kind === "line" ? "Distinct songs" : kind === "repeat" ? "First recorded plays" : "Recorded plays"}</th>{kind === "repeat" && <th>Repeat plays</th>}</tr></thead><tbody>{items.map(item => <tr key={item.key}><th>{item.label}</th><td>{item.value}</td>{kind === "repeat" && <td>{item.repeat || 0}</td>}</tr>)}</tbody></table></div>
  </figure>;
}
