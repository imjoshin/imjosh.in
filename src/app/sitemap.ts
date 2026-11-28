import type { MetadataRoute } from "next";

export const dynamic = "force-static";
export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/projects/", "/uses/", "/music/", "/music/artists/", "/music/artist/", "/resume/"].map((path) => ({ url: `https://imjosh.in${path}`, changeFrequency: path.startsWith("/music") ? "daily" : "monthly", priority: path ? .7 : 1 }));
}
