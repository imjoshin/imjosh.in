import type { MusicArtistProfile, MusicArtistRecording, MusicInsightTrack, SoundtrackSeries } from "./types.ts";

export const concentrationParts = (tracks: MusicInsightTrack[]) => [tracks.slice(0, 1), tracks.slice(1, 5), tracks.slice(5)];
export function artistListeningInterpretation(profile: MusicArtistProfile) {
  const first = profile.tracks[0], five = profile.tracks.slice(0, 5).reduce((sum, track) => sum + track.plays, 0);
  const percentage = (plays: number) => `${new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(profile.plays ? plays / profile.plays * 100 : 0)}%`;
  if (!first) return "No recorded songs yet.";
  if (profile.tracks.length === 1) return `One song so far: “${first.name}” accounts for every recorded play.`;
  const opening = first.plays / profile.plays > .5 ? "One song does most of the heavy lifting." : five / profile.plays >= .8 && profile.tracks.length > 5 ? "A small set of favorites brings me back." : "The listening reaches beyond a single favorite.";
  return `${opening} “${first.name}” makes up ${percentage(first.plays)} of the plays. The top ${Math.min(5, profile.tracks.length)} account for ${percentage(five)}, across ${new Intl.NumberFormat("en-US").format(profile.tracks.length)} different songs in all.`;
}
export function artistAlbumConcentration(profile: MusicArtistProfile) {
  return profile.albums.map(album => ({ ...album, kind: "album" as const, tracks: (profile.catalog?.albums[album.key]?.tracks || []).flatMap(count => {
    const entity = profile.entities[count.key];
    return entity ? [{ key: count.key, name: entity.name, artists: entity.artists || [], plays: count.plays }] : [];
  }) }));
}
/** Union of each month's top five, retaining every recorded count in the chosen series. */
export function artistSoundtrackSeries(profile: MusicArtistProfile, metric: "tracks" | "albums", months: string[]): SoundtrackSeries[] {
  if (!profile.catalog) return [];
  const recordings: MusicArtistRecording[] = metric === "tracks" ? profile.tracks : profile.albums;
  const all = recordings.map(recording => ({ key: recording.key, name: recording.name, artists: recording.artists, url: recording.url, image: recording.image, plays: months.map(month => (metric === "tracks" ? profile.catalog!.tracks[recording.key] : profile.catalog!.albums[recording.key]?.months)?.[month] || 0) }));
  const selected = new Set<string>();
  for (let i = 0; i < months.length; i++) for (const line of [...all].filter(line => line.plays[i] > 0).sort((a, b) => b.plays[i] - a.plays[i] || a.key.localeCompare(b.key)).slice(0, 5)) selected.add(line.key);
  return all.filter(line => selected.has(line.key)).sort((a, b) => b.plays.reduce((sum, value) => sum + value, 0) - a.plays.reduce((sum, value) => sum + value, 0) || a.key.localeCompare(b.key));
}
