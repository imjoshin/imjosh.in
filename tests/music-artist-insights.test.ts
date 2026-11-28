import test from "node:test";
import assert from "node:assert/strict";
import { aggregateArtistProfiles, artistProfileId } from "../src/lib/music/artist-profiles.ts";
import { aggregateEntities } from "../src/lib/music/entities.ts";
import { artistObsessions, artistYearFavorites } from "../src/lib/music/artist-insights.ts";
import { musicTrack, spotifyListen } from "../src/lib/music/normalize.ts";
import type { Listen } from "../src/lib/music/types.ts";

const now = new Date("2026-11-28T17:00:00Z");
let serial = 0;
function row(year: number, title: string, album: string | null = "Album", month = "06"): Listen {
  const at = `${year}-${month}-15T17:00:00Z`;
  return { ...spotifyListen({ ts: at, master_metadata_track_name: title, master_metadata_album_artist_name: "Artist", ms_played: 60000 }, "PRIVATE-TEST-SOURCE")!, id: `insight-${serial++}`, track: musicTrack(title, ["Artist"], { album, albumArtists: ["Artist"], genres: ["indie rock"] }) };
}
function profile(rows: Listen[]) {
  return aggregateArtistProfiles(rows, aggregateEntities(rows, [], [], now).entities, {}, now).profiles[artistProfileId("Artist")];
}

test("obsessions count distinct positive months and choose the most-played source album", () => {
  const data = profile([row(2025, "Shared song", "Original", "01"), row(2025, "Shared song", "Compilation", "01"), row(2025, "Shared song", "Compilation", "03"), row(2025, "Shared song", "Compilation", "03"), row(2025, "Rarity", null)]);
  const shared = data.tracks.find(track => track.name === "Shared song")!;
  data.catalog!.tracks[shared.key]["2025-04"] = 0;
  const points = artistObsessions(data);
  assert.equal(points.length, 2);
  assert.deepEqual(points.map(point => [point.name, point.plays, point.activeMonths, point.album?.name || null]), [["Shared song", 4, 2, "Compilation"], ["Rarity", 1, 1, null]]);
  assert.deepEqual(artistObsessions({ ...data, catalog: undefined }), []);
});

test("yearly album favorites require five distinct songs within that year, rather than five plays or lifetime songs", () => {
  const rows: Listen[] = [];
  for (let i = 0; i < 5; i++) for (let repeat = 0; repeat < 2; repeat++) rows.push(row(2024, `Album track ${i}`, "Deep listen"));
  for (let i = 0; i < 40; i++) rows.push(row(2024, "One hit", "Single"));
  for (let i = 0; i < 4; i++) for (let repeat = 0; repeat < 3; repeat++) rows.push(row(2025, `Album track ${i}`, "Deep listen"));
  for (let i = 0; i < 5; i++) rows.push(row(2025, `Other track ${i}`, "Another album"));
  const data = profile(rows), years = artistYearFavorites(data, 2026);
  assert.deepEqual(years.map(item => item.year), ["2026", "2025", "2024"]);
  assert.equal(years[0].track, null); assert.equal(years[0].album, null);
  assert.equal(years[2].track?.name, "One hit"); assert.equal(years[2].track?.plays, 40);
  assert.equal(years[2].album?.name, "Deep listen"); assert.equal(years[2].album?.plays, 10); assert.equal(years[2].album?.tracks, 5);
  assert.equal(years[1].album?.name, "Another album"); assert.equal(years[1].album?.plays, 5);
});

test("album years retain source membership for recordings that also appear on other releases", () => {
  const rows: Listen[] = [];
  for (let i = 0; i < 5; i++) rows.push(row(2024, `Song ${i}`, "Original"));
  for (let i = 0; i < 30; i++) rows.push(row(2024, "Song 0", "Compilation"));
  const data = profile(rows), favorite = artistYearFavorites(data, 2024)[0];
  assert.equal(favorite.track?.plays, 31);
  assert.equal(favorite.album?.name, "Original"); assert.equal(favorite.album?.plays, 5);
  for (const album of data.albums) {
    const years = data.catalog!.albums[album.key].years!;
    assert.equal(Object.values(years).flatMap(year => Object.values(year)).reduce((sum, plays) => sum + plays, 0), album.plays);
  }
});

test("yearly favorites use Eastern boundaries and deterministic recording ties", () => {
  const boundary = row(2026, "Boundary song"); boundary.playedAt = "2026-01-01T02:00:00Z";
  const data = profile([boundary, row(2025, "Another song")]);
  const years = artistYearFavorites(data, 2026);
  assert.equal(years[0].track, null);
  const expected = [...data.tracks].sort((a, b) => a.key.localeCompare(b.key))[0];
  assert.equal(years[1].track?.key, expected.key);
  assert.equal(years[1].track?.plays, 1);
});

test("legacy profiles keep track favorites without inventing annual album breadth", () => {
  const data = profile([row(2025, "A song")]);
  for (const album of Object.values(data.catalog!.albums)) delete album.years;
  const year = artistYearFavorites(data, 2025)[0];
  assert.equal(year.track?.name, "A song"); assert.equal(year.album, null); assert.equal(year.albumDetailsAvailable, false);
  assert.deepEqual(artistYearFavorites({ ...data, catalog: undefined }, 2025), []);
});
