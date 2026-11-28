"use client";

import { useId, useLayoutEffect, useMemo, useState, type KeyboardEvent } from "react";
import { artistObsessions, artistYearFavorites } from "@/lib/music/artist-insights";
import { hasMissingMusicHistory } from "@/lib/music/history-gap";
import { musicPlaceholderStyle } from "@/lib/music/placeholder";
import { spotifyImage } from "@/lib/music/entity-links";
import { analyticsContext } from "@/lib/analytics-context";
import { trackEvent } from "@/lib/analytics";
import type { MusicArtistProfile, MusicArtistRecording } from "@/lib/music/types";
import { MusicChartTooltip } from "./music-chart-tooltip";
import { ScrollView } from "./scroll-view";
import { isMusicCardTarget, MusicLink } from "./music-entity-link";
import { soundtrackColor } from "./music-soundtrack-chart";
import { useMusicChartInteraction } from "./use-music-chart-interaction";

const number = (value: number) => new Intl.NumberFormat("en-US").format(value);
type Method = "hover" | "keyboard" | "touch" | "click";
function ticks(maximum: number) {
  const magnitude = 10 ** Math.floor(Math.log10(Math.max(1, maximum) / 4));
  const step = Math.max(1, Math.ceil(maximum / 4 / magnitude) * magnitude);
  return Array.from({ length: Math.ceil(maximum / step) + 1 }, (_, index) => index * step);
}

export function MusicArtistObsessions({ profile }: { profile: MusicArtistProfile }) {
  const points = useMemo(() => artistObsessions(profile), [profile]);
  const [selection, setSelection] = useState<{ keys: string[]; method: Method } | null>(null);
  const [album, setAlbum] = useState<string | null>(null);
  const [width, setWidth] = useState(900);
  const id = useId();
  const albums = profile.albums.filter(album => album.tracks >= 5 && points.some(point => point.album?.key === album.key));
  const focusedAlbum = album && albums.some(item => item.key === album) ? album : null;
  const candidates = points.filter(point => !focusedAlbum || (point.album?.key || "unknown") === focusedAlbum);
  const selected = points.filter(point => selection?.keys.includes(point.key));
  const xTicks = ticks(Math.max(2, ...points.map(point => point.activeMonths)));
  const yTicks = ticks(Math.max(2, ...points.map(point => point.plays)));
  const x = (months: number) => 64 + months / xTicks.at(-1)! * (width - 88);
  const y = (plays: number) => 284 - plays / yTicks.at(-1)! * 260;
  const color = (albumKey: string | undefined) => albumKey ? soundtrackColor(profile.albums.findIndex(item => item.key === albumKey)) : "var(--mute)";
  const dismiss = () => setSelection(null);
  const interaction = useMusicChartInteraction<SVGSVGElement>(!!selected.length, dismiss, event => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const px = (event.clientX - bounds.left) / bounds.width * width;
    const py = (event.clientY - bounds.top) / bounds.height * 360;
    const distances = candidates.map(point => ({ key: point.key, distance: Math.hypot(x(point.activeMonths) - px, y(point.plays) - py) }));
    const nearest = Math.min(...distances.map(point => point.distance));
    if (nearest > 16) { dismiss(); return; }
    setSelection({ keys: distances.filter(point => point.distance - nearest < .5).map(point => point.key), method: event.pointerType === "touch" ? "touch" : event.type === "pointerdown" ? "click" : "hover" });
  });
  useLayoutEffect(() => {
    const surface = interaction.ref.current;
    if (!surface) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, Math.round(entry.contentRect.width))));
    observer.observe(surface);
    return () => observer.disconnect();
  }, []);
  function keyboard(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") { event.preventDefault(); dismiss(); interaction.ref.current?.focus({ preventScroll: true }); return; }
    if (event.target !== event.currentTarget) return;
    const ordered = [...candidates].sort((a, b) => a.activeMonths - b.activeMonths || b.plays - a.plays || a.key.localeCompare(b.key));
    const current = ordered.findIndex(point => point.key === selected[0]?.key);
    const next = event.key === "Home" ? 0 : event.key === "End" ? ordered.length - 1 : ["ArrowRight", "ArrowDown"].includes(event.key) ? Math.min(ordered.length - 1, current + 1) : ["ArrowLeft", "ArrowUp"].includes(event.key) ? Math.max(0, current - 1) : undefined;
    if (next !== undefined && ordered[next]) { event.preventDefault(); setSelection({ keys: [ordered[next].key], method: "keyboard" }); }
  }
  const lead = selected[0];
  return <section className="panel artist-chart artist-obsessions" data-analytics-section="artist_obsessions" data-analytics-chart="artist_obsessions" data-analytics-period="all" data-analytics-metric="plays_active_months" data-analytics-item-group={profile.id} data-analytics-method={selection?.method} aria-labelledby={`${id}-heading`}>
    <p className="music-label">A moment or a mainstay</p>
    <h2 id={`${id}-heading`} className="mt-3 font-display text-[clamp(36px,4vw,48px)] leading-none">Obsessions and <em className="text-accent">constants.</em></h2>
    <p className="artist-note mt-4">Each dot is a song. Higher means more plays; farther right means more different months with a listen. Colors follow the album it was played on most.</p>
    <div ref={interaction.ref} className="music-chart-surface mt-6" tabIndex={0} role="group" aria-label="Song plays and active months" aria-describedby={`${id}-help${lead ? ` ${id}-tooltip` : ""}`} onKeyDown={keyboard} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget) && !isMusicCardTarget(event.relatedTarget)) dismiss(); }} onPointerLeave={event => { if (event.pointerType !== "touch" && !event.currentTarget.contains(document.activeElement) && !isMusicCardTarget(event.relatedTarget)) dismiss(); }}>
      <p id={`${id}-help`} className="sr-only">Left and Right explore songs in order of active months. Home and End jump to the first and last. Escape closes details. Select an album below to highlight its songs.</p>
      <svg viewBox={`0 0 ${width} 360`} preserveAspectRatio="none" role="img" aria-label="Songs by total recorded plays and number of active months" onPointerMove={interaction.onPointerMove} onPointerDown={interaction.onPointerDown} onPointerUp={interaction.onPointerUp} onPointerCancel={interaction.onPointerCancel}>
        <g aria-hidden="true">{yTicks.map(value => <g key={value}><line x1="64" x2={width - 24} y1={y(value)} y2={y(value)} stroke="var(--line)" strokeDasharray="3 6" /><text x="54" y={y(value) + 4} textAnchor="end">{number(value)}</text></g>)}
          {xTicks.map(value => <g key={value}><line x1={x(value)} x2={x(value)} y1="24" y2="284" stroke="var(--line)" strokeDasharray="3 6" /><text x={x(value)} y="310" textAnchor="middle">{number(value)}</text></g>)}
          <text x="64" y="14">Recorded plays</text><text x={(width + 40) / 2} y="343" textAnchor="middle">Months with a listen</text>
        </g>
        {points.map(point => <circle key={point.key} data-obsession-key={point.key} cx={x(point.activeMonths)} cy={y(point.plays)} r={selection?.keys.includes(point.key) ? 7 : 4.5} fill={color(point.album?.key)} opacity={focusedAlbum && (point.album?.key || "unknown") !== focusedAlbum || lead && !selection?.keys.includes(point.key) ? .18 : .8} stroke={selection?.keys.includes(point.key) ? "var(--ink)" : "var(--bg)"} strokeWidth={selection?.keys.includes(point.key) ? 2 : 1} />)}
      </svg>
      {lead && <MusicChartTooltip id={`${id}-tooltip`} analyticsBucket={selected.length === 1 ? lead.key : "overlapping_songs"} analyticsGroup={profile.id} title={selected.length === 1 ? lead.name : `${selected.length} songs at this point`} x={x(lead.activeMonths) / width * 100} rowLimit={selected.length} maxHeight={360} scrollable={selected.length > 3} rows={selected.map(point => ({ key: point.key, label: point.name, value: point.plays, color: color(point.album?.key), entity: { kind: "track", name: point.name, artists: point.artists, url: point.url, image: point.image }, detail: `${number(point.activeMonths)} ${point.activeMonths === 1 ? "month" : "months"} · ${point.album?.name || "Album unknown"}` }))} secondary="Active months need not be consecutive. Counts reflect the recorded history." />}
    </div>
    <ScrollView axis="y" className="music-soundtrack-legend artist-obsessions-legend" role="group" aria-label="Highlight an album">
      <button className="artist-series-label" type="button" aria-pressed={!focusedAlbum} onClick={() => { setAlbum(null); dismiss(); }}>All albums</button>
      {albums.map((item, index) => <button key={item.key} className="artist-series-label" type="button" aria-pressed={focusedAlbum === item.key} data-analytics-hover="music" data-analytics-item-type="album" data-analytics-item-name={item.name} data-analytics-item-artists={item.artists.join(", ")} data-analytics-item-rank={index + 1} data-analytics-item-slot="legend" onClick={event => {
        const next = focusedAlbum === item.key ? null : item.key;
        setAlbum(next); dismiss();
        if (next) trackEvent("music_drilldown", { ...analyticsContext(event.currentTarget), bucket: "all", method: event.detail === 0 ? "keyboard" : "click" });
      }}><span className="music-series-dot" style={{ background: color(item.key) }} /><span className="truncate">{item.name}</span></button>)}
    </ScrollView>
    <p className="artist-note mt-4">High on the left: concentrated listening. Farther right: songs I keep returning to. A song’s plays can span more than one album.</p>
    <div className="sr-only"><table><caption>Song listening patterns</caption><thead><tr><th>Song</th><th>Recorded plays</th><th>Active months</th><th>Most-played album</th></tr></thead><tbody>{points.map(point => <tr key={point.key}><th>{point.name}</th><td>{point.plays}</td><td>{point.activeMonths}</td><td>{point.album?.name || "Unknown"}</td></tr>)}</tbody></table></div>
  </section>;
}

function YearRecording({ recording, kind }: { recording: MusicArtistRecording | null; kind: "track" | "album" }) {
  if (!recording) return <p className="artist-note">{kind === "track" ? "No recorded plays" : "No album with five different tracks this year"}</p>;
  const image = spotifyImage(recording.image);
  return <div className="artist-year-recording" data-analytics-item-rank="1">
    <span className="artist-year-art" aria-hidden="true" style={musicPlaceholderStyle(recording.name)}>{image ? <img src={image} alt="" width="48" height="48" loading="lazy" /> : recording.name.slice(0, 1)}</span>
    <div className="min-w-0"><MusicLink entity={{ kind, name: recording.name, artists: recording.artists, url: recording.url, image: recording.image }} className="artist-year-name">{recording.name}</MusicLink><p className="artist-note">{number(recording.plays)} {recording.plays === 1 ? "play" : "plays"}{kind === "album" ? ` · ${number(recording.tracks)} different tracks` : ""}</p></div>
  </div>;
}

export function MusicArtistYearFavorites({ profile, generatedAt }: { profile: MusicArtistProfile; generatedAt: string }) {
  const year = Number(new Intl.DateTimeFormat("en-CA", { timeZone: profile.timezone, year: "numeric" }).format(new Date(generatedAt)));
  const favorites = useMemo(() => artistYearFavorites(profile, year), [profile, year]);
  const id = useId();
  return <section className="panel artist-chart artist-year-favorites" data-analytics-section="artist_year_favorites" data-analytics-chart="artist_year_favorites" data-analytics-metric="plays" data-analytics-period="all" data-analytics-item-group={profile.id} aria-labelledby={`${id}-heading`}>
    <p className="music-label">The ones that defined an era</p>
    <h2 id={`${id}-heading`} className="mt-3 font-display text-[clamp(36px,4vw,48px)] leading-none">Favorites <em className="text-accent">by year.</em></h2>
    <p className="artist-note mt-4">The most-played song and album in each calendar year. Albums need at least five different recorded tracks in that year.</p>
    {favorites.some(item => !item.albumDetailsAvailable) && <p className="artist-note mt-3" role="status">Yearly album details will appear after the next listening-history update.</p>}
    <div className="artist-year-columns" aria-hidden="true"><span>Year</span><span>Favorite track</span><span>Favorite album</span></div>
    <ScrollView axis="y" className="artist-year-scroll" role="region" tabIndex={0} aria-label="Favorites by year list">
      <ol>{favorites.map(item => <li className="artist-year-row" key={item.year} data-analytics-period={item.year} data-analytics-bucket={item.year}>
        <div><h3 className="artist-year-label">{item.year}</h3>{Number(item.year) === year && <p className="artist-note">So far</p>}{hasMissingMusicHistory(item.year) && <p className="artist-year-gap">Some history missing</p>}</div>
        <div data-analytics-item-group={`${profile.id}:${item.year}:track`}><p className="artist-year-mobile-label music-label">Favorite track</p><YearRecording recording={item.track} kind="track" /></div>
        <div data-analytics-item-group={`${profile.id}:${item.year}:album`}><p className="artist-year-mobile-label music-label">Favorite album</p>{item.albumDetailsAvailable ? <YearRecording recording={item.album} kind="album" /> : <p className="artist-note">Not available yet</p>}</div>
      </li>)}</ol>
    </ScrollView>
    <p className="artist-note mt-4">Calendar years use Eastern Time. Favorites mean most recorded plays. Some Google Play Music history is missing from around November 2014 through April 2020.</p>
  </section>;
}
