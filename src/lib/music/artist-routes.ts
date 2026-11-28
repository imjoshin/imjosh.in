import type { MusicArtistSummary } from "./types.ts";

export const isArtistId = (value: string) => typeof value === "string" && /^[a-f0-9]{24}$/.test(value);
export const isArtistSlug = (value: string) => typeof value === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) && !isArtistId(value);
export const artistPath = (id: string, slug?: string) => `/music/artists/${slug && isArtistSlug(slug) ? slug : id}/`;
export const artistRouteSegments = (artist: Pick<MusicArtistSummary, "id" | "slug" | "aliases">) => [...new Set([artist.slug || artist.id, artist.id, ...(artist.aliases || []).flatMap(alias => [alias.id, ...(alias.slug ? [alias.slug] : [])])])];
export const matchesArtistRoute = (artist: Pick<MusicArtistSummary, "id" | "slug" | "aliases">, segment: string) => artist.id === segment || artist.slug === segment || !!artist.aliases?.some(alias => alias.id === segment || alias.slug === segment);
export const isArtistDetailPath = (path: string) => {
  const match = path.match(/^\/music\/artists\/([^/]+)\/?$/);
  return !!match && (isArtistId(match[1]) || isArtistSlug(match[1]));
};
export const artistPageTitle = (artist: Pick<MusicArtistSummary, "name">) => `${artist.name} listening history`;
export const artistPageDescription = (artist: Pick<MusicArtistSummary, "name">) => `Explore ${artist.name} in Josh Johnson’s recorded listening history, including favorite songs, albums, patterns, and milestones.`;
