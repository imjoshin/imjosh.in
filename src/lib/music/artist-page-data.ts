import { readArtistCollection, type ArtistReader } from "./artist-data.ts";
import type { MusicArtistSummary } from "./types.ts";

export async function resolveArtistPage(id: string, saved: MusicArtistSummary[], read: ArtistReader) {
  if (!/^[a-f0-9]{24}$/.test(id)) return null;
  const artist = saved.find(artist => artist.id === id);
  if (artist) return artist;
  // Only an ID in the latest approved public directory can create a new page.
  // Availability errors propagate; they must not become a cached false 404.
  const collection = await readArtistCollection(read);
  return collection.directory.artists.find(artist => artist.id === id) || null;
}
