"use client";

import { ScrollView } from "./scroll-view";
import { useEffect, useRef, useState } from "react";
import type { MusicSongsDataset, SoundtrackMetric } from "@/lib/music/types";
import { musicPlaceholderStyle } from "@/lib/music/placeholder";
import { MusicArtists, MusicLink } from "./music-entity-link";

const number = (value: number) => new Intl.NumberFormat("en-US").format(value);
export interface SongSelection { metric: SoundtrackMetric; key: string; name: string; artists: string[]; bucket: string | null; period: string }

export function MusicSoundtrackSongs({ selection, file, api, bucketLabel, rangeLabel, close }: { selection: SongSelection; file?: string; api: boolean; bucketLabel?: string; rangeLabel: string; close: () => void }) {
  const [loaded, setLoaded] = useState<{ file: string; data: MusicSongsDataset } | null>(null);
  const [failed, setFailed] = useState(false);
  const cache = useRef(new Map<string, MusicSongsDataset>());
  const scroller = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    setFailed(false);
    if (!file) return;
    if (!/^datasets\/[a-f0-9]{24}\.json$/.test(file)) { setFailed(true); return; }
    const saved = cache.current.get(file);
    if (saved) { setLoaded({ file, data: saved }); return; }
    const request = new AbortController();
    let cancelled = false;
    const timeout = setTimeout(() => request.abort(), 20000);
    fetch(api ? `/api/music?file=${encodeURIComponent(file)}` : `/music/${file}`, { signal: request.signal, cache: "force-cache" })
      .then(async response => {
        if (!response.ok) throw new Error("Song details unavailable");
        const data = await response.json() as MusicSongsDataset;
        const metric = data.metric, key = data.key;
        if (data.version !== 1 || !Array.isArray(data.tracks) || !data.entities || metric !== selection.metric || key !== selection.key || data.period !== selection.period) throw new Error("Invalid song details");
        if (request.signal.aborted) return;
        cache.current.set(file, data);
        while (cache.current.size > 8) cache.current.delete(cache.current.keys().next().value!);
        setLoaded({ file, data });
      }).catch(() => { if (!cancelled) setFailed(true); })
      .finally(() => clearTimeout(timeout));
    return () => { cancelled = true; request.abort(); clearTimeout(timeout); };
  }, [file, api, selection.metric, selection.key, selection.period]);
  useEffect(() => { scroller.current?.scrollTo({ top: 0 }); }, [selection.metric, selection.key, selection.bucket]);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const header = document.querySelector(".site-header")?.getBoundingClientRect();
      const filters = document.querySelector(".music-history-filters")?.getBoundingClientRect();
      const covered = Math.max(header?.bottom || 0, filters && filters.top < innerHeight && filters.bottom > 0 ? filters.bottom : 0);
      panel.current?.style.setProperty("--music-song-offset", Math.max(100, covered + 16) + "px");
      heading.current?.focus({ preventScroll: true });
      panel.current?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "auto" });
    });
    return () => cancelAnimationFrame(frame);
  }, [selection.metric, selection.key, selection.bucket]);
  const data = loaded && loaded.file === file && loaded.data.metric === selection.metric && loaded.data.key === selection.key && loaded.data.period === selection.period ? loaded.data : null;
  const songs = (data?.tracks || []).map(track => ({ ...track, count: selection.bucket ? track.buckets[selection.bucket] || 0 : track.plays, entity: data!.entities[track.key] })).filter(track => track.count > 0 && track.entity).sort((a, b) => b.count - a.count || a.entity.name.localeCompare(b.entity.name) || a.key.localeCompare(b.key));
  const updating = !!file && loaded?.file !== file && !failed;
  return <aside data-analytics-section="soundtrack_songs" data-analytics-period={selection.period} data-analytics-metric={selection.metric} data-analytics-bucket={selection.bucket || "all"} ref={panel} className="music-soundtrack-songs" role="region" aria-label={`${selection.name} songs`} onKeyDown={event => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); close(); } }}>
    <div className="music-soundtrack-songs-inner">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0"><p className="music-label">{selection.bucket ? bucketLabel : rangeLabel}</p><h3 ref={heading} tabIndex={-1} className="mt-2 break-words font-display text-[28px] leading-none">{selection.name}</h3>{selection.artists.length > 0 && <p className="mt-2 text-[12px] text-muted"><MusicArtists names={selection.artists} details={data?.entities} /></p>}</div>
        <button type="button" className="shrink-0 rounded-md px-2 py-1 text-[13px] text-muted hover:text-ink" onClick={close} aria-label="Close song list">Close</button>
      </div>
      <p className="mt-3 text-[13px] text-muted" aria-live="polite">{data ? `${number(songs.reduce((sum, song) => sum + song.count, 0))} plays · ${number(songs.length)} songs` : "Songs in this selection"}</p>
      <ScrollView axis="y" ref={scroller} className="music-soundtrack-song-list mt-4" role="region" tabIndex={0} aria-label="Selected songs" aria-busy={updating}>
        {updating && <p role="status" className="pb-3 text-[13px] text-muted">{data ? "Updating songs…" : "Loading songs…"}</p>}
        {failed ? <p role="status" className="text-[13px] text-muted">Song details are unavailable. Close and select this entry to retry.</p> : !file ? <p className="text-[13px] text-muted">Song details are being updated.</p> : data && !songs.length ? <p className="text-[13px] text-muted">No recorded songs for this selection.</p> : null}
        <ol>{songs.map((song, index) => <li data-analytics-item-rank={index + 1} key={song.key} className="music-soundtrack-song">
          <span className="music-cover h-9 w-9 shrink-0 rounded-md" style={song.entity.image ? undefined : musicPlaceholderStyle(song.entity.name)} aria-hidden="true">{song.entity.image ? <img src={song.entity.image} width="36" height="36" alt="" loading="lazy" /> : <span className="text-[24px]">{song.entity.name.slice(0, 1)}</span>}</span>
          <div className="min-w-0 flex-1"><MusicLink entity={song.entity} details={song.entity} className="block w-fit max-w-full truncate text-[14px] font-medium">{song.entity.name}</MusicLink><p className="mt-1 truncate text-[12px] text-muted"><MusicArtists names={song.entity.artists || []} details={data?.entities} /></p></div>
          <span className="shrink-0 text-[13px] tabular-nums text-muted">{number(song.count)}<span className="sr-only"> plays</span></span>
        </li>)}</ol>
      </ScrollView>
    </div>
  </aside>;
}
