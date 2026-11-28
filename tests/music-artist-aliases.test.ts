import { strict as assert } from "node:assert";
import { test } from "node:test";
import { createArtistAliases } from "../scripts/music/artist-aliases.ts";
import { artistProfileId } from "../src/lib/music/artist-profiles.ts";
import { artistGenreKey } from "../src/lib/music/artist-genres.ts";
import { artistRouteSegments } from "../src/lib/music/artist-routes.ts";
import { resolveArtistRoute } from "../src/lib/music/artist-page-data.ts";
import { musicEntityKey } from "../src/lib/music/entity-links.ts";
import { musicTrack, spotifyListen } from "../src/lib/music/normalize.ts";
import { publishMusic } from "../scripts/music/publish.ts";
import { readJson, saveListens, writeJson, type MusicStore } from "../scripts/music/store.ts";
import type { Listen, MusicArtistDirectory, MusicArtistProfile, MusicArtistSummary, MusicDataset, MusicEntityDataset } from "../src/lib/music/types.ts";

const now = new Date("2026-11-28T15:00:00Z"), and = "Strings And Heart", amp = "Strings & Heart";
const event = (id: string, names: string[]): Listen => ({ ...spotifyListen({ ts: "2026-11-27T12:00:00Z", master_metadata_track_name: "Song", master_metadata_album_artist_name: names[0], ms_played: 60000 }, "PRIVATE-ORIGINAL")!, id, track: musicTrack("Song", names, { album: "Album", albumArtists: names, genres: ["indie rock"] }) });
const summary = (name: string, plays: number, slug?: string): MusicArtistSummary => ({ id: artistProfileId(name), name, plays, slug, rank: 1, url: "https://open.spotify.com/artist/5lHDypXbNmHTDoFWpSTqXd", genres: [], image: null });
const memory = () => { const values = new Map<string, Uint8Array>(); const store: MusicStore = { async get(key) { return values.get(key) || null; }, async set(key, value) { values.set(key, value); }, async list(prefix) { return [...values.keys()].filter(key => key.startsWith(prefix)); } }; return store; };

test("and/ampersand spellings merge only otherwise identical artist names and preserve source records", () => {
  const rows = [event("a", [and]), event("b", [amp]), event("c", [and, amp]), event("d", ["Anderson", "Sand & Sea"])];
  const original = JSON.stringify(rows);
  const aliases = createArtistAliases(rows, [summary(and, 283, "strings-and-heart"), summary(amp, 30, "strings-and-heart-2")], new Map(), now);
  assert.deepEqual(aliases.rows.slice(0, 3).map(row => row.track.artists), [[and], [and], [and]]);
  assert.equal(aliases.rows[0].track.key, aliases.rows[1].track.key);
  assert.deepEqual(aliases.rows[3].track.artists, ["Anderson", "Sand & Sea"]);
  assert.equal(aliases.name("Strings And Hearts"), "Strings And Hearts");
  assert.equal(JSON.stringify(rows), original);
  assert.equal(aliases.aliases.get(artistProfileId(and))?.[0].slug, "strings-and-heart-2");
});

test("conflicting Spotify identities remain separate and an established merge never silently changes", () => {
  const previous = [summary(and, 283), { ...summary(amp, 30), url: `https://open.spotify.com/artist/${"b".repeat(22)}` }];
  const rows = [event("a", [and]), event("b", [amp])];
  assert.equal(createArtistAliases(rows, previous, new Map(), now).aliases.size, 0);
  const established = { ...summary(and, 313), aliases: [{ id: artistProfileId(amp), name: amp, slug: "strings-and-heart-2" }] };
  const ids = new Map([[artistGenreKey(and), new Set(["a".repeat(22)])], [artistGenreKey(amp), new Set(["b".repeat(22)])]]);
  assert.throws(() => createArtistAliases(rows, [established], ids, now), /Conflicting provider/);
  const stable = createArtistAliases(Array.from({ length: 5 }, (_, i) => event(`new-${i}`, [amp])), [established], new Map(), now);
  assert.ok(stable.rows.every(row => row.track.artists[0] === and));
});

test("publication merges every public view and retains canonical and secondary ID/slug routes", async () => {
  const priv = memory(), pub = memory();
  const rows = [event("a", [and]), event("b", [and]), event("c", [amp]), event("d", [and, amp])];
  await saveListens(priv, rows);
  const prior: MusicArtistDirectory = { version: 1, timezone: "America/New_York", totalPlays: 4, artists: [summary(and, 3, "strings-and-heart"), summary(amp, 2, "strings-and-heart-2")] };
  const file = `datasets/${"a".repeat(24)}.json`;
  await writeJson(pub, file, prior); await writeJson(pub, "manifest.json", { version: 1, files: { artists: file } });
  const published = await publishMusic(priv, pub, now);
  const directory = (await readJson<MusicArtistDirectory>(pub, published.manifest.files.artists))!;
  assert.equal(directory.totalPlays, 4); assert.equal(directory.artists.length, 1);
  const artist = directory.artists[0];
  assert.equal(artist.id, artistProfileId(and)); assert.equal(artist.plays, 4); assert.equal(artist.slug, "strings-and-heart");
  assert.deepEqual(artist.aliases, [{ id: artistProfileId(amp), name: amp, slug: "strings-and-heart-2" }]);
  const all = (await readJson<MusicDataset>(pub, published.manifest.files["all/all"]))!;
  assert.equal(all.stats.plays, 4); assert.equal(all.stats.artists, 1); assert.equal(all.stats.tracks, 1);
  assert.equal(all.stats.topArtists[0].plays, 4); assert.equal(all.stats.topAlbums[0].plays, 4);
  const profile = (await readJson<MusicArtistProfile>(pub, published.manifest.files[`artist/${artist.id}`]))!;
  assert.equal(profile.plays, 4); assert.equal(profile.tracks.length, 1); assert.equal(profile.tracks[0].plays, 4);
  for (const names of [[and], [amp]]) assert.equal(profile.entities[musicEntityKey("track", "Song", names)].plays, 4);
  const entities = (await readJson<MusicEntityDataset>(pub, published.manifest.files.entities))!;
  // The recommendations make this artist visible in the public entity collection.
  assert.equal(entities.entities[musicEntityKey("artist", amp)].profileSlug, "strings-and-heart");
  for (const segment of artistRouteSegments(artist)) {
    assert.equal(await resolveArtistRoute(segment, directory.artists, async () => { throw new Error("Saved aliases must not require runtime data"); }), artist);
    assert.equal(await resolveArtistRoute(segment, [], async <T,>(key: string) => (key === "manifest.json" ? published.manifest : directory) as T), artist);
  }
  const repeated = await publishMusic(priv, pub, new Date(now.getTime() + 60000));
  const next = (await readJson<MusicArtistDirectory>(pub, repeated.manifest.files.artists))!;
  assert.deepEqual(next.artists, directory.artists, "subsequent publication preserves the merged identity, totals, and aliases");
  assert.deepEqual((await readJson<Listen[]>(priv, "listens/spotify/2026-11.json.gz"))!.map(row => row.track.artists), rows.map(row => row.track.artists));
  for (const privateValue of ["PRIVATE-ORIGINAL", "rawRef", "privateSession"]) assert.ok(!JSON.stringify(directory).includes(privateValue));
});
