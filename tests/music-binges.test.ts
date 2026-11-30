import { test } from "node:test";
import assert from "node:assert/strict";
import { aggregateBinges } from "../src/lib/music/binges.ts";
import { spotifyListen } from "../src/lib/music/normalize.ts";

test("binges use approved 45-second forward skips and publish only 30-day aggregates", () => {
  const reasons = new Map<string, string>();
  const listens = Array.from({ length: 26 }, (_, i) => {
    const row = spotifyListen({ ts: new Date(Date.UTC(2024, 0, 1, i * 4)).toISOString(), ms_played: (i === 10 || i === 11) ? 10000 : 180000, master_metadata_track_name: "Song", master_metadata_album_artist_name: "Artist", spotify_track_uri: "spotify:track:abc" }, "private#history")!;
    reasons.set(row.id, (i === 10 || i === 11) ? "fwdbtn" : "trackdone"); return row;
  });
  const later = spotifyListen({ ts: "2024-05-01T12:00:00Z", ms_played: 180000, master_metadata_track_name: "Other", master_metadata_album_artist_name: "Artist" }, "private#history")!;
  reasons.set(later.id, "trackdone");
  const data = aggregateBinges([...listens, later], reasons, new Date("2025-01-01T00:00:00Z"));
  assert.equal(data.tracks.length, 1);
  assert.equal(data.tracks[0].bingeScore, 21);
  const buckets = data.tracks[0].buckets;
  assert.deepEqual(buckets.find(bucket => bucket.start === "2024-01-01"), { start: "2024-01-01", score: 21, plays: 26, skips: 2 });
  assert.equal(aggregateBinges([...listens.slice(0, 25), later], reasons, new Date("2025-01-01T00:00:00Z")).tracks.length, 0);
  assert.deepEqual(buckets[0], { start: "2020-01-01", score: 0, plays: 0, skips: 0 });
  assert.ok(Date.parse(buckets.at(-1)!.start) <= Date.parse("2025-01-01T00:00:00Z"));
  assert.ok(Date.parse(buckets.at(-1)!.start) > Date.parse("2024-12-02T00:00:00Z"));
  assert.equal(buckets.at(-1)!.score, 0);
  assert.doesNotMatch(JSON.stringify(data), /private|reason_end|playedAt/);
  const kids = listens.map(row => ({ ...row, track: { ...row.track, genres: ["kids"] } }));
  assert.equal(aggregateBinges([...kids, later], reasons, new Date("2025-01-01T00:00:00Z")).tracks.length, 0);
  assert.equal(aggregateBinges([...listens, later], new Map(), new Date("2025-01-01T00:00:00Z")).tracks.length, 0);
});


test("a separate later period at 90% of the binge score disqualifies the song", () => {
  const reasons = new Map<string, string>();
  const listen = (title: string, date: Date) => {
    const row = spotifyListen({ ts: date.toISOString(), ms_played: 180000, master_metadata_track_name: title, master_metadata_album_artist_name: "Artist", spotify_track_uri: `spotify:track:${title}` }, "private#history")!;
    reasons.set(row.id, "trackdone"); return row;
  };
  const first = Array.from({ length: 21 }, (_, i) => listen("Song", new Date(Date.UTC(2024, 0, 1, i))));
  const repeated = Array.from({ length: 19 }, (_, i) => listen("Song", new Date(Date.UTC(2024, 6, 1, i))));
  const coverage = listen("Other", new Date("2025-01-01T00:00:00Z"));
  const now = new Date("2025-02-01T00:00:00Z");
  assert.equal(aggregateBinges([...first, ...repeated.slice(0, 18), coverage], reasons, now).tracks.length, 1);
  assert.equal(aggregateBinges([...first, ...repeated, coverage], reasons, now).tracks.length, 0);
});

test("only the immediately preceding period may approach the peak", () => {
  const reasons = new Map<string, string>();
  const make = (offset: number, hour: number, title = "Song") => {
    const row = spotifyListen({ ts: new Date(Date.UTC(2024, 2, 1 + offset, hour)).toISOString(), ms_played: 180000, master_metadata_track_name: title, master_metadata_album_artist_name: "Artist", spotify_track_uri: `spotify:track:${title}` }, "private#history")!;
    reasons.set(row.id, "trackdone"); return row;
  };
  const peak = Array.from({ length: 21 }, (_, i) => make(0, i));
  const adjacent = Array.from({ length: 19 }, (_, i) => make(-29, i));
  const older = Array.from({ length: 19 }, (_, i) => make(-61, i));
  const coverage = make(150, 0, "Other");
  const now = new Date("2025-01-01T00:00:00Z");
  assert.equal(aggregateBinges([...peak, ...adjacent, coverage], reasons, now).tracks.length, 1);
  assert.equal(aggregateBinges([...peak, ...older, coverage], reasons, now).tracks.length, 0);
});

test("a song is excluded when its average post-binge period score exceeds two", () => {
  const reasons = new Map<string, string>();
  const make = (day: number, hour: number, title = "Song") => {
    const row = spotifyListen({ ts: new Date(Date.UTC(2020, 5, 1 + day, hour)).toISOString(), ms_played: 180000, master_metadata_track_name: title, master_metadata_album_artist_name: "Artist", spotify_track_uri: `spotify:track:${title}` }, "private#history")!;
    reasons.set(row.id, "trackdone"); return row;
  };
  const peak = Array.from({ length: 21 }, (_, i) => make(0, i));
  const steady = Array.from({ length: 19 }, (_, i) => [make((i + 1) * 30, 0), make((i + 1) * 30, 1)]).flat();
  const coverage = make(500, 0, "Other");
  const now = new Date("2022-01-01T00:00:00Z");
  const atLimit = aggregateBinges([...peak, ...steady, coverage], reasons, now);
  assert.equal(atLimit.tracks.length, 1);
  const following = atLimit.tracks[0].buckets.slice(atLimit.tracks[0].buckets.findIndex(bucket => bucket.start === atLimit.tracks[0].bingeStart) + 1);
  assert.equal(following.reduce((sum, bucket) => sum + bucket.score, 0), 2 * following.length);
  assert.equal(aggregateBinges([...peak, ...steady, make(100, 0), coverage], reasons, now).tracks.length, 0);
});
