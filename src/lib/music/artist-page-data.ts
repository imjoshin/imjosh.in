import { readArtistCollection, type ArtistReader } from "./artist-data.ts";
import type { MusicArtistSummary } from "./types.ts";
import { isArtistId, isArtistSlug, matchesArtistRoute } from "./artist-routes.ts";

export async function resolveArtistPage(id: string, saved: MusicArtistSummary[], read: ArtistReader) {
  if (!/^[a-f0-9]{24}$/.test(id)) return null;
  const artist = saved.find(artist => matchesArtistRoute(artist, id));
  if (artist) return artist;
  // Only an ID in the latest approved public directory can create a new page.
  // Availability errors propagate; they must not become a cached false 404.
  const collection = await readArtistCollection(read);
  return collection.directory.artists.find(artist => matchesArtistRoute(artist, id)) || null;
}

// Keep the ID resolver independent so both legacy and newly published IDs retain
// their existing fallback behavior. Slugs resolve only from assigned public URLs.
export async function resolveArtistRoute(segment: string, saved: MusicArtistSummary[], read: ArtistReader) {
  if (isArtistId(segment)) return resolveArtistPage(segment, saved, read);
  if (!isArtistSlug(segment)) return null;
  const artist = saved.find(artist => matchesArtistRoute(artist, segment));
  if (artist) return artist;
  const collection = await readArtistCollection(read);
  return collection.directory.artists.find(artist => matchesArtistRoute(artist, segment)) || null;
}
