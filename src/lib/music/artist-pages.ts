import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { cache } from "react";
import { readArtistCollection } from "./artist-data.ts";
import { savedMusic } from "./saved.ts";

// Read only approved public aggregates. Never fall back to the private archive.
export const savedArtistPages = cache(async () => {
  const manifest = await savedMusic("manifest.json");
  if (!manifest) return [];
  const collection = await readArtistCollection(async <T,>(file: string) => {
    const value = await savedMusic<T>(file);
    if (!value) throw new Error(`Missing public artist data: ${file}`);
    return value;
  });
  return collection.directory.artists;
});

export const savedArtistImages = cache(async (): Promise<Record<string, string>> => {
  try { return JSON.parse(await readFile(join(process.cwd(), "public/music/social.json"), "utf8")); }
  catch { throw new Error("Artist social images are missing. Run npm run generate:social before building."); }
});
