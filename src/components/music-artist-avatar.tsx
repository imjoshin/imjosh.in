import { spotifyImage } from "@/lib/music/entity-links";
import { musicPlaceholderStyle } from "@/lib/music/placeholder";

export function MusicArtistAvatar({ name, image, large = false }: { name: string; image?: string | null; large?: boolean }) {
  const source = spotifyImage(image);
  return <span className={`artist-avatar${large ? " artist-avatar-large" : ""}`} aria-hidden="true" style={musicPlaceholderStyle(name)}>{source ? <img src={source} alt="" width={large ? 240 : 64} height={large ? 240 : 64} loading={large ? "eager" : "lazy"} /> : <span>{name.split(/\s+/).slice(0, 2).map(word => word[0]).join("")}</span>}</span>;
}
