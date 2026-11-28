import Fuse from "fuse.js";
import type { MusicArtistSummary } from "./types.ts";

export const artistSearchText = (text: string) => text.normalize("NFKD").replace(/\p{M}/gu, "").toLocaleLowerCase("en-US").trim().replace(/\s+/g, " ");
export function createArtistSearch(artists: MusicArtistSummary[]) {
  const fuse = new Fuse(artists, { keys: [{ name: "name", weight: .85 }, { name: "genres", weight: .15 }], threshold: .35, ignoreLocation: true, ignoreDiacritics: true, includeScore: true, useTokenSearch: true, tokenMatch: "all" });
  return (query: string) => {
    const normalized = artistSearchText(query);
    if (!normalized) return artists;
    const words = normalized.match(/[\p{L}\p{N}]+/gu) || [];
    const exact = (artist: MusicArtistSummary) => {
      if (artistSearchText(artist.name) === normalized) return 0;
      const tokens = new Set(artistSearchText([artist.name, ...artist.genres].join(" ")).match(/[\p{L}\p{N}]+/gu));
      return words.length && words.every(word => tokens.has(word)) ? 1 : 2;
    };
    return fuse.search(normalized).sort((a, b) => exact(a.item) - exact(b.item) || (a.score ?? 1) - (b.score ?? 1) || a.item.rank - b.item.rank).map(result => result.item);
  };
}
