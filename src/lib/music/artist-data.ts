import type { MusicArtistDirectory, MusicArtistProfile, MusicManifest } from "./types.ts";
import { isArtistId, isArtistSlug } from "./artist-routes.ts";

export interface ArtistCollection { manifest: MusicManifest; directory: MusicArtistDirectory }
export type ArtistReader = <T>(file: string) => Promise<T>;
export const artistFile = (file: string) => /^datasets\/[a-f0-9]{24}\.json$/.test(file);
export function validateArtistDirectory(value: MusicArtistDirectory) {
  if (value?.version !== 1 || !Array.isArray(value.artists) || !Number.isFinite(value.totalPlays) || value.artists.some(artist => !/^[a-f0-9]{24}$/.test(artist.id) || typeof artist.name !== "string" || !Array.isArray(artist.genres) || artist.genres.some(genre => typeof genre !== "string") || !Number.isSafeInteger(artist.plays) || artist.plays < 1 || !Number.isSafeInteger(artist.rank))) throw new Error("Unsupported artist directory");
  const ids = new Set<string>(), slugs = new Set<string>();
  for (const artist of value.artists) {
    if (ids.has(artist.id) || artist.slug !== undefined && (!isArtistSlug(artist.slug) || slugs.has(artist.slug))) throw new Error("Invalid or duplicate artist route");
    ids.add(artist.id);
    if (artist.slug) slugs.add(artist.slug);
    if (artist.aliases !== undefined && !Array.isArray(artist.aliases)) throw new Error("Invalid artist aliases");
    for (const alias of artist.aliases || []) {
      if (!alias || !isArtistId(alias.id) || typeof alias.name !== "string" || ids.has(alias.id) || alias.slug !== undefined && (!isArtistSlug(alias.slug) || slugs.has(alias.slug))) throw new Error("Invalid or duplicate artist alias route");
      ids.add(alias.id);
      if (alias.slug) slugs.add(alias.slug);
    }
  }
  return value;
}
export async function readArtistCollection(read: ArtistReader): Promise<ArtistCollection> {
  const manifest = await read<MusicManifest>("manifest.json");
  if (manifest?.version !== 1 || !artistFile(manifest.files?.artists || "")) throw new Error("Artist profiles are waiting for the next collection update.");
  const directory = validateArtistDirectory(await read<MusicArtistDirectory>(manifest.files.artists));
  return { manifest, directory };
}
export async function readArtistProfile(read: ArtistReader, collection: ArtistCollection, id: string) {
  const file = collection.manifest.files[`artist/${id}`];
  if (!/^[a-f0-9]{24}$/.test(id) || !collection.directory.artists.some(artist => artist.id === id)) return null;
  if (!file || !artistFile(file)) throw new Error("Artist profile is unavailable.");
  const profile = await read<MusicArtistProfile>(file);
  if (profile?.version !== 1 || profile.id !== id || !Array.isArray(profile.tracks) || !Array.isArray(profile.albums) || !Array.isArray(profile.months) || !Array.isArray(profile.years) || profile.week?.length !== 7 || profile.week.some(day => day.length !== 24) || profile.weekdays?.length !== 7 || profile.hours?.length !== 24 || !profile.entities || !Number.isSafeInteger(profile.plays) || profile.plays < 1) throw new Error("Unsupported artist profile.");
  return profile;
}

export function createArtistCollectionCache(read: ArtistReader, now = Date.now) {
  let cached: ArtistCollection | null = null, pending: Promise<ArtistCollection> | null = null, checkedAt = -Infinity;
  return {
    async load(force = false, requiredId?: string) {
      const containsArtist = !requiredId || cached?.directory.artists.some(artist => artist.id === requiredId);
      if (!force && cached && containsArtist && now() - checkedAt < 30000) return cached;
      pending ??= readArtistCollection(read).then(value => { cached = value; checkedAt = now(); return value; }).finally(() => { pending = null; });
      return pending;
    },
    invalidate() { checkedAt = -Infinity; },
  };
}
