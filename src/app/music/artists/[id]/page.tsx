import { notFound, permanentRedirect } from "next/navigation";
import { DirectionalLink } from "@/components/navigation-motion";
import { MusicArtistProfileView } from "@/components/music-artist-profile";
import { pageMetadata } from "@/lib/metadata";
import { artistPage, savedArtistImages, savedArtistPages } from "@/lib/music/artist-pages";
import { artistPageDescription, artistPageTitle, artistPath } from "@/lib/music/artist-routes";
import { socialTitle } from "@/lib/social-pages";
import fallbackImage from "../../../../../public/social/artists.png";

export const dynamicParams = true;
export const revalidate = 60;
export async function generateStaticParams() {
  return (await savedArtistPages()).flatMap(artist => [{ id: artist.slug || artist.id }, ...(artist.slug ? [{ id: artist.id }] : [])]);
}
async function savedArtist(segment: string) {
  const artist = await artistPage(segment);
  if (!artist) notFound();
  if (artist.slug && segment !== artist.slug) permanentRedirect(artistPath(artist.id, artist.slug));
  return artist;
}
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const artist = await savedArtist((await params).id);
  const images = await savedArtistImages();
  const image = images[artist.id] ? { src: images[artist.id], width: 1200, height: 630 } : fallbackImage;
  return pageMetadata({ path: artistPath(artist.id, artist.slug), title: artistPageTitle(artist), description: artistPageDescription(artist) }, image, `${artist.name}: recorded listening history with Josh Johnson`);
}
export default async function ArtistPage({ params }: { params: Promise<{ id: string }> }) {
  const artist = await savedArtist((await params).id);
  return <main id="main" data-analytics-page-path={artistPath(artist.id, artist.slug)} data-analytics-page-title={socialTitle(artistPageTitle(artist))} className="music-page artist-page relative z-10 mx-auto flex w-full max-w-[1240px] flex-1 flex-col gap-10 px-gutter pt-[clamp(24px,5vw,72px)] pb-16"><nav aria-label="Music navigation" className="flex flex-wrap gap-6"><DirectionalLink href="/music/artists/" className="artist-back">Back to artists</DirectionalLink><DirectionalLink href="/music/" className="artist-back">Back to Music</DirectionalLink></nav><MusicArtistProfileView id={artist.id} initialArtist={artist} /><noscript><p className="artist-note">Enable JavaScript to explore this artist’s songs, albums, and listening charts.</p></noscript></main>;
}
