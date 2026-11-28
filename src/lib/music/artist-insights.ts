import type { MusicArtistProfile, MusicArtistRecording } from "./types.ts";

export interface ArtistObsession extends MusicArtistRecording {
  activeMonths: number;
  album: MusicArtistRecording | null;
}

/** Color a recording by the source album on which it was played most often. */
export function artistObsessions(profile: MusicArtistProfile): ArtistObsession[] {
  if (!profile.catalog) return [];
  const albums = new Map<string, { album: MusicArtistRecording; plays: number }>();
  for (const album of profile.albums) {
    for (const track of profile.catalog.albums[album.key]?.tracks || []) {
      const saved = albums.get(track.key);
      if (!saved || track.plays > saved.plays || track.plays === saved.plays && album.key.localeCompare(saved.album.key) < 0) albums.set(track.key, { album, plays: track.plays });
    }
  }
  return profile.tracks.map(track => ({
    ...track,
    activeMonths: Object.values(profile.catalog!.tracks[track.key] || {}).filter(plays => plays > 0).length,
    album: albums.get(track.key)?.album || null,
  }));
}

export interface ArtistYearFavorite {
  year: string;
  track: MusicArtistRecording | null;
  album: MusicArtistRecording | null;
  albumDetailsAvailable: boolean;
}

/** Annual counts use calendar years in the collection's own time zone. */
export function artistYearFavorites(profile: MusicArtistProfile, throughYear: number): ArtistYearFavorite[] {
  if (!profile.catalog) return [];
  const catalog = profile.catalog;
  const totals = new Map<string, Map<string, number>>();
  for (const track of profile.tracks) for (const [month, plays] of Object.entries(catalog.tracks[track.key] || {})) {
    if (plays <= 0) continue;
    const year = month.slice(0, 4), tracks = totals.get(year) || new Map<string, number>();
    tracks.set(track.key, (tracks.get(track.key) || 0) + plays); totals.set(year, tracks);
  }
  const albumDetailsAvailable = profile.albums.every(album => !!catalog.albums[album.key]?.years);
  const leader = (rows: MusicArtistRecording[]) => rows.sort((a, b) => b.plays - a.plays || a.key.localeCompare(b.key))[0] || null;
  const first = Number(profile.firstListen.slice(0, 4));
  return Array.from({ length: Math.max(0, throughYear - first + 1) }, (_, index) => {
    const year = String(throughYear - index), tracks = totals.get(year);
    const track = leader(profile.tracks.flatMap(recording => {
      const plays = tracks?.get(recording.key) || 0;
      return plays ? [{ ...recording, plays }] : [];
    }));
    const album = albumDetailsAvailable ? leader(profile.albums.flatMap(recording => {
      const counts = Object.values(catalog.albums[recording.key]?.years?.[year] || {}).filter(plays => plays > 0);
      return counts.length >= 5 ? [{ ...recording, plays: counts.reduce((sum, plays) => sum + plays, 0), tracks: counts.length }] : [];
    })) : null;
    return { year, track, album, albumDetailsAvailable };
  });
}
