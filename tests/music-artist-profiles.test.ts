import { strict as assert } from "node:assert";
import { test } from "node:test";
import { aggregateArtistProfiles, artistProfileId } from "../src/lib/music/artist-profiles.ts";
import { aggregateEntities } from "../src/lib/music/entities.ts";
import { artistProfileDataset } from "../src/lib/music/artist-profile-view.ts";
import { artistAlbumConcentration, artistListeningInterpretation, artistSoundtrackSeries, concentrationParts } from "../src/lib/music/artist-catalog.ts";
import { readArtistCollection, readArtistProfile } from "../src/lib/music/artist-data.ts";
import { averageListeningTime } from "../src/lib/music/listening-time.ts";
import { musicEntityKey } from "../src/lib/music/entity-links.ts";
import { musicTrack, spotifyListen } from "../src/lib/music/normalize.ts";
import { publishMusic } from "../scripts/music/publish.ts";
import { readJson, saveListens, writeJson, type MusicStore } from "../scripts/music/store.ts";
import type { Listen, MusicArtistDirectory, MusicArtistProfile, MusicManifest, MusicEntityDataset } from "../src/lib/music/types.ts";

const now = new Date("2026-11-28T15:00:00Z");
const event = (id: string, at: string, title = "Song", names = ["Artist"], ms: number | null = 60000): Listen => ({ ...spotifyListen({ ts: at, master_metadata_track_name: title, master_metadata_album_artist_name: names[0], ms_played: ms }, "PRIVATE-RAW-REF")!, id, track: musicTrack(title, names, { album: "Album", albumArtists: ["Artist"], genres: ["indie rock"] }) });
const aggregate = (rows: Listen[]) => aggregateArtistProfiles(rows, aggregateEntities(rows, [], [], now).entities, { artist: { genres: ["christian", "indie rock"] } }, now);
const memory = () => {
  const values = new Map<string, Uint8Array>(), writes: string[] = [];
  const store: MusicStore = { async get(key) { return values.get(key) || null; }, async set(key, value) { writes.push(key); values.set(key, value); }, async list(prefix) { return [...values.keys()].filter(key => key.startsWith(prefix)); } };
  return { store, values, writes };
};

test("profiles count all approved artists and deduplicate normalized collaborator credits", () => {
  const row = event("first", "2024-01-01T02:00:00Z", "Duet", ["Artist", "ARTIST", "Guest"]);
  const rows = [row, row, event("second", "2024-01-02T02:00:00Z", "Solo"), event("rare", "2026-11-27T17:00:00Z", "Rare", ["One play"]), { ...event("private", "2026-11-27T17:00:00Z", "Private", ["Secret"]), privateSession: true }, event("future", "2030-01-01T12:00:00Z", "Future", ["Future"]), { ...event("kids", "2026-11-27T17:00:00Z"), track: musicTrack("Children", ["Kids"], { genres: ["kids music"] }) }, event("disney", "2026-11-27T17:00:00Z", "Theme", ["Disney"])];
  const original = JSON.stringify(rows), result = aggregate(rows), profile = result.profiles[artistProfileId("Artist")];
  assert.equal(result.directory.totalPlays, 3);
  assert.equal(result.directory.artists.length, 3);
  assert.equal(profile.plays, 2); assert.equal(profile.firstListen, "2023-12-31"); assert.equal(profile.lastListen, "2024-01-01");
  assert.equal(result.profiles[artistProfileId("Guest")].plays, 1);
  assert.equal(result.profiles[artistProfileId("One play")].plays, 1);
  assert.deepEqual(result.directory.artists[0].genres, ["christian", "indie rock"]);
  assert.equal(artistProfileId(" Artist "), artistProfileId("ARTIST"));
  assert.equal(JSON.stringify(rows), original);
  for (const forbidden of ["PRIVATE-RAW-REF", "rawRef", "privateSession", "2024-01-01T02", "Secret", '"Future"', "Children", '"Disney"']) assert.equal(JSON.stringify(result).includes(forbidden), false, forbidden);
});

test("all profile totals reconcile, album credits combine guests, and discovery/streaks use Eastern calendar dates", () => {
  const rows = [event("one", "2024-02-01T02:00:00Z", "One"), event("two", "2024-02-01T03:00:00Z", "One", ["Artist"], null), event("three", "2024-02-02T02:00:00Z", "Two", ["Artist", "Guest"]), event("four", "2024-02-03T02:00:00Z", "One"), event("five", "2025-04-01T16:00:00Z", "Three")];
  const { profiles } = aggregate(rows), p = profiles[artistProfileId("Artist")];
  assert.equal(p.plays, 5); assert.equal(p.tracks.length, 3); assert.equal(p.albums.length, 1); assert.equal(p.albums[0].tracks, 3);
  for (const values of [p.tracks, p.albums, p.months, p.years]) assert.equal(values.reduce((n, item) => n + item.plays, 0), 5);
  assert.equal(p.weekdays.reduce((a, b) => a + b, 0), 5); assert.equal(p.hours.reduce((a, b) => a + b, 0), 5); assert.equal(p.week.flat().reduce((a, b) => a + b, 0), 5);
  assert.equal(p.msPlayed, 240000); assert.equal(p.durationKnown, 4);
  assert.deepEqual(p.longestStreak, { days: 3, start: "2024-01-31", end: "2024-02-02" });
  assert.deepEqual(p.busiestDay, { date: "2024-01-31", plays: 2 });
  assert.equal(p.activeDays, 4); assert.equal(p.activeYears, 2);
  assert.deepEqual(p.months.map(item => item.distinctTracks), [1, 2, 3]);
  assert.equal(p.years.reduce((n, year) => n + year.firstPlays, 0), 3); assert.equal(p.years.reduce((n, year) => n + year.repeatPlays, 0), 2);
});

test("shared charts use artist lifetime calendar denominators and never infer unknown durations", () => {
  const p = aggregate([event("one", "2026-11-26T17:00:00Z"), event("two", "2026-11-27T18:00:00Z", "Other", ["Artist"], null)]).profiles[artistProfileId("Artist")];
  const data = artistProfileDataset(p, now.toISOString());
  assert.equal(data.stats.listeningTime?.days, 3);
  assert.equal(data.stats.listeningTime?.weekdayDays[3], 1);
  assert.equal(averageListeningTime(data, "hour", 12).average, 20000);
  assert.equal(averageListeningTime(data, "hour", 13).average, null);
  const unknown = aggregate([event("unknown", "2026-11-27T17:00:00Z", "Unknown", ["Artist"], null)]).profiles[artistProfileId("Artist")];
  assert.equal(unknown.durationKnown, 0); assert.equal(unknown.msPlayed, 0);
  assert.equal(averageListeningTime(artistProfileDataset(unknown, now.toISOString()), "weekday", 4).average, null);
});

test("publication registers complete profiles, includes popover links, omits affinity-only artists, and reuses unchanged files", async () => {
  const privateStore = memory(), publicStore = memory();
  await saveListens(privateStore.store, Array.from({ length: 110 }, (_, i) => event(`song-${i}`, "2026-11-27T17:00:00Z", `Song ${i}`)));
  await writeJson(privateStore.store, "public/spotify.json", { generatedAt: now.toISOString(), ranges: { short_term: { tracks: [], artists: [{ key: "affinity", name: "Affinity only", plays: 0, msPlayed: 0, image: null, url: null }] } }, playlists: [] });
  await publishMusic(privateStore.store, publicStore.store, now);
  const manifest = (await readJson<MusicManifest>(publicStore.store, "manifest.json"))!;
  const directory = (await readJson<MusicArtistDirectory>(publicStore.store, manifest.files.artists))!;
  assert.equal(directory.artists.length, 1); assert.equal(directory.artists[0].plays, 110);
  assert.equal(directory.artists[0].slug, "artist");
  const id = directory.artists[0].id, profile = (await readJson<MusicArtistProfile>(publicStore.store, manifest.files[`artist/${id}`]))!;
  assert.equal(profile.tracks.length, 110); assert.equal(profile.plays, 110);
  const hover = (await readJson<MusicEntityDataset>(publicStore.store, manifest.files.entities))!;
  assert.equal(hover.entities[musicEntityKey("artist", "Artist")].profileId, id);
  assert.equal(hover.entities[musicEntityKey("artist", "Artist")].profileSlug, "artist");
  assert.equal(profile.entities[musicEntityKey("artist", "Artist")].profileSlug, "artist");
  assert.equal(hover.entities[musicEntityKey("artist", "Affinity only")].profileId, undefined);
  publicStore.writes.length = 0;
  await publishMusic(privateStore.store, publicStore.store, new Date("2026-11-28T16:00:00Z"));
  const next = (await readJson<MusicManifest>(publicStore.store, "manifest.json"))!;
  assert.equal(next.files[`artist/${id}`], manifest.files[`artist/${id}`]);
  assert.equal(publicStore.writes.includes(manifest.files[`artist/${id}`]), false);
  assert.equal(publicStore.writes.at(-1), "manifest.json");
});

test("failed publication retains slug reservations when a competing artist gains more plays before retry", async () => {
  const privateStore = memory(), publicStore = memory();
  const first = "Shared Name", second = "Shared-Name";
  await saveListens(privateStore.store, [event("a", "2026-11-27T17:00:00Z", "Song", [first]), event("b", "2026-11-27T17:01:00Z", "Song", [first]), event("c", "2026-11-27T17:02:00Z", "Song", [second])]);
  const write = publicStore.store.set;
  let fail = true;
  publicStore.store.set = async (key, bytes) => {
    const value = JSON.parse(Buffer.from(bytes).toString("utf8"));
    if (fail && value.totalPlays !== undefined && Array.isArray(value.artists)) throw new Error("Publication interrupted");
    await write(key, bytes);
  };
  await assert.rejects(publishMusic(privateStore.store, publicStore.store, now), /Publication interrupted/);
  assert.equal(await readJson(publicStore.store, "manifest.json"), null);
  await saveListens(privateStore.store, Array.from({ length: 4 }, (_, i) => event(`extra-${i}`, "2026-11-27T18:00:00Z", "Other", [second])));
  fail = false;
  const published = await publishMusic(privateStore.store, publicStore.store, now);
  const directory = (await readJson<MusicArtistDirectory>(publicStore.store, published.manifest.files.artists))!;
  assert.equal(directory.artists[0].id, artistProfileId(second));
  assert.equal(directory.artists.find(artist => artist.id === artistProfileId(first))?.slug, "shared-name");
  assert.equal(directory.artists.find(artist => artist.id === artistProfileId(second))?.slug, "shared-name-2");
});

test("artist readers keep directory/profile revisions together and reject unsafe files and invalid profiles", async () => {
  const result = aggregate([event("a", "2026-11-27T17:00:00Z")]);
  const id = result.directory.artists[0].id, directoryFile = `datasets/${"a".repeat(24)}.json`, profileFile = `datasets/${"b".repeat(24)}.json`;
  const manifest = { version: 1, generatedAt: now.toISOString(), files: { artists: directoryFile, [`artist/${id}`]: profileFile } } as unknown as MusicManifest;
  const values: Record<string, unknown> = { "manifest.json": manifest, [directoryFile]: result.directory, [profileFile]: result.profiles[id] };
  const read = async <T,>(file: string) => values[file] as T;
  const collection = await readArtistCollection(read);
  assert.equal((await readArtistProfile(read, collection, id))?.plays, 1);
  assert.equal(await readArtistProfile(read, collection, "../secrets"), null);
  assert.equal(await readArtistProfile(read, collection, "c".repeat(24)), null);
  manifest.files[`artist/${id}`] = "../secrets";
  await assert.rejects(readArtistProfile(read, collection, id));
  manifest.files[`artist/${id}`] = profileFile;
  values[profileFile] = { ...result.profiles[id], id: "c".repeat(24) };
  await assert.rejects(readArtistProfile(read, collection, id));
  delete manifest.files.artists;
  await assert.rejects(readArtistCollection(read));
});

test("detailed catalog history is limited to the lifetime top 100, with complete counts for each eligible artist", () => {
  const rows = Array.from({ length: 101 }, (_, i) => event(`artist-${i}`, "2026-11-27T17:00:00Z", "Song", [`Artist ${String(i).padStart(3, "0")}`]));
  const result = aggregate(rows);
  assert.equal(Object.values(result.profiles).filter(profile => profile.catalog).length, 100);
  for (const artist of result.directory.artists) {
    const profile = result.profiles[artist.id];
    assert.equal(!!profile.catalog, artist.rank <= 100);
    if (profile.catalog) {
      assert.equal(Object.values(profile.catalog.tracks).flatMap(months => Object.values(months)).reduce((a, b) => a + b, 0), profile.plays);
      for (const album of profile.albums) assert.equal(profile.catalog.albums[album.key].tracks.reduce((sum, track) => sum + track.plays, 0), album.plays);
    }
  }
});

test("album concentration follows source album membership rather than the global track's album metadata", () => {
  const rows = Array.from({ length: 5 }, (_, i) => ({ ...event(`edition-${i}`, "2026-11-27T17:00:00Z"), track: musicTrack("Same recording", ["Artist"], { album: i < 2 ? "Original" : "Compilation", albumArtists: ["Artist"] }) }));
  const profile = aggregate(rows).profiles[artistProfileId("Artist")];
  assert.equal(profile.tracks.length, 1); assert.equal(profile.tracks[0].plays, 5);
  const albums = artistAlbumConcentration(profile);
  assert.deepEqual(albums.map(album => [album.name, album.plays, album.tracks[0].plays]), [["Compilation", 3, 3], ["Original", 2, 2]]);
  for (const album of albums) assert.equal(concentrationParts(album.tracks).flat().reduce((sum, track) => sum + track.plays, 0), album.plays);
});

test("artist soundtrack selects monthly leaders while retaining low counts, quiet months, and complete recording identities", () => {
  const rows = Array.from({ length: 6 }, (_, i) => Array.from({ length: 6 - i }, (_, n) => event(`jan-${i}-${n}`, "2026-01-15T17:00:00Z", `Track ${i}`))).flat();
  rows.push(event("march-rare", "2026-03-15T17:00:00Z", "Track 5"));
  const profile = aggregate(rows).profiles[artistProfileId("Artist")];
  const series = artistSoundtrackSeries(profile, "tracks", ["2026-01", "2026-02", "2026-03"]);
  assert.equal(series.length, 6);
  assert.deepEqual(series.find(line => line.name === "Track 5")?.plays, [1, 0, 1]);
  assert.ok(series.every(line => line.plays[1] === 0));
  for (const line of series) assert.equal(line.plays.reduce((a, b) => a + b, 0), profile.tracks.find(track => track.key === line.key)?.plays);
  const albumSeries = artistSoundtrackSeries(profile, "albums", ["2026-01", "2026-02", "2026-03"]);
  assert.deepEqual(albumSeries[0].plays, [21, 0, 1]);
  assert.deepEqual(artistSoundtrackSeries({ ...profile, catalog: undefined }, "tracks", ["2026-01"]), []);
});

test("artist concentration interpretation describes actual proportions and sparse recordings", () => {
  const sparse = aggregate([event("single", "2026-11-27T17:00:00Z", "Only song")]).profiles[artistProfileId("Artist")];
  assert.match(artistListeningInterpretation(sparse), /One song so far.*Only song/);
  const rows = [...Array.from({ length: 6 }, (_, i) => event(`favorite-${i}`, "2026-11-27T17:00:00Z", "Favorite")), ...Array.from({ length: 4 }, (_, i) => event(`other-${i}`, "2026-11-27T17:00:00Z", `Other ${i}`))];
  const profile = aggregate(rows).profiles[artistProfileId("Artist")];
  assert.match(artistListeningInterpretation(profile), /most of the heavy lifting/);
  assert.match(artistListeningInterpretation(profile), /60%/);
  assert.equal(concentrationParts(profile.tracks).flat().reduce((sum, track) => sum + track.plays, 0), profile.plays);
});
