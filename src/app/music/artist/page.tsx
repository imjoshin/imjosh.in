import type { Metadata } from "next";
import { Suspense } from "react";
import { DirectionalLink } from "@/components/navigation-motion";
import { MusicArtistProfileView } from "@/components/music-artist-profile";

export const metadata: Metadata = { title: "Artist listening history", description: "A closer look at an artist in Josh Johnson’s recorded listening history: favorite songs, albums, patterns, and milestones.", alternates: { canonical: "/music/artist/" } };
export default function ArtistPage() {
  return <main id="main" className="music-page artist-page relative z-10 mx-auto flex w-full max-w-[1240px] flex-1 flex-col gap-10 px-gutter pt-[clamp(24px,5vw,72px)] pb-16"><nav aria-label="Music navigation" className="flex flex-wrap gap-6"><DirectionalLink href="/music/artists/" className="artist-back">Back to artists</DirectionalLink><DirectionalLink href="/music/" className="artist-back">Back to Music</DirectionalLink></nav><Suspense fallback={<p role="status" className="artist-note">Loading this artist’s recorded listening history…</p>}><MusicArtistProfileView /></Suspense><noscript><p className="artist-note">Enable JavaScript to load this artist’s listening profile. The artist list contains the saved all-time favorites.</p></noscript></main>;
}
