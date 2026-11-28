import { pageMetadata } from "@/lib/metadata";
import { socialPages } from "@/lib/social-pages";
import socialImage from "../../../../public/social/artists.png";
import { DirectionalLink } from "@/components/navigation-motion";
import { MusicArtistDirectory } from "@/components/music-artist-directory";
import { savedMusic } from "@/lib/music/saved";
import type { MusicArtistDirectory as ArtistDirectory, MusicManifest } from "@/lib/music/types";

export const metadata = pageMetadata(socialPages.artists, socialImage);
export default async function ArtistsPage() {
  const manifest = await savedMusic<MusicManifest>("manifest.json");
  const directory = manifest?.files.artists ? await savedMusic<ArtistDirectory>(manifest.files.artists) : null;
  return <main id="main" className="music-page artist-page relative z-10 mx-auto flex w-full max-w-[1240px] flex-1 flex-col gap-10 px-gutter pt-[clamp(24px,5vw,72px)] pb-16"><DirectionalLink href="/music/" className="artist-back">Back to Music</DirectionalLink><header><p className="music-label">A collection of familiar names</p><h1 className="page-title mt-4">Ever <em className="text-accent">listened?</em></h1><p className="artist-intro">A lifelong soundtrack, one artist at a time.<br />Search the recorded history, or start with the all-time favorites.</p></header><MusicArtistDirectory initial={directory?.artists.slice(0, 25) || []} /></main>;
}
