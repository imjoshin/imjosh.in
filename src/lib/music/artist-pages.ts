import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { cache } from "react";
import { validateArtistDirectory } from "./artist-data.ts";
import type { MusicArtistDirectory } from "./types.ts";
import { resolveArtistRoute } from "./artist-page-data.ts";
import { readPublicArtistData } from "./artist-runtime.ts";

// Read only approved public aggregates. Never fall back to the private archive.
export const savedArtistPages = cache(async () => {
  const value = await readFile(join(process.cwd(), "public/music/artist-pages.json"), "utf8").catch(error => {
    if (error.code === "ENOENT") return "null";
    throw error;
  });
  const directory = JSON.parse(value) as MusicArtistDirectory | null;
  return directory ? validateArtistDirectory(directory).artists : [];
});

export const artistPage = cache(async (segment: string) => resolveArtistRoute(segment, await savedArtistPages(), readPublicArtistData));

export const savedArtistImages = cache(async (): Promise<Record<string, string>> => {
  try { return JSON.parse(await readFile(join(process.cwd(), "public/music/social.json"), "utf8")); }
  catch { throw new Error("Artist social images are missing. Run npm run generate:social before building."); }
});
