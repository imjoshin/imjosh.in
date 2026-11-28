import { transliterate } from "transliteration";
import { isArtistId, isArtistSlug } from "../../src/lib/music/artist-routes.ts";
import type { MusicArtistDirectory, MusicArtistSummary } from "../../src/lib/music/types.ts";
import { artistFile, validateArtistDirectory } from "../../src/lib/music/artist-data.ts";
import { readJson, writeJson, type MusicStore } from "./store.ts";

export const ARTIST_SLUGS_FILE = "state/artist-slugs.json";
export const ARTIST_SLUGS_LOCK = "state/artist-slugs-lock.json";
export interface ArtistSlugRegistry { version: 1; slugs: Record<string, string> }

export function artistSlugBase(name: string, id: string) {
  const slug = transliterate(name.normalize("NFKC")).toLowerCase().replace(/['’]/g, "").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return !slug ? `artist-${id}` : isArtistId(slug) ? `artist-${slug}` : slug;
}

export function parseArtistSlugRegistry(value: unknown): ArtistSlugRegistry {
  const registry = value as ArtistSlugRegistry;
  if (registry?.version !== 1 || !registry.slugs || typeof registry.slugs !== "object" || Array.isArray(registry.slugs)) throw new Error("Invalid artist slug registry");
  const occupied = new Set<string>();
  for (const [id, slug] of Object.entries(registry.slugs)) {
    if (!isArtistId(id) || !isArtistSlug(slug) || occupied.has(slug)) throw new Error("Invalid or conflicting artist slug registry");
    occupied.add(slug);
  }
  return registry;
}

/** Allocate once. Historical reservations survive removals, renamed labels, and ranking changes. */
export function assignArtistSlugs(artists: MusicArtistSummary[], existing: ArtistSlugRegistry = { version: 1, slugs: {} }, published: MusicArtistSummary[] = []): ArtistSlugRegistry {
  const slugs = { ...parseArtistSlugRegistry(existing).slugs };
  const owners = new Map(Object.entries(slugs).map(([id, slug]) => [slug, id]));
  for (const artist of published.flatMap(artist => [artist, ...artist.aliases || []])) {
    if (artist.slug === undefined) continue;
    if (!isArtistId(artist.id) || !isArtistSlug(artist.slug) || slugs[artist.id] && slugs[artist.id] !== artist.slug || owners.has(artist.slug) && owners.get(artist.slug) !== artist.id) throw new Error("Published artist slug conflicts with saved assignments");
    slugs[artist.id] = artist.slug; owners.set(artist.slug, artist.id);
  }
  const ids = new Set<string>();
  for (const artist of artists) {
    if (!isArtistId(artist.id) || ids.has(artist.id) || !Number.isSafeInteger(artist.plays) || artist.plays < 1) throw new Error("Invalid artist slug candidate");
    ids.add(artist.id);
  }
  const pending = artists.filter(artist => !slugs[artist.id]).sort((a, b) => b.plays - a.plays || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const bases = new Map(pending.map(artist => [artist.id, artistSlugBase(artist.name, artist.id)]));
  const assign = (id: string, slug: string) => { slugs[id] = slug; owners.set(slug, id); };
  // Claim every available natural name before suffixes can consume another artist's name.
  for (const artist of pending) {
    const base = bases.get(artist.id)!;
    if (!owners.has(base)) assign(artist.id, base);
  }
  for (const artist of pending) {
    if (slugs[artist.id]) continue;
    const base = bases.get(artist.id)!;
    let suffix = 2;
    while (owners.has(`${base}-${suffix}`)) suffix++;
    assign(artist.id, `${base}-${suffix}`);
  }
  return { version: 1, slugs: Object.fromEntries(Object.entries(slugs).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)) };
}

const activeStores = new WeakSet<MusicStore>();
/** Only publication reads the private registry. Public readers receive the assigned slug. */
export async function saveArtistSlugs(privateStore: MusicStore, publicStore: MusicStore, directory: MusicArtistDirectory, previousFile?: string) {
  if (activeStores.has(privateStore)) throw new Error("Artist slug assignments are locked; retry publication.");
  activeStores.add(privateStore);
  let release: (() => Promise<void>) | null | undefined;
  try {
    if (privateStore.acquireLock) {
      release = await privateStore.acquireLock(ARTIST_SLUGS_LOCK, 60000);
      if (!release) throw new Error("Artist slug assignments are locked; retry publication.");
    }
    const saved = await privateStore.get(ARTIST_SLUGS_FILE);
    const existing = saved === null ? undefined : parseArtistSlugRegistry(JSON.parse(Buffer.from(saved).toString("utf8")));
    let published: MusicArtistSummary[] = [];
    if (previousFile) {
      if (!artistFile(previousFile)) throw new Error("Invalid previous artist directory filename");
      const prior = await readJson<MusicArtistDirectory>(publicStore, previousFile);
      if (!prior) throw new Error("Previous artist directory is unavailable; retaining saved slug assignments.");
      published = validateArtistDirectory(prior).artists;
    }
    const registry = assignArtistSlugs(validateArtistDirectory(directory).artists, existing, published);
    // Save reservations before any public release, so a failed release retries the same URLs.
    if (JSON.stringify(existing) !== JSON.stringify(registry)) await writeJson(privateStore, ARTIST_SLUGS_FILE, registry);
    return { ...directory, artists: directory.artists.map(artist => ({ ...artist, slug: registry.slugs[artist.id], ...(artist.aliases ? { aliases: artist.aliases.map(alias => ({ ...alias, ...(registry.slugs[alias.id] ? { slug: registry.slugs[alias.id] } : {}) })) } : {}) })) };
  } finally {
    try { await release?.(); } finally { activeStores.delete(privateStore); }
  }
}
