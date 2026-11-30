"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { MusicBinge, MusicBingeDataset } from "@/lib/music/types";
import { spotifyImage } from "@/lib/music/entity-links";
import { musicPlaceholderStyle } from "@/lib/music/placeholder";
import { trackEvent } from "@/lib/analytics";
import { MusicArtists, MusicLink } from "./music-entity-link";
import { MusicChartTooltip } from "./music-chart-tooltip";
import { musicLinePath, nearestChartIndex } from "@/lib/music/chart-interaction";
import { hasMissingMusicHistory, musicHistoryGap } from "@/lib/music/history-gap";
import { MusicHistoryGapBand, MusicHistoryGapNotice } from "./music-history-gap";
import { useMusicLineMotion } from "./music-motion";
import { useMusicChartInteraction } from "./use-music-chart-interaction";
import "./music-binges.css";

const label = (date: string) => new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(`${date}T12:00:00Z`));
/** Select once per browser visit; no randomness during server rendering or refresh polling. */
export function selectFeaturedBinges(tracks: MusicBinge[], timestamp: number): MusicBinge[] {
  let state = (Math.floor(timestamp) >>> 0) || 1;
  const random = () => { state ^= state << 13; state ^= state >>> 17; state ^= state << 5; return (state >>> 0) / 4294967296; };
  const pool = [...new Map(tracks.map(track => [track.key, track])).values()];
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  return pool.slice(0, 3);
}

export function BingeChart({ item, artistPage = false }: { item: MusicBinge; artistPage?: boolean }) {
  const id = useId().replaceAll(":", ""), tooltipId = `${id}-tooltip`, helpId = `${id}-help`;
  const [active, setActive] = useState<number | null>(null);
  const [method, setMethod] = useState<"hover" | "keyboard" | "touch" | "click">("hover");
  const buckets = item.buckets, low = Math.min(0, ...buckets.map(bucket => bucket.score)), high = Math.max(1, ...buckets.map(bucket => bucket.score));
  const minimum = Math.floor(low / 5) * 5, maximum = Math.max(5, Math.ceil(high / 5) * 5), extent = maximum - minimum;
  const y = (value: number) => 166 - (value - minimum) / extent * 142;
  const x = (index: number) => buckets.length === 1 ? 300 : 12 + index / (buckets.length - 1) * 576;
  const points = useMusicLineMotion(buckets.map((bucket, i) => ({ t: Date.parse(`${bucket.start}T12:00:00Z`), x: x(i), y: y(bucket.score) })), y(0));
  const line = musicLinePath(points), selected = active === null ? null : buckets[active], point = active === null ? null : points[active];
  const peakIndex = buckets.findIndex(bucket => bucket.start === item.bingeStart), peak = points[peakIndex], gap = musicHistoryGap(buckets.map(bucket => bucket.start), "cells");
  function inspect(event: PointerEvent<SVGSVGElement>) {
    const box = event.currentTarget.getBoundingClientRect(), position = ((event.clientX - box.left) / box.width * 600 - 12) / 576;
    setMethod(event.pointerType === "touch" ? "touch" : event.buttons ? "click" : "hover");
    setActive(nearestChartIndex(position, buckets.length));
  }
  const interaction = useMusicChartInteraction<SVGSVGElement>(active !== null, () => setActive(null), inspect);
  function keyboard(event: KeyboardEvent<HTMLDivElement>) {
    const current = active ?? Math.max(0, peakIndex);
    const next = event.key === "ArrowLeft" ? Math.max(0, current - 1) : event.key === "ArrowRight" ? Math.min(buckets.length - 1, current + 1) : event.key === "Home" ? 0 : event.key === "End" ? buckets.length - 1 : event.key === "Escape" ? null : undefined;
    if (next !== undefined) { event.preventDefault(); setMethod("keyboard"); setActive(next); }
  }
  return <figure className="music-binge-chart panel" data-analytics-chart={artistPage ? "artist_binge_score" : "binge_score"} data-analytics-metric="binge_score" data-analytics-item-group={item.key} data-analytics-item-type="track" data-analytics-item-name={item.name} data-analytics-item-artists={item.artists.join(", ")} data-analytics-method={method}>
    {artistPage ? <figcaption className="music-binge-peak artist-binge-overlay"><span>BINGE SCORE</span><strong>{item.bingeScore}</strong><small>{label(item.bingeStart)}</small></figcaption> : <figcaption className="music-binge-chart-heading"><div><p className="music-label">The listening story</p><h3 className="font-display">{item.name} <em className="text-accent">over time.</em></h3><p>30-day scores</p></div><div className="music-binge-peak"><span>BINGE SCORE</span><strong>{item.bingeScore}</strong><small>{label(item.bingeStart)}</small></div></figcaption>}
    <div className="music-binge-plot"><div className="music-binge-axis" aria-hidden="true">{[maximum, 0, ...(minimum < 0 ? [minimum] : [])].map(value => <span key={value} style={{ top: `${y(value) / 190 * 100}%` }}>{value}</span>)}</div>
      <div ref={interaction.ref} className="music-chart-surface music-binge-surface" role="group" tabIndex={0} aria-label={`${item.name} binge scores over time`} aria-describedby={`${helpId}${selected ? ` ${tooltipId}` : ""}`} onKeyDown={keyboard} onBlur={() => setActive(null)} onPointerLeave={event => { if (event.pointerType !== "touch" && document.activeElement !== event.currentTarget) setActive(null); }}>
        <p id={helpId} className="sr-only">Use Left and Right to explore 30-day periods, Home and End to jump, and Escape to dismiss details. {artistPage && "The dashed line marks the binge."}</p>
        <svg viewBox="0 0 600 190" preserveAspectRatio="none" className="music-binge-svg" role="img" aria-label={`${item.name}, 30-day listening scores from ${buckets[0]?.start} to ${buckets.at(-1)?.start}.`} onPointerMove={interaction.onPointerMove} onPointerDown={interaction.onPointerDown} onPointerUp={interaction.onPointerUp} onPointerCancel={interaction.onPointerCancel}>
          <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop stopColor="var(--acc)" stopOpacity=".28" /><stop offset="1" stopColor="var(--acc)" stopOpacity="0" /></linearGradient></defs>
          <MusicHistoryGapBand range={gap} left={12} right={588} top={12} bottom={176} active={!!selected && hasMissingMusicHistory(selected.start)} />
          <g aria-hidden="true"><line x1="12" x2="588" y1={y(maximum)} y2={y(maximum)} stroke="var(--line)" strokeDasharray="3 6"/><line x1="12" x2="588" y1={y(0)} y2={y(0)} stroke="var(--line)"/>{minimum < 0 && <line x1="12" x2="588" y1={y(minimum)} y2={y(minimum)} stroke="var(--line)" strokeDasharray="3 6"/>}</g>
          {line && <><path d={`${line} L ${points.at(-1)!.x},${y(0)} L ${points[0].x},${y(0)} Z`} fill={`url(#${id})`} /><path d={line} fill="none" stroke="var(--acc)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" /></>}
          {peak && <g aria-hidden="true"><line x1={peak.x} x2={peak.x} y1="12" y2="176" stroke="var(--acc)" strokeDasharray="3 5" opacity=".5" vectorEffect="non-scaling-stroke"/></g>}
          {point && <g aria-hidden="true"><line x1={point.x} x2={point.x} y1="12" y2="176" stroke="var(--acc)" strokeDasharray="3 5" opacity=".6" vectorEffect="non-scaling-stroke"/></g>}
        </svg>
        {peak && <span aria-hidden="true" className="music-binge-dot music-binge-dot-peak" style={{ left: `${peak.x / 6}%`, top: `${peak.y / 1.9}%` }} />}
        {point && <span aria-hidden="true" className="music-binge-dot music-binge-dot-active" style={{ left: `${point.x / 6}%`, top: `${point.y / 1.9}%` }} />}
        {selected && point && <MusicChartTooltip id={tooltipId} title={`${label(selected.start)} · 30 days`} x={point.x / 6} preferTop analyticsBucket={selected.start} analyticsGroup={item.key} rows={[{ key: "score", label: "Binge score", value: selected.score, formattedValue: `${selected.score} points` }, { key: "plays", label: "Recorded starts", value: selected.plays }, { key: "skips", label: "Forward skips under 45 seconds", value: selected.skips }]} notice={hasMissingMusicHistory(selected.start) ? <MusicHistoryGapNotice /> : undefined} />}
      </div>
      <div className="music-binge-dates"><span>{buckets[0] ? label(buckets[0].start) : ""}</span><span>{buckets.length > 1 ? label(buckets.at(-1)!.start) : ""}</span></div>
    </div>
    {!artistPage && <p className="music-binge-note"><span aria-hidden="true" /> Dashed line marks the binge.</p>}
  </figure>;
}
export function BingeInfo({ artistPage = false }: { artistPage?: boolean }) {
  const info = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const outside = (event: globalThis.PointerEvent) => { if (info.current?.open && event.target instanceof Node && !info.current.contains(event.target)) info.current.open = false; };
    const escape = (event: globalThis.KeyboardEvent) => { if (event.key === "Escape" && info.current?.open) { info.current.open = false; info.current.querySelector<HTMLElement>("summary")?.focus(); } };
    document.addEventListener("pointerdown", outside); document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape); };
  }, []);
  return <details ref={info} className="music-binge-info"><summary aria-label="How featured binges are chosen" onClick={event => { if (!event.currentTarget.parentElement?.hasAttribute("open")) trackEvent("music_drilldown", { section: artistPage ? "artist_binges" : "featured_binges", chart: artistPage ? "artist_binge_score" : "binge_score", period: "all", item_name: "How featured binges are chosen" }); }}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v.01" strokeLinecap="round"/></svg></summary><div><strong>How these are chosen</strong><p>{artistPage ? "Up to three songs with the highest binge scores are shown. " : "Three different songs are chosen when you visit. "}A binge earns more than 20 points in 30 days, with fewer than 20% early skips, followed by fewer than 10 points in 60 days. A non-skipped start earns one point; a forward skip in under 45 seconds costs 1.5 points. Songs are excluded if a separate 30-day period scores at least 90% as high, except the immediately preceding period. Songs averaging more than two points per 30-day period after the binge are excluded. Scores use Spotify’s extended history from 2020 onward, which may have gaps and does not update live.</p></div></details>;
}
function BingeCard({ item, rank, selected, chartId, onSelect }: { item: MusicBinge; rank: number; selected: boolean; chartId: string; onSelect: (method: "keyboard" | "click" | "touch") => void }) {
  const pointer = useRef<"click" | "touch">("click");
  const entity = { kind: "track" as const, name: item.name, artists: item.artists, url: item.url, image: item.image };
  return <article className="music-binge-card" data-selected={selected || undefined} data-analytics-item-rank={rank} data-analytics-item-group={item.key}>
    <div className="music-binge-art"><MusicLink entity={entity} analyticsSlot="cover" className="music-binge-cover"><span className="music-cover block aspect-square w-full rounded-[14px]" style={musicPlaceholderStyle(item.name)}>{spotifyImage(item.image) ? <img src={spotifyImage(item.image)} width="180" height="180" loading="lazy" alt="" /> : <span aria-hidden="true">♫</span>}</span></MusicLink>
      <button type="button" className="music-binge-toggle" aria-label={`${selected ? "Close" : "Show"} binge chart for ${item.name}`} aria-expanded={selected} aria-controls={chartId} onPointerDown={event => { pointer.current = event.pointerType === "touch" ? "touch" : "click"; }} onClick={event => onSelect(event.detail === 0 ? "keyboard" : pointer.current)}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 19V6m5 13v-7m5 7V4m5 15v-9" /></svg></button></div>
    <div className="music-binge-meta"><div className="min-w-0 flex-1"><h3 className="truncate text-[14px] font-medium"><MusicLink entity={entity}>{item.name}</MusicLink></h3><p className="mt-1 truncate text-[13px] text-muted"><MusicArtists names={item.artists} /></p>{selected && <p className="music-binge-selected">Viewing chart</p>}</div></div>
  </article>;
}
export function MusicBinges({ data }: { data: MusicBingeDataset | null }) {
  const [seed, setSeed] = useState<number | null>(null);
  const [selected, setSelected] = useState<string | null>(null), [lastSelected, setLastSelected] = useState<string | null>(null);
  const chartId = useId();
  useEffect(() => {
    setSeed(Date.now());
  }, []);
  const tracks = seed === null || !data ? [] : selectFeaturedBinges(data.tracks, seed);
  const current = tracks.find(track => track.key === (selected || lastSelected));
  if (!data?.tracks.length) return null;
  return <section data-analytics-view="featured_binges" data-analytics-period="all" aria-labelledby="music-binges-title">
    <div className="mb-5"><p className="music-label">Songs that had a moment</p><div className="music-binge-heading"><h2 id="music-binges-title" className="mt-2 font-display text-[42px] leading-none">The one-time <em className="text-accent">binge.</em></h2><BingeInfo /></div><p className="mt-3 text-[14px] text-muted">Songs that had one big moment, then fell out of rotation.</p></div>
    {tracks.length ? <><div className="music-binge-grid">{tracks.map((track, i) => <BingeCard key={track.key} item={track} rank={i + 1} chartId={chartId} selected={selected === track.key} onSelect={method => { if (selected === track.key) { setSelected(null); return; } trackEvent("music_drilldown", { section: "featured_binges", chart: "binge_score", metric: "binge_score", period: "all", item_type: "track", item_name: track.name, item_artists: track.artists.join(", "), item_rank: i + 1, item_group: track.key, method }); setLastSelected(track.key); setSelected(track.key); }} />)}</div><div id={chartId} className="music-binge-reveal" data-open={!!selected || undefined} inert={!selected || undefined} aria-hidden={!selected || undefined}><div>{current && <div data-analytics-item-rank={tracks.findIndex(track => track.key === current.key) + 1}><BingeChart key={current.key} item={current} /></div>}</div></div></> : <><p className="music-binge-pending text-[14px] text-muted">Finding a few favorites from the archive.</p><noscript><style>{".music-binge-pending{display:none}"}</style><p className="text-[14px] text-muted">Enable JavaScript to choose three songs from the archive.</p></noscript></>}
  </section>;
}
