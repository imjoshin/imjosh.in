import type { Metadata } from "next";
import { socialTitle } from "./social-pages.ts";

interface SocialImage { src: string; width: number; height: number }
export function pageMetadata(page: { path: string; title: string; description: string }, image: SocialImage, alt?: string): Metadata {
  const title = socialTitle(page.title);
  const images = [{ url: image.src, width: image.width, height: image.height, alt: alt || title }];
  return {
    title: page.title,
    description: page.description,
    alternates: { canonical: page.path },
    openGraph: { type: "website", siteName: "imjosh.in", locale: "en_US", url: page.path, title, description: page.description, images },
    twitter: { card: "summary_large_image", creator: "@imjosh_in", title, description: page.description, images },
  };
}
