import { strict as assert } from "node:assert";
import { test } from "node:test";
import { resolveArtistPage, resolveArtistRoute } from "../src/lib/music/artist-page-data.ts";
import { readPublicArtistData } from "../src/lib/music/artist-runtime.ts";
import type { ArtistReader } from "../src/lib/music/artist-data.ts";
import { createArtistCollectionCache } from "../src/lib/music/artist-data.ts";
import type { MusicArtistDirectory, MusicArtistSummary } from "../src/lib/music/types.ts";

const artist = (id: string, name: string): MusicArtistSummary => ({ id: id.repeat(24), slug: name.toLowerCase().replaceAll(" ", "-"), name, genres: [], image: null, url: null, plays: 1, rank: 1 });
const saved = artist("a", "Prebuilt artist"), added = artist("b", "Newly published artist");
const file = `datasets/${"c".repeat(24)}.json`;
function liveReader() {
  const reads: string[] = [];
  const directory: MusicArtistDirectory = { version: 1, timezone: "America/New_York", totalPlays: 2, artists: [saved, added] };
  const read: ArtistReader = async <T,>(key: string) => {
    reads.push(key);
    assert.ok(key === "manifest.json" || key === file);
    return (key === "manifest.json" ? { version: 1, files: { artists: file } } : directory) as T;
  };
  return { read, reads };
}

test("prebuilt artists retain their saved metadata without a runtime lookup", async () => {
  const { read, reads } = liveReader();
  assert.equal(await resolveArtistPage(saved.id, [saved], read), saved);
  assert.equal(await resolveArtistRoute(saved.slug!, [saved], read), saved);
  assert.deepEqual(reads, []);
});

test("a public artist absent from the build snapshot resolves through the latest approved directory", async () => {
  const { read, reads } = liveReader();
  assert.equal(await resolveArtistPage(added.id, [saved], read), added);
  assert.deepEqual(reads, ["manifest.json", file]);
});

test("a new canonical slug resolves from the live directory without changing its stable profile ID", async () => {
  const { read, reads } = liveReader();
  assert.equal(await resolveArtistRoute(added.slug!, [saved], read), added);
  assert.deepEqual(reads, ["manifest.json", file]);
});

test("unknown IDs and slugs return no page and malformed segments never query the public store", async () => {
  const { read, reads } = liveReader();
  assert.equal(await resolveArtistPage("d".repeat(24), [saved], read), null);
  assert.equal(await resolveArtistRoute("unknown-artist", [saved], read), null);
  reads.length = 0;
  for (const id of ["", "../private", "not-an-id", "b".repeat(25), "B".repeat(24)]) assert.equal(await resolveArtistPage(id, [saved], read), null);
  for (const id of ["", "../private", "-artist", "artist-", "artist--name", "ARTIST", "日本語", "B".repeat(24)]) assert.equal(await resolveArtistRoute(id, [saved], read), null);
  assert.deepEqual(reads, []);
});

test("an unavailable public directory propagates its error instead of producing a false 404", async () => {
  const unavailable = new Error("Public store temporarily unavailable");
  await assert.rejects(resolveArtistPage(added.id, [saved], async () => { throw unavailable; }), error => error === unavailable);
  await assert.rejects(resolveArtistRoute(added.slug!, [saved], async () => { throw unavailable; }), error => error === unavailable);
});

test("the runtime reader rejects private and arbitrary filenames before accessing storage", async () => {
  for (const key of ["raw/history.json", "catalog/artist_images.json", "state/artist-slugs.json", "secrets/spotify.json", "../manifest.json", "datasets/not-a-hash.json"]) await assert.rejects(readPublicArtistData(key), /Invalid public artist filename/);
});

test("a newly published artist bypasses a recent browser collection that does not contain its ID", async () => {
  let published = false, manifests = 0;
  const second = `datasets/${"d".repeat(24)}.json`;
  const read: ArtistReader = async <T,>(key: string) => {
    if (key === "manifest.json") { manifests++; return { version: 1, files: { artists: published ? second : file } } as T; }
    return { version: 1, totalPlays: key === second ? 2 : 1, artists: key === second ? [saved, added] : [saved] } as T;
  };
  const cache = createArtistCollectionCache(read, () => 1000);
  const original = await cache.load();
  published = true;
  assert.equal(await cache.load(false, saved.id), original);
  assert.equal(manifests, 1);
  assert.equal((await cache.load(false, added.id)).directory.artists.some(artist => artist.id === added.id), true);
  assert.equal(manifests, 2);
});

test("browser collection retries deduplicate requests and recover without retaining a rejected promise", async () => {
  const { read, reads } = liveReader();
  let failed = true;
  const cache = createArtistCollectionCache(async <T,>(key: string) => { if (failed) throw new Error("Offline"); return read<T>(key); }, () => 1000);
  await assert.rejects(cache.load(), /Offline/);
  failed = false;
  const [one, two] = await Promise.all([cache.load(), cache.load()]);
  assert.equal(one, two);
  assert.deepEqual(reads, ["manifest.json", file]);
  cache.invalidate();
  await cache.load();
  assert.deepEqual(reads, ["manifest.json", file, "manifest.json", file]);
});
