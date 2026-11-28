"use client";

import { useCallback, useEffect, useState } from "react";
import { artistFile, readArtistCollection, readArtistProfile, type ArtistCollection } from "@/lib/music/artist-data";
import type { MusicArtistProfile } from "@/lib/music/types";
import { useMusicPlaybackEntities } from "./use-music-playback";

const files = new Map<string, Promise<unknown>>();
let cached: ArtistCollection | null = null, pending: Promise<ArtistCollection> | null = null, checkedAt = 0;
export const artistApi = () => location.hostname === "imjosh.in" || location.hostname.endsWith(".netlify.app");
async function read<T>(file: string): Promise<T> {
  if (file !== "manifest.json" && !artistFile(file)) throw new Error("Invalid artist file");
  const load = async () => {
    const response = await fetch(artistApi() ? `/api/music?file=${encodeURIComponent(file)}` : `/music/${file}`, { cache: file === "manifest.json" ? "no-cache" : "force-cache", signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw new Error("Artist data is unavailable");
    return response.json();
  };
  if (file === "manifest.json") return load();
  if (!files.has(file)) {
    const request = load().catch(error => { files.delete(file); throw error; });
    files.set(file, request);
    while (files.size > 12) files.delete(files.keys().next().value!);
  }
  return files.get(file) as Promise<T>;
}
async function collection(force = false) {
  if (!force && cached && Date.now() - checkedAt < 30000) return cached;
  pending ??= readArtistCollection(read).then(value => { cached = value; checkedAt = Date.now(); return value; }).finally(() => { pending = null; });
  return pending;
}
export function useArtistCollection() {
  const [data, setData] = useState<ArtistCollection | null>(null), [error, setError] = useState(false);
  useMusicPlaybackEntities(data?.manifest.files.entities);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    const refresh = (force = false) => { void collection(force).then(value => { if (active) { setData(value); setError(false); } }).catch(() => { if (active) setError(true); }); };
    refresh();
    const interval = setInterval(() => { if (!document.hidden) refresh(true); }, 60000);
    const visible = () => { if (!document.hidden) refresh(); };
    document.addEventListener("visibilitychange", visible); addEventListener("online", visible);
    return () => { active = false; clearInterval(interval); document.removeEventListener("visibilitychange", visible); removeEventListener("online", visible); };
  }, [revision]);
  return { data, error, retry: useCallback(() => { checkedAt = 0; setRevision(value => value + 1); }, []) };
}
export function useArtistProfile(data: ArtistCollection | null, id: string) {
  const [loaded, setLoaded] = useState<{ file: string; profile: MusicArtistProfile; collection: ArtistCollection } | null>(null), [error, setError] = useState(false), [revision, setRevision] = useState(0);
  const file = data?.manifest.files[`artist/${id}`];
  useEffect(() => {
    let active = true; setError(false);
    if (data && !file && data.directory.artists.some(artist => artist.id === id)) setError(true);
    if (data && file) void readArtistProfile(read, data, id).then(profile => { if (active && profile) setLoaded({ file, profile, collection: data }); }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [data, file, id, revision]);
  const profile = loaded?.profile.id === id ? loaded.profile : null;
  return { profile, collection: profile ? loaded!.collection : null, error, retry: () => { if (file) files.delete(file); setRevision(value => value + 1); } };
}
