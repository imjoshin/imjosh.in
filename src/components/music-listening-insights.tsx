"use client";

import { ScrollView } from "./scroll-view";
import { useId, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import type { MusicDataset, MusicInsightBucket, MusicInsightTrack } from "@/lib/music/types";
import { musicLinePath, nearestChartIndex, type MusicChartPoint } from "@/lib/music/chart-interaction";
import { hasMissingMusicHistory, musicHistoryGap } from "@/lib/music/history-gap";
import { trackEvent } from "@/lib/analytics";
import { MusicChartTooltip } from "./music-chart-tooltip";
import { isMusicCardTarget, MusicArtists, MusicLink } from "./music-entity-link";
import { MusicHistoryGapBand, MusicHistoryGapNotice } from "./music-history-gap";
import { useMusicLineMotion } from "./music-motion";
import { useMusicChartInteraction } from "./use-music-chart-interaction";
import "./music-listening-insights.css";

const number = (value: number) => new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(value);
const percent = (value: number, total: number) => `${number(total ? value / total * 100 : 0)}%`;
const mixLabels = ["Top 20 tracks", "Familiar · 3+ prior", "New · 0–2 prior"];
const memoryLabels = ["Under 1 year", "1–3 years", "3–5 years", "5+ years"];
const mixColors = ["var(--music-insight-gold)", "var(--music-insight-teal)", "var(--acc)"];
const memoryColors = ["var(--acc)", "var(--music-insight-teal)", "var(--music-insight-gold)", "var(--music-insight-rose)"];
const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
type Method = "hover" | "keyboard" | "touch" | "click";
const inputMethod = (event: PointerEvent): Method => event.pointerType === "touch" ? "touch" : event.type === "pointerdown" ? "click" : "hover";
const hourLabel = (hour: number) => `${hour % 12 || 12} ${hour < 12 ? "AM" : "PM"}`;
const rate = (value: number) => value > 0 && value < .01 ? "<0.01" : new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(value);
const time = (key: string) => Date.parse(`${key}${key.length === 4 ? "-01-01" : key.length === 7 ? "-01" : ""}T12:00:00Z`);
const empty = (data: MusicDataset) => data.stats.insights ? "No recorded plays in this period." : "This view is waiting for the next history update.";

function Legend({ labels, colors }: { labels: string[]; colors: string[] }) {
  return <ul className="music-insight-legend">{labels.map((label, i) => <li key={label}><span className="music-series-dot" style={{ background: colors[i] }} />{label}</li>)}</ul>;
}

function Layer({ upper, lower, color }: { upper: MusicChartPoint[]; lower: MusicChartPoint[]; color: string }) {
  const gradientId = useId();
  const a = useMusicLineMotion(upper, 204), b = useMusicLineMotion(lower, 204);
  if (!a.length || !b.length) return null;
  const line = musicLinePath(a);
  // Even-odd filling leaves only the band between the two curved boundaries.
  const path = `${line} L ${a.at(-1)!.x},204 L ${a[0].x},204 Z ${musicLinePath(b)} L ${b.at(-1)!.x},204 L ${b[0].x},204 Z`;
  return <g aria-hidden="true">
    <defs><linearGradient id={gradientId} gradientUnits="userSpaceOnUse" x1="0" y1={Math.min(...a.map(point => point.y))} x2="0" y2={Math.max(...b.map(point => point.y))}><stop stopColor={color} stopOpacity=".35" /><stop offset="1" stopColor={color} stopOpacity=".02" /></linearGradient></defs>
    <path d={path} fill={`url(#${gradientId})`} fillRule="evenodd" />
    <path d={line} fill="none" stroke={color} strokeWidth="1.25" strokeOpacity=".85" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
  </g>;
}

function ShareLayers({ data, kind }: { data: MusicDataset; kind: "mix" | "memory" }) {
  const [selection, setSelection] = useState<{ key: string; period: string; method: Method } | null>(null);
  const id = useId(), helpId = useId();
  const buckets = data.stats.insights?.buckets || [], labels = kind === "mix" ? mixLabels : memoryLabels, colors = kind === "mix" ? mixColors : memoryColors;
  const active = selection?.period === data.period ? buckets.findIndex(bucket => bucket.key === selection.key) : -1;
  const selected = buckets[active];
  const choose = (index: number, method: Method) => { if (buckets[index]) setSelection(old => old?.key === buckets[index].key && old.period === data.period && old.method === method ? old : { key: buckets[index].key, period: data.period, method }); };
  const dismiss = () => setSelection(null);
  const interaction = useMusicChartInteraction<SVGSVGElement>(!!selected, dismiss, event => {
    const bounds = event.currentTarget.getBoundingClientRect();
    choose(nearestChartIndex(((event.clientX - bounds.left) / bounds.width * 600 - 44) / 540, buckets.length), inputMethod(event));
  });
  const x = (index: number) => buckets.length === 1 ? 314 : 44 + index / Math.max(1, buckets.length - 1) * 540;
  const values = (bucket: MusicInsightBucket) => bucket[kind];
  const boundary = (level: number) => {
    const points = buckets.map((bucket, i) => {
      const layers = kind === "mix" ? [...values(bucket)].reverse() : values(bucket);
      return { t: time(bucket.key), x: x(i), y: 204 - (bucket.plays ? layers.slice(0, level).reduce((sum, n) => sum + n, 0) / bucket.plays : 0) * 180 };
    });
    return points.length === 1 ? [{ ...points[0], t: points[0].t - 1, x: 44 }, { ...points[0], t: points[0].t + 1, x: 584 }] : points;
  };
  const gap = musicHistoryGap(buckets.map(bucket => bucket.key));
  function key(event: KeyboardEvent<HTMLDivElement>) {
    const current = active < 0 ? buckets.length - 1 : active;
    const next = event.key === "ArrowLeft" ? Math.max(0, current - 1) : event.key === "ArrowRight" ? Math.min(buckets.length - 1, current + 1) : event.key === "Home" ? 0 : event.key === "End" ? buckets.length - 1 : event.key === "Escape" ? null : undefined;
    if (next !== undefined) { event.preventDefault(); if (next === null) dismiss(); else choose(next, "keyboard"); }
  }
  return <>
    <Legend labels={labels} colors={colors} />
    {buckets.length ? <>
    <div ref={interaction.ref} className="music-chart-surface music-share-surface" tabIndex={0} role="group" aria-label={kind === "mix" ? "New and familiar listening shares" : "Listening shares by time since first recorded"} aria-describedby={`${helpId}${selected ? ` ${id}` : ""}`} data-analytics-method={selected ? selection?.method : undefined} onKeyDown={key} onFocus={event => { if (event.target === event.currentTarget && event.currentTarget.matches(":focus-visible")) choose(buckets.length - 1, "keyboard"); }} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) dismiss(); }} onPointerLeave={event => { if (event.pointerType !== "touch" && !event.currentTarget.contains(document.activeElement)) dismiss(); }}>
      <p id={helpId} className="sr-only">Use Left and Right to explore dates, Home and End to jump, and Escape to dismiss details.</p>
      <svg viewBox="0 0 600 238" preserveAspectRatio="none" role="img" aria-label="Share of recorded plays by date, with each nonempty date totaling 100 percent" onPointerMove={interaction.onPointerMove} onPointerDown={interaction.onPointerDown} onPointerUp={interaction.onPointerUp} onPointerCancel={interaction.onPointerCancel}>
        <MusicHistoryGapBand range={gap} left={44} right={584} top={24} bottom={204} active={!!selected && hasMissingMusicHistory(selected.key)} />
        {labels.map((label, i) => <Layer key={label} lower={boundary(i)} upper={boundary(i + 1)} color={colors[kind === "mix" ? labels.length - i - 1 : i]} />)}
        <g aria-hidden="true">{[0, 25, 50, 75, 100].map(n => <g key={n}><line x1="44" x2="584" y1={204 - n * 1.8} y2={204 - n * 1.8} stroke="var(--line)" strokeDasharray={n ? "3 6" : undefined} /><text x="35" y={208 - n * 1.8} textAnchor="end">{n}%</text></g>)}
        {buckets.filter((_, i) => i % Math.max(1, Math.ceil(buckets.length / 4)) === 0 || i === buckets.length - 1).map(bucket => { const index = buckets.indexOf(bucket); return <text key={bucket.key} x={x(index)} y="230" textAnchor={index === 0 ? "start" : index === buckets.length - 1 ? "end" : "middle"}>{data.stats.insights?.granularity === "year" ? bucket.key : bucket.label.replace(/,? \d{4}$/, "")}</text>; })}
        {selected && <line x1={x(active)} x2={x(active)} y1="24" y2="204" stroke="var(--acc)" strokeDasharray="3 5" />}</g>
      </svg>
      {selected && <MusicChartTooltip id={id} analyticsBucket={selected.key} title={selected.label} x={x(active) / 6} preferTop rows={labels.map((label, i) => ({ key: label, label, value: values(selected)[i], color: colors[i], formattedValue: `${number(values(selected)[i])} · ${percent(values(selected)[i], selected.plays)}` }))} secondary={`${number(selected.plays)} recorded plays${selected.plays ? "." : "; no share to compare."}`} notice={hasMissingMusicHistory(selected.key) ? <MusicHistoryGapNotice /> : undefined} />}
    </div>
    <div className="sr-only"><table><caption>Recorded plays by date and listening group</caption><thead><tr><th>Date</th>{labels.map(label => <th key={label}>{label}</th>)}</tr></thead><tbody>{buckets.map(bucket => <tr key={bucket.key}><th>{bucket.label}</th>{values(bucket).map((n, i) => <td key={i}>{n}</td>)}</tr>)}</tbody></table></div>
    </> : <p className="music-insight-empty">{empty(data)}</p>}
  </>;
}

export function MusicBalanceChart({ data }: { data: MusicDataset }) {
  const tracks = data.stats.insights?.topTracks || [];
  return <figure className="music-history-chart music-insight-chart panel rounded-[24px] p-5 sm:p-7" data-analytics-section="balance_shifts" data-analytics-chart="balance_shifts" data-analytics-metric="play_share" data-analytics-period={data.period}>
    <figcaption><h2 className="font-display text-[36px] leading-none">The balance <em className="text-accent">shifts.</em></h2><p className="music-insight-description">Your period’s top 20 tracks, other familiar tracks, and something new. Each play belongs to one group.</p></figcaption>
    <ShareLayers data={data} kind="mix" />
    <p className="music-insight-note">New means 0–2 earlier recorded plays; familiar means 3+. Your top 20 take priority. Prior counts include earlier years.</p>
    {tracks.length > 0 && <details key={data.period} className="music-insight-tracks"><summary onClick={event => { if (!event.currentTarget.parentElement?.hasAttribute("open")) trackEvent("music_drilldown", { chart: "balance_shifts", metric: "play_share", period: data.period, bucket: "top_20", item_name: "Top 20 tracks" }); }}>The top 20 tracks in this period</summary><ScrollView axis="y" className="music-insight-track-scroll" role="region" tabIndex={0} aria-label="Period top tracks"><ol>{tracks.map((track, i) => <li key={track.key} data-analytics-item-rank={i + 1} data-analytics-item-group="top_20"><span className="text-muted tabular-nums">{i + 1}</span><div><MusicLink entity={{ kind: "track", name: track.name, artists: track.artists }}>{track.name}</MusicLink><p className="text-[12px] text-muted"><MusicArtists names={track.artists} /></p></div><span className="text-muted tabular-nums">{number(track.plays)}</span></li>)}</ol></ScrollView></details>}
  </figure>;
}

export function MusicMemoryChart({ data }: { data: MusicDataset }) {
  return <figure className="music-history-chart music-insight-chart panel rounded-[24px] p-5 sm:p-7" data-analytics-section="listening_memory" data-analytics-chart="listening_memory" data-analytics-metric="recorded_track_age" data-analytics-period={data.period}>
    <figcaption><h2 className="font-display text-[36px] leading-none">New layers, <em className="text-accent">old favorites.</em></h2><p className="music-insight-description">How far back does the listening reach? The mix of newer discoveries and tracks with a longer history.</p></figcaption>
    <ShareLayers data={data} kind="memory" />
    <p className="music-insight-note">Age starts at a track’s first recorded month, not its release or first-ever listen. A track can move between layers. Archive gaps can make a favorite look newer.</p>
  </figure>;
}

export function MusicWeeklyRhythm({ data }: { data: MusicDataset }) {
  const [selection, setSelection] = useState<{ index: number; period: string; method: Method } | null>(null);
  const id = useId(), helpId = useId();
  const week = data.stats.insights?.week, denominators = data.stats.listeningTime?.weekdayDays || [];
  const values = Array.from({ length: 168 }, (_, i) => denominators[Math.floor(i / 24)] ? (week?.[Math.floor(i / 24)][i % 24] || 0) / denominators[Math.floor(i / 24)] : 0);
  const active = selection?.period === data.period ? selection.index : null, peak = Math.max(...values, 0);
  const choose = (index: number, method: Method) => setSelection(old => old?.index === index && old.period === data.period && old.method === method ? old : { index, method, period: data.period });
  const dismiss = () => setSelection(null);
  const interaction = useMusicChartInteraction<HTMLDivElement>(active !== null, dismiss, event => {
    const cell = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-week-cell]") : null;
    if (cell) choose(Number(cell.dataset.weekCell), inputMethod(event));
  });
  function key(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const next = event.key === "ArrowLeft" ? (index + 167) % 168 : event.key === "ArrowRight" ? (index + 1) % 168 : event.key === "ArrowUp" ? (index + 144) % 168 : event.key === "ArrowDown" ? (index + 24) % 168 : event.key === "Home" ? Math.floor(index / 24) * 24 : event.key === "End" ? Math.floor(index / 24) * 24 + 23 : event.key === "Escape" ? null : undefined;
    if (next === undefined) return;
    event.preventDefault();
    if (next === null) dismiss(); else { interaction.ref.current?.querySelector<HTMLButtonElement>(`[data-week-cell="${next}"]`)?.focus(); choose(next, "keyboard"); }
  }
  const day = active === null ? 0 : Math.floor(active / 24), hour = (active ?? 0) % 24;
  return <figure className="music-history-chart music-insight-chart panel rounded-[24px] p-5 sm:p-7" data-analytics-section="weekly_rhythm" data-analytics-chart="weekly_rhythm" data-analytics-metric="average_plays" data-analytics-period={data.period}>
    <figcaption className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="font-display text-[36px] leading-none">A week in <em className="text-accent">little squares.</em></h2><p className="music-insight-description">Average recorded plays in each Eastern hour, per occurrence of that weekday.</p></div><div className="music-week-scale" aria-hidden="true"><span>Quiet</span>{[0, .25, .5, .75, 1].map(n => <i key={n} style={{ opacity: .08 + n * .85 }} />)}<span>Busy</span></div></figcaption>
    {week && data.stats.plays ? <div ref={interaction.ref} className="music-chart-surface music-week-surface mt-6" role="group" aria-label="Recorded plays by weekday and hour" aria-describedby={helpId} data-analytics-method={active !== null ? selection?.method : undefined} onKeyDown={event => { if (event.key === "Escape") dismiss(); }} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) dismiss(); }} onPointerMove={interaction.onPointerMove} onPointerDown={interaction.onPointerDown} onPointerUp={interaction.onPointerUp} onPointerCancel={interaction.onPointerCancel} onPointerLeave={event => { if (event.pointerType !== "touch" && !event.currentTarget.contains(document.activeElement)) dismiss(); }}>
      <p id={helpId} className="sr-only">Use the arrow keys to move through days and hours, Home and End for the start or end of a day, and Escape to dismiss details. On smaller screens the grid scrolls horizontally.</p>
      <div className="music-week-layout">
        <div className="music-week-labels" aria-hidden="true"><span />{days.map(name => <span className="music-week-day" key={name}>{name.slice(0, 3)}</span>)}</div>
        <ScrollView axis="x" role="region" aria-label="Weekday and hour grid" tabIndex={0} className="music-week-scroll"><div className="music-week-grid">{Array.from({ length: 24 }, (_, i) => <span className="music-week-hour" key={`hour:${i}`} aria-hidden="true">{i % 3 === 0 ? hourLabel(i) : ""}</span>)}{days.flatMap((name, d) => Array.from({ length: 24 }, (_, h) => { const i = d * 24 + h; return <button type="button" key={i} data-week-cell={i} className="music-week-cell" style={{ "--cell-opacity": .08 + (peak ? values[i] / peak : 0) * .85 } as CSSProperties} data-active={active === i || undefined} tabIndex={i === (active ?? 0) ? 0 : -1} aria-label={`${name}, ${hourLabel(h)}: ${rate(values[i])} recorded plays on average`} aria-describedby={active === i ? id : undefined} onFocus={event => { if (event.currentTarget.matches(":focus-visible")) choose(i, "keyboard"); }} onClick={event => { if (event.detail === 0) choose(i, "keyboard"); }} onKeyDown={event => key(event, i)} />; }))}</div></ScrollView>
      </div>
      {active !== null && <MusicChartTooltip id={id} analyticsBucket={`${days[day]}:${String(hour).padStart(2, "0")}`} title={`${days[day]} · ${hourLabel(hour)}`} x={50} preferTop rows={[{ key: "average", label: "Average recorded plays", value: values[active], formattedValue: rate(values[active]) }, { key: "total", label: "Recorded plays", value: week[day][hour] }]} secondary={`${number(denominators[day])} calendar ${days[day]}s, including quiet dates. Eastern Time.`} />}
    </div> : <p className="music-insight-empty">{empty(data)}</p>}
    <p className="music-insight-note">These are recorded play counts. The neighboring weekday and hourly charts show measured listening time.</p>
  </figure>;
}

export interface MusicConcentrationRow { key: string; name: string; label?: string; dividerBefore?: boolean; rank?: number; plays: number; tracks: MusicInsightTrack[]; kind?: "artist" | "album"; artists?: string[]; url?: string | null; image?: string | null }
export function MusicArtistConcentration({ data, rows, heading, description, chart = "artist_concentration", group, className = "" }: { data: MusicDataset; rows?: MusicConcentrationRow[]; heading?: ReactNode; description?: string; chart?: string; group?: string; className?: string }) {
  const [selection, setSelection] = useState<{ artist: number; part: number; period: string; method: Method } | null>(null);
  const anchor = useRef<HTMLElement | null>(null);
  const id = useId(), artists: MusicConcentrationRow[] = rows || data.stats.insights?.artists || [], labels = ["Most-played song", "Next four songs", "Remaining catalog"], colors = ["var(--acc)", "var(--music-insight-teal)", "var(--music-insight-neutral)"];
  const active = selection?.period === data.period && artists[selection.artist] ? selection : null;
  const artist = active ? artists[active.artist] : null;
  const partTracks = (tracks: MusicInsightTrack[], part: number) => part === 0 ? tracks.slice(0, 1) : part === 1 ? tracks.slice(1, 5) : tracks.slice(5);
  const selectedTracks = artist && active ? partTracks(artist.tracks, active.part) : [];
  const choose = (artist: number, part: number, method: Method, target: HTMLElement) => { anchor.current = target; setSelection(old => old?.artist === artist && old.part === part && old.period === data.period && old.method === method ? old : { artist, part, method, period: data.period }); };
  const dismiss = () => setSelection(null);
  const interaction = useMusicChartInteraction<HTMLDivElement>(!!active, dismiss, event => {
    const part = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-depth-artist]") : null;
    if (part) choose(Number(part.dataset.depthArtist), Number(part.dataset.depthPart), inputMethod(event), part);
  });
  function key(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      if (active) interaction.ref.current?.querySelector<HTMLButtonElement>(`[data-depth-artist="${active.artist}"][data-depth-part="${active.part}"]`)?.focus({ preventScroll: true });
      dismiss(); return;
    }
    if (!(event.target instanceof HTMLButtonElement) || !event.target.hasAttribute("data-depth-artist")) return;
    const buttons = [...interaction.ref.current!.querySelectorAll<HTMLButtonElement>("button[data-depth-artist]:not(:disabled)")], index = buttons.indexOf(event.target);
    const next = event.key === "ArrowLeft" || event.key === "ArrowUp" ? (index + buttons.length - 1) % buttons.length : event.key === "ArrowRight" || event.key === "ArrowDown" ? (index + 1) % buttons.length : event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1 : undefined;
    if (next !== undefined) { event.preventDefault(); const button = buttons[next]; button?.focus(); if (button) choose(Number(button.dataset.depthArtist), Number(button.dataset.depthPart), "keyboard", button); }
  }
  const tooltip = artist && active ? <MusicChartTooltip id={id} anchor={anchor} analyticsBucket={`${artist.key}:${active.part}`} analyticsGroup={`${group ? group + ":" : ""}${["top_song", "next_four", "other_tracks"][active.part]}`} title={artist.label || artist.name} x={50} rows={selectedTracks.map(track => ({ key: track.key, label: track.name, value: track.plays, entity: { kind: "track", name: track.name, artists: track.artists } }))} rowLimit={selectedTracks.length} maxHeight={360} scrollable secondary={`${labels[active.part]} · ${number(selectedTracks.length)} ${selectedTracks.length === 1 ? "track" : "tracks"}. Scroll to explore; Escape to close.`} onCardClose={dismiss} /> : null;
  return <figure className={`music-history-chart music-insight-chart panel rounded-[24px] p-5 sm:p-7 ${className}`} data-analytics-section={chart} data-analytics-chart={chart} data-analytics-item-group={group} data-analytics-metric="track_share" data-analytics-period={data.period}>
    <figcaption><h2 className="font-display text-[36px] leading-none">{heading || <>One song or <em className="text-accent">everything?</em></>}</h2><p className="music-insight-description">{description || "The eight most-played artists in this period. Does one song do the heavy lifting, or does the whole catalog get a turn?"}</p></figcaption>
    <Legend labels={labels} colors={colors} />
    {artists.length ? <div ref={interaction.ref} className="music-chart-surface music-depth-surface" role="group" aria-label={`${rows?.some(row => row.kind === "album") ? rows[0]?.kind === "album" ? "Album" : "Artist and album" : "Artist"} listening shares by track group`} data-analytics-method={active?.method} data-inspecting={!!active || undefined} onKeyDown={key} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget) && !isMusicCardTarget(event.relatedTarget)) dismiss(); }} onPointerMove={interaction.onPointerMove} onPointerDown={interaction.onPointerDown} onPointerUp={interaction.onPointerUp} onPointerCancel={interaction.onPointerCancel} onPointerLeave={event => { if (event.pointerType !== "touch" && !event.currentTarget.contains(document.activeElement) && !isMusicCardTarget(event.relatedTarget)) dismiss(); }}>
      <ScrollView axis="y" className="music-depth-scroll" role="region" aria-label="Listening shares" tabIndex={0}><ol className="music-depth-rows">{artists.map((artist, index) => <li className="relative" key={artist.key} data-divider-before={artist.dividerBefore || undefined} data-analytics-item-rank={artist.rank ?? index + 1}><div className="music-depth-label"><MusicLink entity={{ kind: artist.kind || "artist", name: artist.name, artists: artist.artists, url: artist.url, image: artist.image }} className="music-depth-name">{artist.label || artist.name}</MusicLink><span>{number(artist.plays)} plays · {number(artist.tracks.length)} {artist.tracks.length === 1 ? "track" : "tracks"}</span></div><div className="music-depth-bar">{labels.map((label, part) => { const tracks = partTracks(artist.tracks, part), plays = tracks.reduce((sum, track) => sum + track.plays, 0); return <button key={label} type="button" data-depth-artist={index} data-depth-part={part} data-active={active?.artist === index && active.part === part || undefined} disabled={!plays} tabIndex={index === (active?.artist ?? 0) && part === (active?.part ?? 0) ? 0 : -1} aria-label={`${artist.label || artist.name}, ${label}: ${number(plays)} plays, ${percent(plays, artist.plays)}`} aria-describedby={active?.artist === index && active.part === part ? id : undefined} onFocus={event => { if (event.currentTarget.matches(":focus-visible")) choose(index, part, "keyboard", event.currentTarget); }} onClick={event => { if (event.detail === 0) choose(index, part, "keyboard", event.currentTarget); }} style={{ width: `${plays / artist.plays * 100}%`, "--depth-color": colors[part] } as CSSProperties}><span /></button>; })}</div></li>)}</ol></ScrollView>{tooltip}
    </div> : <p className="music-insight-empty">{empty(data)}</p>}
    <p className="music-insight-note">Each bar totals 100% of {rows?.some(row => row.kind === "album") ? "the recorded plays for that artist or album" : "that artist’s recorded plays"}. Inspect a segment for its songs.</p>
  </figure>;
}
