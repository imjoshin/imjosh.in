"use client";

import { useCallback, useEffect, useState } from "react";
import { artistFile, createArtistCollectionCache, readArtistProfile, type ArtistCollection } from "@/lib/music/artist-data";
import type { MusicArtistProfile, MusicBingeDataset } from "@/lib/music/types";
import { useMusicPlaybackEntities } from "./use-music-playback";

const files = new Map<string, Promise<unknown>>();
const collections = createArtistCollectionCache(read);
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
export function useArtistCollection(requiredId?: string) {
  const [data, setData] = useState<ArtistCollection | null>(null), [error, setError] = useState(false);
  useMusicPlaybackEntities(data?.manifest.files.entities);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    const refresh = (force = false) => { void collections.load(force, requiredId).then(value => { if (active) { setData(value); setError(!!requiredId && !value.directory.artists.some(artist => artist.id === requiredId)); } }).catch(() => { if (active) setError(true); }); };
    refresh();
    const interval = setInterval(() => { if (!document.hidden) refresh(true); }, 60000);
    const visible = () => { if (!document.hidden) refresh(); };
    document.addEventListener("visibilitychange", visible); addEventListener("online", visible);
    return () => { active = false; clearInterval(interval); document.removeEventListener("visibilitychange", visible); removeEventListener("online", visible); };
  }, [requiredId, revision]);
  return { data, error, retry: useCallback(() => { collections.invalidate(); setRevision(value => value + 1); }, []) };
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

export function useArtistBinges(file: string | undefined, enabled: boolean) {
  const [loaded, setLoaded] = useState<{ file: string; data: MusicBingeDataset } | null>(null);
  useEffect(() => {
    let active = true;
    if (enabled && file && artistFile(file)) void read<MusicBingeDataset>(file).then(data => {
      if (active && data?.version === 1 && data.period === "all" && Array.isArray(data.tracks)) setLoaded({ file, data });
    }).catch(() => { /* Optional history must not interrupt the artist profile. */ });
    return () => { active = false; };
  }, [file, enabled]);
  return enabled && loaded && loaded.file === file ? loaded.data : null;
}
