import { getStore } from "@netlify/blobs";
import { artistFile, type ArtistReader } from "./artist-data.ts";

// Used only when an artist was absent from the build snapshot. A live lookup
// never reads a private store, imports, listening events, or provider credentials.
export const readPublicArtistData: ArtistReader = async <T,>(file: string): Promise<T> => {
  if (file !== "manifest.json" && !artistFile(file)) throw new Error("Invalid public artist filename");
  let store: ReturnType<typeof getStore> | undefined;
  try {
    store = getStore({ name: "music-public-v1", consistency: "strong", fetch: (input, init) => fetch(input, { ...init, cache: "force-cache", next: { revalidate: 60 } }) });
  } catch (error) {
    if (!(error instanceof Error) || error.name !== "MissingBlobsEnvironmentError") throw error;
  }
  if (store) {
    const value = await store.get(file, { type: "json" });
    if (!value) throw new Error(`Public artist data unavailable: ${file}`);
    return value as T;
  }
  // Local production previews have no Netlify runtime context.
  const response = await fetch(`https://imjoshin.netlify.app/api/music?file=${encodeURIComponent(file)}`, { cache: "force-cache", next: { revalidate: 60 }, signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error(`Public artist data unavailable: HTTP ${response.status}`);
  return await response.json() as T;
};
