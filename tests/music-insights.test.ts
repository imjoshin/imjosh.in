import assert from "node:assert/strict";
import { test } from "node:test";
import { aggregateMusic } from "../src/lib/music/aggregate.ts";
import { musicTrack, spotifyListen } from "../src/lib/music/normalize.ts";
import { isDisneyMusic } from "../src/lib/music/genres.ts";
import type { Listen } from "../src/lib/music/types.ts";

function play(id: string, title: string, at: string, artists = ["Artist"], extra: Partial<Listen> = {}): Listen {
  return { ...spotifyListen({ ts: at, master_metadata_track_name: title, master_metadata_album_artist_name: artists[0], ms_played: 1000 }, "PRIVATE-SOURCE")!, id, track: musicTrack(title, artists), ...extra };
}
const now = new Date("2025-12-31T20:00:00Z");
const anchors = () => Array.from({ length: 20 }, (_, rank) => Array.from({ length: 10 }, (_, i) => play(`favorite:${rank}:${i}`, `Favorite ${rank}`, `2025-06-01T12:${String(rank).padStart(2, "0")}:${String(i).padStart(2, "0")}Z`))).flat();

test("period top twenty takes priority, first three plays are new, and the fourth is familiar", () => {
  const rows = [...anchors(), ...Array.from({ length: 4 }, (_, i) => play(`new:${i}`, "A discovery", `2025-01-0${i + 2}T12:00:00Z`))];
  const original = JSON.stringify(rows), { datasets } = aggregateMusic(rows, now);
  const view = datasets["all/2025"].stats.insights!;
  assert.equal(view.topTracks.length, 20);
  assert.deepEqual(view.buckets[0].mix, [0, 1, 3]);
  assert.deepEqual(view.buckets[5].mix, [200, 0, 0]);
  for (const data of Object.values(datasets)) {
    const insights = data.stats.insights!;
    for (const bucket of insights.buckets) {
      assert.equal(bucket.mix.reduce((sum, n) => sum + n, 0), bucket.plays);
      assert.equal(bucket.memory.reduce((sum, n) => sum + n, 0), bucket.plays);
    }
    assert.equal(insights.buckets.reduce((sum, b) => sum + b.plays, 0), data.stats.plays);
    assert.equal(insights.week.flat().reduce((sum, n) => sum + n, 0), data.stats.plays);
  }
  assert.equal(JSON.stringify(rows), original);
});

test("prior plays cross year and platform boundaries, while period ranking is per track", () => {
  const old = [play("old:1", "Other song", "2024-01-01T12:00:00Z"), play("old:2", "Other song", "2024-01-02T12:00:00Z", ["Artist"], { platform: "google-play-music", source: "takeout" })];
  const rows = [...anchors(), ...old, play("third", "Other song", "2025-01-02T12:00:00Z"), play("fourth", "Other song", "2025-01-03T12:00:00Z")];
  const view = aggregateMusic(rows, now).datasets["all/2025"].stats.insights!;
  assert.deepEqual(view.buckets[0].mix, [0, 1, 1]);
  assert.equal(view.artists[0].tracks.find(t => t.name === "Other song")!.plays, 2);
  assert.equal(view.topTracks.some(t => t.name === "Other song"), false);
});

test("equal timestamps do not impose a false order and ties at twentieth place are deterministic", () => {
  const rows = [...anchors(), ...["a", "b", "c"].map(id => play(id, "Simultaneous", "2025-01-02T12:00:00Z")), play("later", "Simultaneous", "2025-01-02T13:00:00Z")];
  assert.deepEqual(aggregateMusic(rows, now).datasets["all/2025"].stats.insights!.buckets[0].mix, [0, 1, 3]);
  const tied = Array.from({ length: 21 }, (_, i) => play(`tie:${i}`, `Track ${i}`, "2025-01-02T12:00:00Z"));
  assert.deepEqual(aggregateMusic(tied, now).datasets["all/2025"].stats.insights, aggregateMusic([...tied].reverse(), now).datasets["all/2025"].stats.insights);
});

test("memory ages at each play month and crosses the one, three, and five-year boundaries", () => {
  const rows = [
    play("a:0", "One year", "2024-02-01T12:00:00Z"), play("a:1", "One year", "2025-01-01T12:00:00Z"), play("a:2", "One year", "2025-02-01T12:00:00Z"),
    play("b:0", "Three years", "2022-02-01T12:00:00Z"), play("b:1", "Three years", "2025-01-01T12:00:00Z"), play("b:2", "Three years", "2025-02-01T12:00:00Z"),
    play("c:0", "Five years", "2020-02-01T12:00:00Z"), play("c:1", "Five years", "2025-01-01T12:00:00Z"), play("c:2", "Five years", "2025-02-01T12:00:00Z"),
  ];
  const view = aggregateMusic(rows, now).datasets["all/2025"].stats.insights!;
  assert.deepEqual(view.buckets[0].memory, [1, 1, 1, 0]);
  assert.deepEqual(view.buckets[1].memory, [0, 1, 1, 1]);
});

test("the weekly grid uses Eastern time through the DST fold and preserves quiet calendar days", () => {
  const rows = [play("fold:1", "Song", "2025-11-02T05:30:00Z"), play("fold:2", "Song", "2025-11-02T06:30:00Z")];
  const { datasets } = aggregateMusic(rows, new Date("2025-11-30T17:00:00Z"));
  const data = datasets["all/30d"];
  assert.equal(data.stats.insights!.week[6][1], 2);
  assert.equal(data.stats.listeningTime!.weekdayDays[6], 5);
  assert.equal(data.stats.insights!.buckets.filter(b => b.plays === 0).length, data.stats.insights!.buckets.length - 1);
  assert.equal(datasets["all/all"].stats.insights!.granularity, "year");
});

test("artist segments retain every song, credit collaborations once, and exclude private or ineligible records", () => {
  const rows = Array.from({ length: 15 }, (_, i) => play(`catalog:${i}`, `Song ${i}`, "2025-06-01T12:00:00Z", ["Artist", "Guest", "Artist"]));
  rows.push(play("kids", "PRIVATE-KIDS", "2025-06-01T12:00:00Z", ["Kids"], { track: musicTrack("PRIVATE-KIDS", ["Kids"], { genres: ["kids music"] }) }), play("private", "PRIVATE-SESSION", "2025-06-01T12:00:00Z", ["Artist"], { privateSession: true }), play("future", "PRIVATE-FUTURE", "2026-01-01T12:00:00Z"), play("disney", 'Song - From "Tangled"', "2025-06-01T12:00:00Z"));
  const view = aggregateMusic(rows, now).datasets["all/2025"].stats.insights!;
  assert.equal(view.artists.length, 2);
  for (const artist of view.artists) {
    assert.equal(artist.plays, 15); assert.equal(artist.tracks.length, 15);
    assert.equal(artist.tracks.slice(5).reduce((sum, t) => sum + t.plays, 0), 10);
    assert.equal(artist.tracks.reduce((sum, t) => sum + t.plays, 0), artist.plays);
  }
  const json = JSON.stringify(view);
  for (const field of ["PRIVATE", "playedAt", "rawRef", "msPlayed", "platformId"]) assert.equal(json.includes(field), false);
});

test("explicit soundtrack sources share the public Disney filter without altering ordinary titles or albums", () => {
  for (const title of ['Song - From "Tangled"', 'Song - From "Wreck-It Ralph"/Soundtrack Version', 'Song - From "Moana"']) assert.ok(isDisneyMusic({ title, artists: ["Artist"] }));
  assert.ok(isDisneyMusic({ title: 'Song - From "Somewhere"', album: "Moana", artists: ["Artist"] }));
  assert.equal(isDisneyMusic({ title: "A wish from me", album: "Brave", artists: ["Artist"] }), false);
});
