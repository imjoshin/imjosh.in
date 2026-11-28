import { publicMusicListens } from "../../src/lib/music/aggregate.ts";
import { artistProfileId } from "../../src/lib/music/artist-profiles.ts";
import { artistGenreKey } from "../../src/lib/music/artist-genres.ts";
import { directSpotifyUrl, musicEntityKey } from "../../src/lib/music/entity-links.ts";
import { musicTrack } from "../../src/lib/music/normalize.ts";
import type { Listen, MusicArtistAlias, MusicArtistSummary, MusicEntity, MusicEntityRef } from "../../src/lib/music/types.ts";

export const artistAliasKey = (name: string) => artistGenreKey(name.replaceAll("&", " and "));

/** A publication-only projection. Source events and metadata catalogs retain both spellings. */
export function createArtistAliases(input: Listen[], previous: MusicArtistSummary[], providerIds: Map<string, Set<string>>, now: Date) {
  type Candidate = MusicArtistAlias & { plays: number; url?: string | null; prior?: MusicArtistSummary };
  const candidates = new Map<string, Candidate>();
  for (const row of publicMusicListens(input, now)) for (const name of new Map(row.track.artists.map(name => [artistProfileId(name), name])).values()) {
    const id = artistProfileId(name), artist = candidates.get(id) || { id, name, plays: 0 };
    artist.plays++; candidates.set(id, artist);
  }
  for (const artist of previous) {
    candidates.set(artist.id, { ...candidates.get(artist.id), ...artist, prior: artist });
    for (const alias of artist.aliases || []) candidates.set(alias.id, { ...candidates.get(alias.id), plays: candidates.get(alias.id)?.plays || 0, ...alias });
  }
  const groups = new Map<string, Candidate[]>();
  for (const artist of candidates.values()) {
    const key = artistAliasKey(artist.name), group = groups.get(key) || [];
    group.push(artist); groups.set(key, group);
  }
  const names = new Map<string, string>(), aliases = new Map<string, MusicArtistAlias[]>();
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const spotifyIds = new Set(group.flatMap(artist => [...providerIds.get(artistGenreKey(artist.name)) || [], ...(directSpotifyUrl(artist.url, "artist") ? [new URL(artist.url!).pathname.split("/").at(-1)!] : [])]));
    // Matching spelling alone must never merge two explicitly different provider identities.
    if (spotifyIds.size > 1) {
      if (group.some(artist => artist.prior?.aliases?.length)) throw new Error("Conflicting provider identities for a saved artist merge");
      continue;
    }
    const order = (a: Candidate, b: Candidate) => b.plays - a.plays || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    const canonical = group.filter(artist => artist.prior?.aliases?.length).sort(order)[0] || group.filter(artist => artist.prior).sort(order)[0] || [...group].sort(order)[0];
    for (const artist of group) names.set(artistGenreKey(artist.name), canonical.name);
    aliases.set(canonical.id, group.filter(artist => artist.id !== canonical.id).sort((a, b) => a.id.localeCompare(b.id)).map(({ id, name, slug }) => ({ id, name, ...(slug ? { slug } : {}) })));
  }
  const name = (value: string) => names.get(artistGenreKey(value)) || value;
  const credits = (values: string[]) => [...new Set(values.map(name))];
  function recording<T extends { name: string; artists: string[]; key: string }>(value: T): T {
    const artists = credits(value.artists);
    return { ...value, artists, key: artists.join("\0") === value.artists.join("\0") ? value.key : musicTrack(value.name, artists).key };
  }
  return {
    aliases,
    rows: input.map(row => {
      const artists = credits(row.track.artists), albumArtists = row.track.albumArtists ? credits(row.track.albumArtists) : undefined;
      return { ...row, track: { ...row.track, artists, ...(albumArtists ? { albumArtists } : {}), key: artists.join("\0") === row.track.artists.join("\0") ? row.track.key : musicTrack(row.track.title, artists).key } };
    }),
    recording,
    ref: <T extends MusicEntityRef>(ref: T): T => ({ ...ref, name: ref.kind === "artist" ? name(ref.name) : ref.name, ...(ref.artists ? { artists: credits(ref.artists) } : {}) }),
    name,
    credits,
  };
}

/** Live playback may still use a provider's alternate spelling. Both keys open the same totals. */
export function addArtistAliasEntities(entities: Record<string, MusicEntity>, aliases: Map<string, MusicArtistAlias[]>) {
  for (const entity of new Set(Object.values(entities))) {
    if (entity.kind === "artist") {
      for (const alias of aliases.get(artistProfileId(entity.name)) || []) entities[musicEntityKey("artist", alias.name)] = entity;
    } else {
      let credits = [entity.artists || []];
      for (const name of entity.artists || []) {
        const alternatives = aliases.get(artistProfileId(name)) || [];
        if (alternatives.length) credits = credits.flatMap(names => [names, ...alternatives.map(alias => names.map(credit => credit === name ? alias.name : credit))]);
      }
      for (const names of credits) entities[musicEntityKey(entity.kind, entity.name, names)] = entity;
    }
  }
}
