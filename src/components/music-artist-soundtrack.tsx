"use client";

import { ScrollView } from "./scroll-view";
import { useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import type { MusicArtistProfile, SoundtrackSeries } from "@/lib/music/types";
import { artistSoundtrackSeries } from "@/lib/music/artist-catalog";
import { artistProfileDataset } from "@/lib/music/artist-profile-view";
import { listeningChartBuckets } from "@/lib/music/listening-chart";
import { chartPointAt, nearestChartIndex, type MusicChartPoint } from "@/lib/music/chart-interaction";
import { musicHistoryGap, hasMissingMusicHistory } from "@/lib/music/history-gap";
import { analyticsContext } from "@/lib/analytics-context";
import { trackEvent } from "@/lib/analytics";
import { MusicChartTooltip } from "./music-chart-tooltip";
import { MusicHistoryGapBand, MusicHistoryGapNotice } from "./music-history-gap";
import { SoundtrackLine, soundtrackColor } from "./music-soundtrack-chart";
import { useMusicPresence } from "./music-motion";
import { useMusicChartInteraction } from "./use-music-chart-interaction";
import { isMusicCardTarget } from "./music-entity-link";

const number = (value: number) => new Intl.NumberFormat("en-US").format(value);
const monthLabel = (key: string) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "long", year: "numeric" }).format(new Date(`${key}-01T12:00:00Z`));
type Metric = "tracks" | "albums";
type Method = "hover" | "keyboard" | "touch" | "click";
export function MusicArtistSoundtrack({ profile, generatedAt }: { profile: MusicArtistProfile; generatedAt: string }) {
  const [metric, setMetric] = useState<Metric>("albums"), [pinned, setPinned] = useState<string | null>(null);
  const [selection, setSelection] = useState<{ index: number; keys: string[]; method: Method } | null>(null);
  const [plotWidth, setPlotWidth] = useState(900);
  const id = useId(), frames = useRef(new Map<string, MusicChartPoint[]>());
  const months = useMemo(() => listeningChartBuckets(artistProfileDataset(profile, generatedAt)).map(bucket => bucket.key), [profile, generatedAt]);
  const series = useMemo(() => artistSoundtrackSeries(profile, metric, months), [profile, metric, months]);
  const index = Math.min(selection?.index ?? months.length - 1, months.length - 1);
  const highlighted = selection?.keys.length ? selection.keys : pinned ? [pinned] : [];
  const maximum = series.reduce((max, line) => Math.max(max, ...line.plays), 1);
  const magnitude = 10 ** Math.floor(Math.log10(maximum / 4 || 1));
  const step = Math.max(1, Math.ceil(maximum / 4 / magnitude) * magnitude), ceiling = Math.ceil(maximum / step) * step;
  const x = (i: number) => months.length < 2 ? (plotWidth + 40) / 2 : 56 + i / (months.length - 1) * (plotWidth - 72);
  const y = (plays: number) => 290 - plays / ceiling * 266;
  const time = (key: string) => Date.parse(`${key}-01T12:00:00Z`);
  const plotted = useMusicPresence(series.map((source, i) => ({ key: `${metric}:${source.key}`, source, index: i, points: source.plays.map((plays, month) => ({ t: time(months[month]), x: x(month), y: y(plays) })) })));
  const leaders = (bucket: number) => [...series].sort((a, b) => b.plays[bucket] - a.plays[bucket] || a.key.localeCompare(b.key)).slice(0, 5);
  const selectedLines = selection?.keys.length ? series.filter(line => selection.keys.includes(line.key)) : pinned ? series.filter(line => line.key === pinned) : leaders(index);
  const dismiss = () => setSelection(null);
  const interaction = useMusicChartInteraction<SVGSVGElement>(!!selection, dismiss, event => {
    if (!months.length) return;
    const bounds = event.currentTarget.getBoundingClientRect(), px = (event.clientX - bounds.left) / bounds.width * plotWidth, py = (event.clientY - bounds.top) / bounds.height * 350;
    if (px < 48 || px > plotWidth - 8 || py < 16 || py > 300) { dismiss(); return; }
    const bucket = nearestChartIndex((px - 56) / (plotWidth - 72), months.length);
    const candidates = pinned ? series.filter(line => line.key === pinned) : series;
    const distances = candidates.map(line => ({ line, distance: Math.abs((frames.current.has(`${metric}:${line.key}`) ? chartPointAt(frames.current.get(`${metric}:${line.key}`)!, time(months[bucket])).y : y(line.plays[bucket])) - py) }));
    const nearest = Math.min(...distances.map(item => item.distance));
    setSelection({ index: bucket, keys: nearest <= 16 ? distances.filter(item => Math.abs(item.distance - nearest) < .5).map(item => item.line.key) : [], method: event.pointerType === "touch" ? "touch" : event.type === "pointerdown" ? "click" : "hover" });
  });
  useLayoutEffect(() => {
    const surface = interaction.ref.current; if (!surface) return;
    const observer = new ResizeObserver(([entry]) => setPlotWidth(Math.max(240, Math.round(entry.contentRect.width))));
    observer.observe(surface); return () => observer.disconnect();
  }, [metric]);
  function keyboard(event: KeyboardEvent<HTMLDivElement>) {
    if (!months.length || event.target !== event.currentTarget) return;
    const next = event.key === "ArrowLeft" ? Math.max(0, index - 1) : event.key === "ArrowRight" ? Math.min(months.length - 1, index + 1) : event.key === "Home" ? 0 : event.key === "End" ? months.length - 1 : undefined;
    if (next !== undefined) { event.preventDefault(); setSelection({ index: next, keys: pinned ? [pinned] : [], method: "keyboard" }); }
    else if ((event.key === "ArrowUp" || event.key === "ArrowDown") && series.length) {
      event.preventDefault(); const current = series.findIndex(line => line.key === highlighted[0]), nextLine = current < 0 ? event.key === "ArrowDown" ? 0 : series.length - 1 : (current + (event.key === "ArrowDown" ? 1 : -1) + series.length) % series.length;
      setSelection({ index, keys: [series[nextLine].key], method: "keyboard" });
    } else if (event.key === "Escape") { event.preventDefault(); setPinned(null); dismiss(); }
  }
  const entity = (line: SoundtrackSeries) => ({ kind: metric === "tracks" ? "track" as const : "album" as const, name: line.name, artists: line.artists, url: line.url, image: line.image });
  return <section className="music-soundtrack-panel panel artist-soundtrack" data-analytics-section="artist_soundtrack" data-analytics-chart="artist_soundtrack" data-analytics-period="all" data-analytics-metric={metric} data-analytics-item-group={profile.id} data-analytics-method={selection?.method} aria-labelledby={`${id}-heading`}>
    <div className="artist-list-heading"><div><p className="music-label">The favorites within a favorite</p><h2 id={`${id}-heading`} className="mt-3 font-display text-[clamp(36px,4vw,48px)] leading-none">The changing <em className="text-accent">soundtrack.</em></h2></div><div className="music-tabs" role="group" aria-label="Artist soundtrack metric">{(["tracks", "albums"] as const).map(value => <button type="button" key={value} aria-pressed={metric === value} className="capitalize" onClick={event => {
      if (value !== metric) trackEvent("music_metric_change", { ...analyticsContext(event.currentTarget), chart: "artist_soundtrack", metric: value, period: "all", method: event.detail === 0 ? "keyboard" : "click" });
      setMetric(value); setPinned(null); dismiss();
    }}>{value}</button>)}</div></div>
    <p className="artist-note">The five most-played {metric} from each month, across the full recorded history. Select a name below to follow its path.</p>
    {series.length ? <>
      <div ref={interaction.ref} className="music-chart-surface mt-6" role="group" tabIndex={0} aria-label="Artist monthly soundtrack" aria-describedby={`${id}-help${selection ? ` ${id}-tooltip` : ""}`} onKeyDown={keyboard} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget) && !isMusicCardTarget(event.relatedTarget)) dismiss(); }} onPointerLeave={event => { if (event.pointerType !== "touch" && !event.currentTarget.contains(document.activeElement) && !isMusicCardTarget(event.relatedTarget)) dismiss(); }}>
        <p id={`${id}-help`} className="sr-only">Left and Right explore months. Up and Down highlight recordings. Escape clears the inspection. Select a legend name to focus one line.</p>
        <svg viewBox={`0 0 ${plotWidth} 350`} preserveAspectRatio="none" className="music-soundtrack-svg" role="img" aria-label={`Monthly listening by ${metric}`} onPointerMove={interaction.onPointerMove} onPointerDown={interaction.onPointerDown} onPointerUp={interaction.onPointerUp} onPointerCancel={interaction.onPointerCancel}>
          <MusicHistoryGapBand range={musicHistoryGap(months)} left={56} right={plotWidth - 16} top={24} bottom={290} active={!!selection && hasMissingMusicHistory(months[index])} />
          {Array.from({ length: Math.round(ceiling / step) + 1 }, (_, i) => i * step).map(value => <g key={value} aria-hidden="true"><line x1="56" x2={plotWidth - 16} y1={y(value)} y2={y(value)} stroke="var(--line)" strokeDasharray="3 6" /><text x="46" y={y(value) + 4} textAnchor="end">{number(value)}</text></g>)}
          {months.map((month, i) => (i === 0 || i === months.length - 1 || i % Math.max(1, Math.ceil(months.length / Math.max(2, Math.floor(plotWidth / 120)))) === 0 && x(months.length - 1) - x(i) > 90) && <text key={month} x={x(i)} y="320" textAnchor={i === 0 ? "start" : i === months.length - 1 ? "end" : "middle"}>{month.slice(0, 4)}<tspan x={x(i)} dy="18">{new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short" }).format(new Date(`${month}-01T12:00:00Z`))}</tspan></text>)}
          {selection && <line x1={x(index)} x2={x(index)} y1="24" y2="290" stroke="var(--mute)" strokeDasharray="3 5" />}
          {plotted.map(({ item, phase }) => <SoundtrackLine key={item.key} item={item} phase={phase} selectedTime={time(months[index])} highlighted={highlighted.includes(item.source.key)} dimmed={highlighted.length > 0 && !highlighted.includes(item.source.key)} frames={frames.current} />)}
        </svg>
        {selection && <MusicChartTooltip id={`${id}-tooltip`} title={monthLabel(months[index])} analyticsBucket={months[index]} analyticsGroup={profile.id} x={x(index) / plotWidth * 100} preferTop rows={selectedLines.map(line => ({ key: line.key, label: line.name, value: line.plays[index], color: soundtrackColor(series.indexOf(line)), entity: entity(line) }))} notice={hasMissingMusicHistory(months[index]) ? <MusicHistoryGapNotice /> : undefined} />}
      </div>
      <ScrollView axis="y" className="music-soundtrack-legend artist-soundtrack-legend" aria-label={`Recorded ${metric}`}>
        {series.map((line, rank) => <button type="button" key={line.key} className="artist-series-label" aria-pressed={pinned === line.key} data-analytics-hover="music" data-analytics-item-type={metric === "tracks" ? "track" : "album"} data-analytics-item-name={line.name} data-analytics-item-artists={line.artists.join(", ")} data-analytics-item-rank={rank + 1} data-analytics-item-slot="legend" onClick={event => {
          const next = pinned === line.key ? null : line.key; setPinned(next);
          if (next) {
            const bucket = Math.max(0, line.plays.findLastIndex(plays => plays > 0));
            setSelection({ index: bucket, keys: [line.key], method: event.detail === 0 ? "keyboard" : "click" });
            trackEvent("music_drilldown", { ...analyticsContext(event.currentTarget), chart: "artist_soundtrack", metric, period: "all", bucket: months[bucket], method: event.detail === 0 ? "keyboard" : "click" });
          } else dismiss();
        }}><span className="music-series-dot" style={{ background: soundtrackColor(rank) }} /><span className="truncate">{line.name}</span><span className="tabular-nums text-muted">{number(line.plays.reduce((sum, plays) => sum + plays, 0))}</span></button>)}
      </ScrollView>
      <div className="sr-only"><table><caption>Monthly {metric} leaders</caption><thead><tr><th>Month</th><th>Most-played recordings</th></tr></thead><tbody>{months.map((month, i) => <tr key={month}><th>{monthLabel(month)}</th><td>{leaders(i).filter(line => line.plays[i] > 0).map(line => `${line.name}: ${line.plays[i]}`).join("; ") || "No recorded plays"}</td></tr>)}</tbody></table></div>
    </> : <p className="artist-note py-12">No {metric === "albums" ? "album metadata" : "recorded tracks"} for this view yet.</p>}
  </section>;
}
