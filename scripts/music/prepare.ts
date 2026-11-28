import { digest } from "../../src/lib/music/normalize.ts";
import { artistFile, validateArtistDirectory } from "../../src/lib/music/artist-data.ts";
import type { MusicArtistDirectory, MusicManifest } from "../../src/lib/music/types.ts";
import { readJson, writeJson, type MusicStore } from "./store.ts";

interface PrepareOptions {
  source?: Pick<MusicStore, "get">;
  fetch?: typeof fetch;
  sleep?: (milliseconds: number) => Promise<void>;
  onProgress?: (completed: number, total: number) => void;
}

function usableManifest(value: MusicManifest | null): value is MusicManifest {
  return value?.version === 1 && !!value.files?.artists && Object.values(value.files).every(file => typeof file === "string" && artistFile(file));
}

// A build has no private listening archive. Download one complete public revision,
// retaining immutable files across retries and committing its manifest last.
export async function preparePublicMusic(store: MusicStore, options: PrepareOptions = {}) {
  const request = options.fetch || fetch;
  const sleep = options.sleep || (milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds)));
  async function download(file: string) {
    let failure: unknown;
    for (let attempt = 0; attempt < 3; attempt++) {
      let delay = 500 * 2 ** attempt;
      try {
        let bytes: Uint8Array;
        if (options.source) {
          const data = await options.source.get(file);
          if (!data) throw new Error("HTTP 404");
          bytes = data;
        } else {
          const response = await request(`https://imjoshin.netlify.app/api/music?file=${encodeURIComponent(file)}`, { signal: AbortSignal.timeout(15000) });
          if (!response.ok) {
            await response.body?.cancel();
            if (response.status !== 429 && response.status < 500) throw new Error(`HTTP ${response.status}`);
            const retryAfter = response.headers.get("retry-after");
            const retryMs = /^\d+$/.test(retryAfter || "") ? Number(retryAfter) * 1000 : Math.max(0, Date.parse(retryAfter || "") - Date.now()) || 0;
            delay = Math.max(delay, retryMs);
            failure = new Error(`HTTP ${response.status}`);
            if (delay > 30000) break;
            if (attempt < 2) await sleep(delay);
            continue;
          }
          bytes = new Uint8Array(await response.arrayBuffer());
        }
        if (file !== "manifest.json" && digest(bytes).slice(0, 24) !== file.slice(9, -5)) throw new Error("Dataset checksum mismatch");
        JSON.parse(Buffer.from(bytes).toString("utf8"));
        return bytes;
      } catch (error) {
        failure = error;
        if (error instanceof Error && /^HTTP 4\d\d$/.test(error.message)) break;
      }
      if (attempt < 2) await sleep(delay);
    }
    throw new Error(`Unable to prepare public music file ${file}: ${failure instanceof Error ? failure.message : "download failed"}. No empty collection was substituted.`, { cause: failure });
  }

  let manifest = await readJson<MusicManifest>(store, "manifest.json").catch(() => null);
  if (usableManifest(manifest)) {
    const directory = await readJson<MusicArtistDirectory>(store, manifest.files.artists).catch(() => null);
    // Recover the empty snapshot produced by the old download-error fallback.
    if (directory && !directory.artists?.length) manifest = null;
  }
  if (!usableManifest(manifest)) {
    manifest = JSON.parse(Buffer.from(await download("manifest.json")).toString("utf8")) as MusicManifest;
    if (!usableManifest(manifest)) throw new Error("Public music manifest has no usable artist datasets.");
  }
  const files = [...new Set(Object.values(manifest.files))];
  let cursor = 0, completed = 0, downloaded = 0;
  const results = await Promise.allSettled(Array.from({ length: 4 }, async () => {
    while (cursor < files.length) {
      const file = files[cursor++];
      const saved = await store.get(file);
      if (!saved || digest(saved).slice(0, 24) !== file.slice(9, -5)) {
        await store.set(file, await download(file));
        downloaded++;
      }
      options.onProgress?.(++completed, files.length);
    }
  }));
  for (const result of results) if (result.status === "rejected") throw result.reason;
  const directory = validateArtistDirectory((await readJson<MusicArtistDirectory>(store, manifest.files.artists))!);
  if (!directory.artists.length) throw new Error("Public music has no artists to export. Refusing to replace the saved collection with an empty snapshot.");
  await writeJson(store, "manifest.json", manifest);
  return { datasets: files.length, downloaded, artists: directory.artists.length };
}
