import type { MetadataRoute } from "next";
import { savedArtistPages } from "@/lib/music/artist-pages";
import { artistPath } from "@/lib/music/artist-routes";

export const dynamic = "force-static";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const paths = ["", "/projects/", "/uses/", "/music/", "/music/artists/", "/resume/", ...(await savedArtistPages()).map(artist => artistPath(artist.id, artist.slug))];
  return paths.map((path) => ({ url: `https://imjosh.in${path}`, changeFrequency: path.startsWith("/music") ? "daily" : "monthly", priority: path ? .7 : 1 }));
}
