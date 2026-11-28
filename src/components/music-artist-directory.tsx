"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { DirectionalLink } from "./navigation-motion";
import { MusicArtistAvatar } from "./music-artist-avatar";
import { useArtistCollection } from "./use-artist-collection";
import { createArtistSearch } from "@/lib/music/artist-search";
import { trackEvent } from "@/lib/analytics";
import { artistPath } from "@/lib/music/artist-routes";
import type { MusicArtistSummary } from "@/lib/music/types";
import "./music-artists.css";

const storageKey = "imjosh.in:artist-search";
const pageSize = 50;
const number = new Intl.NumberFormat("en-US");
interface SavedSearch { query: string; count: number; scroll: number; focus?: string }
export function MusicArtistDirectory({ initial }: { initial: MusicArtistSummary[] }) {
  const { data, error, retry } = useArtistCollection();
  const [query, setQuery] = useState(""), [count, setCount] = useState(pageSize);
  const current = useRef<SavedSearch>({ query: "", count: pageSize, scroll: 0 });
  const pagination = useRef<HTMLDivElement>(null), expandedFrom = useRef<number | null>(null);
  const restore = useRef<SavedSearch | null>(null), leaving = useRef(false), timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const search = useMemo(() => createArtistSearch(data?.directory.artists || initial), [data?.directory, initial]);
  const results = useMemo(() => search(query), [search, query]);
  const shown = results.slice(0, count);
  const ready = Boolean(data);
  const showMore = useCallback((method: "scroll" | "keyboard" | "click") => {
    if (leaving.current || count >= results.length || expandedFrom.current === count) return;
    expandedFrom.current = count;
    setCount(Math.min(count + pageSize, results.length));
    trackEvent("music_list_expand", { section: "artist_results", metric: "artists", period: "all", item_group: query.trim() ? "search_results" : "top_artists", method });
  }, [count, results.length, query]);
  function save(focus?: string) {
    if (leaving.current && !focus) return;
    current.current = { query, count, scroll: window.scrollY, focus };
    try { sessionStorage.setItem(storageKey, JSON.stringify(current.current)); } catch { /* Search works without storage. */ }
  }
  useLayoutEffect(() => {
    try {
      const value = JSON.parse(sessionStorage.getItem(storageKey) || "null") as SavedSearch | null;
      if (value && typeof value.query === "string" && Number.isSafeInteger(value.count) && value.count > 0 && Number.isFinite(value.scroll)) {
        const restored = { ...value, count: Math.max(pageSize, value.count) };
        restore.current = restored; current.current = restored; setQuery(restored.query); setCount(restored.count);
      }
    } catch { /* Ignore unavailable or invalid saved state. */ }
  }, []);
  useLayoutEffect(() => {
    if (!data || !restore.current) return;
    const value = restore.current; restore.current = null;
    const frame = requestAnimationFrame(() => {
      if (value.focus) document.querySelector<HTMLAnchorElement>(`[data-artist-id="${value.focus.replace(/[^a-f0-9]/g, "")}"]`)?.focus({ preventScroll: true });
      window.scrollTo({ top: value.scroll, behavior: "instant" });
    });
    return () => cancelAnimationFrame(frame);
  }, [data, count, query]);
  useEffect(() => {
    const scroll = () => save();
    window.addEventListener("scroll", scroll, { passive: true });
    return () => window.removeEventListener("scroll", scroll);
  }, [query, count]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  useEffect(() => {
    const target = pagination.current;
    if (!ready || !target || !("IntersectionObserver" in window)) return;
    let active = true;
    const observer = new IntersectionObserver(entries => {
      if (active && !document.hidden && !target.closest("[inert]") && entries.some(entry => entry.isIntersecting)) showMore("scroll");
    }, { rootMargin: "0px 0px 600px 0px" });
    observer.observe(target);
    return () => { active = false; observer.disconnect(); };
  }, [ready, showMore]);
  function change(value: string) {
    setQuery(value); setCount(pageSize); restore.current = null; expandedFrom.current = null;
    if (timer.current) clearTimeout(timer.current);
    if (value.trim()) timer.current = setTimeout(() => {
      if (!document.hidden) trackEvent("music_search", { section: "artist_search", metric: "artists", period: "all", method: "input" });
    }, 500);
    try { sessionStorage.setItem(storageKey, JSON.stringify({ query: value, count: pageSize, scroll: 0 })); } catch { /* Optional persistence. */ }
  }
  return <div data-analytics-section="artist_search" data-analytics-period="all" className="artist-directory">
    <div className="artist-search-box panel">
      <label htmlFor="artist-search" className="music-label">Find a familiar name</label>
      <div className="artist-search-input-row"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5" /></svg><input id="artist-search" type="search" autoComplete="off" spellCheck={false} value={query} disabled={!data} onChange={event => change(event.target.value)} placeholder="Search artists or genres…" aria-describedby="artist-search-help" />{query && <button type="button" className="artist-clear" onClick={() => { change(""); document.getElementById("artist-search")?.focus(); }}>Clear</button>}</div>
      <p id="artist-search-help" className="artist-note">Artist names lead the way. Genres help you dig a little deeper.</p>
    </div>
    {error && <p role="status" className="artist-note">The latest index is unavailable. {data ? "Showing the saved collection." : "Showing the saved top artists."} <button type="button" className="text-accent underline underline-offset-4" onClick={retry}>Try again</button></p>}
    <section data-analytics-view="artist_results" data-analytics-item-group={query.trim() ? "search_results" : "top_artists"} aria-labelledby="artist-results-title">
      <div className="artist-list-heading"><h2 id="artist-results-title" className="font-display text-[36px]">{query.trim() ? <>The <em className="text-accent">matches.</em></> : <>The all-time <em className="text-accent">favorites.</em></>}</h2><p role="status" aria-live="polite" className="artist-note">{!data && !error ? "Loading the full artist index…" : query.trim() ? `${number.format(results.length)} ${results.length === 1 ? "artist" : "artists"} found` : data ? `${number.format(data.directory.artists.length)} artists in the recorded history` : "Saved collection"}</p></div>
      <ol className="artist-results panel">{shown.map((artist, index) => <li key={artist.id}><DirectionalLink href={artistPath(artist.id, artist.slug)} data-artist-id={artist.id} data-analytics-hover="music" data-analytics-item-type="artist" data-analytics-item-name={artist.name} data-analytics-item-artists={artist.name} data-analytics-item-rank={index + 1} data-analytics-item-slot="artist_name" onClick={() => { save(artist.id); leaving.current = true; }} className="artist-result"><span className="artist-result-rank" aria-label={`All-time rank ${artist.rank}`}>{artist.rank.toString().padStart(2, "0")}</span><MusicArtistAvatar name={artist.name} image={artist.image} /><span className="artist-result-copy"><span className="artist-result-name">{artist.name}</span><span className="artist-result-genres">{artist.genres.slice(0, 3).join(" · ") || "Genres still finding their place"}</span></span><span className="artist-result-count"><strong>{number.format(artist.plays)}</strong><span>{artist.plays === 1 ? "recorded play" : "recorded plays"}</span></span></DirectionalLink></li>)}</ol>
      {!shown.length && <div className="panel artist-empty" role="status"><h3 className="font-display text-[32px]">No recorded listens found</h3><p className="artist-note">Try a different spelling or a genre. The archive is incomplete, including some Google Play Music history, so a missing result does not mean I’ve never listened.</p></div>}
      {results.length > count && <div ref={pagination} className="artist-more"><button type="button" className="pill" onClick={event => showMore(event.detail === 0 ? "keyboard" : "click")}>Show more artists</button><span role="status" aria-live="polite" className="artist-note">{number.format(shown.length)} of {number.format(results.length)}</span></div>}
    </section>
    <noscript><p className="artist-note">These are the saved top {pageSize} artists. Enable JavaScript to search the complete recorded collection and explore artist profiles.</p></noscript>
  </div>;
}
