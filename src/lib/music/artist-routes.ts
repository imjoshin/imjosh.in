import type { MusicArtistSummary } from "./types.ts";

export const artistPath = (id: string) => `/music/artists/${id}/`;
export const artistPageTitle = (artist: Pick<MusicArtistSummary, "name">) => `${artist.name} listening history`;
export const artistPageDescription = (artist: Pick<MusicArtistSummary, "name">) => `Explore ${artist.name} in Josh Johnson’s recorded listening history, including favorite songs, albums, patterns, and milestones.`;
