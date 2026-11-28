import { strict as assert } from "node:assert";
import { test } from "node:test";
import { preparePublicMusic } from "../scripts/music/prepare.ts";
import { digest } from "../src/lib/music/normalize.ts";
import { readJson, writeJson, type MusicStore } from "../scripts/music/store.ts";
import type { MusicArtistDirectory, MusicManifest } from "../src/lib/music/types.ts";

function fixture() {
  const values = new Map<string, Uint8Array>(), writes: string[] = [];
  const store: MusicStore = { async get(key) { return values.get(key) || null; }, async set(key, value) { writes.push(key); values.set(key, value); }, async list() { throw new Error("Preparation must not scan a private archive"); } };
  const directory: MusicArtistDirectory = { version: 1, timezone: "America/New_York", totalPlays: 1, artists: [{ id: "a".repeat(24), slug: "artist", name: "Artist", genres: [], image: null, url: null, plays: 1, rank: 1 }] };
  const remote = new Map<string, Uint8Array>();
  const dataset = (value: object) => { const bytes = Buffer.from(JSON.stringify(value)), file = `datasets/${digest(bytes).slice(0, 24)}.json`; remote.set(file, bytes); return file; };
  const manifest: MusicManifest = { version: 1, generatedAt: "2026-11-28T12:00:00Z", timezone: directory.timezone, periods: ["all"], platforms: [], notes: [], files: { artists: dataset(directory), all: dataset({ plays: 1 }) } };
  const requests: string[] = [], delays: number[] = [];
  const fetcher: typeof fetch = async url => {
    assert.equal(new URL(String(url)).origin, "https://imjoshin.netlify.app");
    const file = new URL(String(url)).searchParams.get("file")!;
    requests.push(file);
    const bytes = file === "manifest.json" ? Buffer.from(JSON.stringify(manifest)) : remote.get(file);
    return bytes ? new Response(bytes as BodyInit) : new Response(null, { status: 404 });
  };
  const options = { fetch: fetcher, async sleep(ms: number) { delays.push(ms); } };
  return { store, values, writes, directory, manifest, remote, dataset, requests, delays, options };
}

test("cold build prepares one complete public revision with a nonempty artist directory and manifest last", async () => {
  const f = fixture();
  // Duplicate manifest references must not download the same immutable file twice.
  f.manifest.files.alias = f.manifest.files.all;
  assert.deepEqual(await preparePublicMusic(f.store, f.options), { datasets: 2, downloaded: 2, artists: 1 });
  assert.deepEqual(await readJson(f.store, "manifest.json"), f.manifest);
  assert.equal(f.writes.at(-1), "manifest.json");
  assert.equal(f.requests.filter(file => file === f.manifest.files.all).length, 1);
  assert.ok(f.requests.every(file => file === "manifest.json" || file.startsWith("datasets/")));
  f.requests.length = 0;
  assert.deepEqual(await preparePublicMusic(f.store, { fetch: async () => { throw new Error("Offline"); } }), { datasets: 2, downloaded: 0, artists: 1 });
});

test("Netlify builds read only the public blob snapshot without depending on the live website", async () => {
  const f = fixture(), reads: string[] = [];
  const source = { async get(file: string) {
    reads.push(file);
    return file === "manifest.json" ? Buffer.from(JSON.stringify(f.manifest)) : f.remote.get(file) || null;
  } };
  await preparePublicMusic(f.store, { source, fetch: async () => { throw new Error("Live site is unreachable"); } });
  assert.deepEqual(reads.sort(), ["manifest.json", ...Object.values(f.manifest.files)].sort());
  assert.deepEqual(await readJson(f.store, "manifest.json"), f.manifest);
});

test("transient network and rate-limit failures retry without replacing the public collection", async () => {
  const f = fixture();
  let attempt = 0;
  const fetcher: typeof fetch = async (url, init) => {
    if (new URL(String(url)).searchParams.get("file") === f.manifest.files.artists) {
      if (++attempt === 1) throw new TypeError("fetch failed");
      if (attempt === 2) return new Response(null, { status: 429, headers: { "Retry-After": "2" } });
    }
    return f.options.fetch(url, init);
  };
  await preparePublicMusic(f.store, { ...f.options, fetch: fetcher });
  assert.equal(attempt, 3);
  assert.deepEqual(f.delays, [500, 2000]);
  assert.deepEqual(await readJson(f.store, "manifest.json"), f.manifest);
});

test("interrupted downloads fail with their filename, retain immutable files, and resume on the next build", async () => {
  const f = fixture(), file = f.manifest.files.all;
  const fetcher: typeof fetch = async (url, init) => new URL(String(url)).searchParams.get("file") === file ? new Response(null, { status: 503 }) : f.options.fetch(url, init);
  await assert.rejects(preparePublicMusic(f.store, { ...f.options, fetch: fetcher }), error => error instanceof Error && error.message.includes(file) && error.message.includes("HTTP 503"));
  assert.equal(await f.store.get("manifest.json"), null);
  assert.ok(await f.store.get(f.manifest.files.artists));
  f.requests.length = 0;
  assert.deepEqual(await preparePublicMusic(f.store, f.options), { datasets: 2, downloaded: 1, artists: 1 });
  assert.deepEqual(f.requests.sort(), ["manifest.json", file].sort());
});

test("cached manifests repair missing or corrupt datasets without refetching their revision", async () => {
  const f = fixture();
  await writeJson(f.store, "manifest.json", f.manifest);
  await f.store.set(f.manifest.files.artists, f.remote.get(f.manifest.files.artists)!);
  await f.store.set(f.manifest.files.all, Buffer.from("partial download"));
  await preparePublicMusic(f.store, f.options);
  assert.deepEqual(f.requests, [f.manifest.files.all]);
  assert.deepEqual(Buffer.from((await f.store.get(f.manifest.files.all))!), f.remote.get(f.manifest.files.all));
});

test("an empty snapshot from the old fallback is replaced by the approved public collection", async () => {
  const f = fixture(), empty = f.dataset({ ...f.directory, totalPlays: 0, artists: [] });
  await f.store.set(empty, f.remote.get(empty)!);
  await writeJson(f.store, "manifest.json", { ...f.manifest, files: { artists: empty } });
  await preparePublicMusic(f.store, f.options);
  assert.deepEqual(await readJson(f.store, "manifest.json"), f.manifest);
  assert.ok(f.requests.includes("manifest.json"));
});

test("invalid manifests, permanently missing files, and empty directories never commit an empty collection", async () => {
  for (const kind of ["path", "missing", "empty", "checksum"] as const) {
    const f = fixture();
    if (kind === "path") f.manifest.files.all = "../private/listens.json";
    if (kind === "missing") f.remote.delete(f.manifest.files.all);
    if (kind === "empty") f.manifest.files.artists = f.dataset({ ...f.directory, totalPlays: 0, artists: [] });
    if (kind === "checksum") f.remote.set(f.manifest.files.all, Buffer.from('{"plays":999}'));
    await assert.rejects(preparePublicMusic(f.store, f.options));
    assert.equal(await f.store.get("manifest.json"), null, kind);
    assert.ok(f.requests.every(file => !file.startsWith("../")));
    if (kind === "missing") assert.equal(f.requests.filter(file => file === f.manifest.files.all).length, 1);
    if (kind === "checksum") assert.equal(f.requests.filter(file => file === f.manifest.files.all).length, 3);
  }
});

test("release preparation retains ID fallback for artists without a slug", async () => {
  const f = fixture();
  const { slug: _slug, ...legacy } = f.directory.artists[0];
  f.manifest.files.artists = f.dataset({ ...f.directory, artists: [legacy] });
  await preparePublicMusic(f.store, f.options);
  assert.deepEqual(await readJson(f.store, "manifest.json"), f.manifest);
});
