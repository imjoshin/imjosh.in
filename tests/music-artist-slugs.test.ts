import { strict as assert } from "node:assert";
import { test } from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ARTIST_SLUGS_FILE, ARTIST_SLUGS_LOCK, artistSlugBase, assignArtistSlugs, parseArtistSlugRegistry, saveArtistSlugs } from "../scripts/music/artist-slugs.ts";
import { artistPath, isArtistSlug } from "../src/lib/music/artist-routes.ts";
import { validateArtistDirectory } from "../src/lib/music/artist-data.ts";
import { localStore, readJson, writeJson, type MusicStore } from "../scripts/music/store.ts";
import type { MusicArtistDirectory, MusicArtistSummary } from "../src/lib/music/types.ts";

const artist = (id: string, name: string, plays = 1): MusicArtistSummary => ({ id: id.repeat(24), name, plays, rank: 1, genres: [], image: null, url: null });
const directory = (artists: MusicArtistSummary[]): MusicArtistDirectory => ({ version: 1, timezone: "America/New_York", totalPlays: artists.reduce((sum, artist) => sum + artist.plays, 0), artists });
const memory = () => {
  const values = new Map<string, Uint8Array>(), writes: string[] = [];
  const store: MusicStore = { async get(key) { return values.get(key) || null; }, async set(key, value) { writes.push(key); values.set(key, value); }, async list(prefix) { return [...values.keys()].filter(key => key.startsWith(prefix)); } };
  return { store, values, writes };
};

test("ASCII name slugs transliterate automatically, normalize punctuation, and avoid empty and ID-shaped routes", () => {
  const id = "a".repeat(24);
  for (const [name, expected] of [[" Owl City ", "owl-city"], ["Artist & Friends", "artist-and-friends"], ["Don't Stop’s", "dont-stops"], ["AC/DC... Live!", "ac-dc-live"], ["BØRNS", "borns"], ["Daði Freyr", "dadi-freyr"], ["你好", "ni-hao"], ["!!!", `artist-${id}`], ["", `artist-${id}`], [id, `artist-${id}`]]) {
    assert.equal(artistSlugBase(name, id), expected, name);
  }
  for (const name of ["Hillsong 日本語", "渡辺翔太", "ピンキッツ"]) assert.ok(isArtistSlug(artistSlugBase(name, id)));
  assert.equal(artistPath(id, "owl-city"), "/music/artists/owl-city/");
  assert.equal(artistPath(id), `/music/artists/${id}/`);
  assert.equal(artistPath(id, "../unsafe"), `/music/artists/${id}/`);
});

test("duplicate slug names use plays then stable ID, independent of directory order", () => {
  const a = artist("a", "Same Name", 10), b = artist("b", "Same-Name", 30), c = artist("c", "Same.Name", 10);
  const result = assignArtistSlugs([c, a, b]);
  assert.deepEqual(result.slugs, { [a.id]: "same-name-2", [b.id]: "same-name", [c.id]: "same-name-3" });
  assert.deepEqual(assignArtistSlugs([b, a, c]), result);
  const natural = artist("d", "Same Name 2");
  const reserved = assignArtistSlugs([a, b, c, natural]);
  assert.equal(reserved.slugs[natural.id], "same-name-2");
  assert.equal(reserved.slugs[a.id], "same-name-3");
  assert.equal(reserved.slugs[c.id], "same-name-4");
});

test("assignments survive ranking and label changes, newcomers, removals, and reappearance", () => {
  const a = artist("a", "Shared", 10), b = artist("b", "Shared!", 2), c = artist("c", "Shared?", 1000);
  const first = assignArtistSlugs([a, b]);
  const second = assignArtistSlugs([{ ...a, name: "New display label", plays: 1 }, { ...b, plays: 100 }, c], first);
  assert.equal(second.slugs[a.id], "shared");
  assert.equal(second.slugs[b.id], "shared-2");
  assert.equal(second.slugs[c.id], "shared-3");
  const removed = assignArtistSlugs([c], second);
  assert.deepEqual(removed, second);
  assert.deepEqual(assignArtistSlugs([a, b, c], removed), second);
});

test("published routes bootstrap the registry and conflicting or corrupt assignments fail closed", () => {
  const a = { ...artist("a", "Renamed"), slug: "original" }, b = { ...artist("b", "Other"), slug: "other" };
  const registry = assignArtistSlugs([a, b], undefined, [a, b]);
  assert.equal(registry.slugs[a.id], "original");
  assert.throws(() => assignArtistSlugs([a], registry, [{ ...a, slug: "changed" }]), /conflicts/);
  assert.throws(() => assignArtistSlugs([a, b], registry, [{ ...b, slug: "original" }]), /conflicts/);
  for (const value of [null, {}, { version: 2, slugs: {} }, { version: 1, slugs: [] }, { version: 1, slugs: { invalid: "artist" } }, { version: 1, slugs: { [a.id]: "../unsafe" } }, { version: 1, slugs: { [a.id]: a.id } }, { version: 1, slugs: { [a.id]: "shared", [b.id]: "shared" } }]) assert.throws(() => parseArtistSlugRegistry(value));
});

test("legacy directories remain readable and assigned canonical slugs must be unique and safe", () => {
  const a = artist("a", "Artist");
  assert.equal(validateArtistDirectory(directory([a])).artists[0], a);
  for (const slug of ["", "Uppercase", "../unsafe", "a".repeat(24)]) assert.throws(() => validateArtistDirectory(directory([{ ...a, slug }])));
  assert.throws(() => validateArtistDirectory(directory([{ ...a, slug: "same" }, { ...artist("b", "Other"), slug: "same" }])));
  assert.throws(() => validateArtistDirectory(directory([a, a])));
});

test("publication saves reservations privately before release, retries unchanged, and retains removed routes", async () => {
  const privateStore = memory(), publicStore = memory(), a = artist("a", "Shared", 10), b = artist("b", "Shared!", 2);
  const first = await saveArtistSlugs(privateStore.store, publicStore.store, directory([a, b]));
  assert.deepEqual(first.artists.map(artist => artist.slug), ["shared", "shared-2"]);
  assert.deepEqual(publicStore.writes, []);
  privateStore.writes.length = 0;
  assert.deepEqual(await saveArtistSlugs(privateStore.store, publicStore.store, directory([a, b])), first);
  assert.deepEqual(privateStore.writes, [], "unchanged retries do not rewrite the registry");
  await saveArtistSlugs(privateStore.store, publicStore.store, directory([a]));
  const registry = await readJson<{ slugs: Record<string, string> }>(privateStore.store, ARTIST_SLUGS_FILE);
  assert.equal(registry?.slugs[b.id], "shared-2");
  const prior = `datasets/${"c".repeat(24)}.json`;
  await writeJson(publicStore.store, prior, first);
  const freshPrivate = memory();
  const bootstrapped = await saveArtistSlugs(freshPrivate.store, publicStore.store, directory([{ ...a, name: "Changed" }]), prior);
  assert.equal(bootstrapped.artists[0].slug, "shared");
  assert.equal((await readJson<{ slugs: Record<string, string> }>(freshPrivate.store, ARTIST_SLUGS_FILE))?.slugs[b.id], "shared-2");
  await assert.rejects(saveArtistSlugs(freshPrivate.store, publicStore.store, directory([a]), `datasets/${"d".repeat(24)}.json`), /unavailable/);
  await writeJson(freshPrivate.store, ARTIST_SLUGS_FILE, null);
  // A JSON null is corruption, not an absent registry.
  await assert.rejects(saveArtistSlugs(freshPrivate.store, publicStore.store, directory([a])), /registry/);
});

test("store locking protects concurrent writers and always releases after failure", async () => {
  const root = await mkdtemp(join(tmpdir(), "artist-slugs-"));
  try {
    const one = localStore(root), two = localStore(root), pub = memory(), a = artist("a", "Shared");
    // A full production pull can copy a released Netlify lease into local state.
    // Local filesystem lock markers must neither conflict with it nor be exported.
    await writeJson(one, ARTIST_SLUGS_LOCK, { expiresAt: 0 });
    const release = await one.acquireLock!(ARTIST_SLUGS_LOCK, 60000);
    assert.ok(release);
    assert.deepEqual(await readJson(one, ARTIST_SLUGS_LOCK), { expiresAt: 0 });
    assert.ok(!(await one.list("state/")).includes(`${ARTIST_SLUGS_LOCK}.lock`));
    await assert.rejects(saveArtistSlugs(two, pub.store, directory([a])), /locked/);
    await release();
    await one.set(ARTIST_SLUGS_FILE, Buffer.from("invalid JSON"));
    await assert.rejects(saveArtistSlugs(two, pub.store, directory([a])), SyntaxError);
    const released = await one.acquireLock!(ARTIST_SLUGS_LOCK, 60000);
    assert.ok(released); await released();
    await writeJson(one, ARTIST_SLUGS_FILE, { version: 1, slugs: {} });
    assert.equal((await saveArtistSlugs(two, pub.store, directory([a]))).artists[0].slug, "shared");
  } finally { await rm(root, { recursive: true, force: true }); }
});
