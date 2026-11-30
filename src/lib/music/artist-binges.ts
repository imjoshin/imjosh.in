import type { MusicArtistProfile, MusicBingeDataset } from "./types.ts";

/** Match canonical recording identities, then show the strongest three. */
export function artistBinges(profile: MusicArtistProfile, dataset: MusicBingeDataset | null) {
  const keys = new Set(profile.tracks.map(track => track.key));
  return (dataset?.tracks || []).filter(track => keys.has(track.key))
    .sort((a, b) => b.bingeScore - a.bingeScore || a.key.localeCompare(b.key)).slice(0, 3);
}
