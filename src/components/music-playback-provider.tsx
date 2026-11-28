"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { MusicHoverProvider } from "./music-entity-link";
import { MusicNowPlaying } from "./music-now-playing";
import { MusicPlaybackContext, MusicPlaybackEntitiesContext, useMusicPlaybackPolling } from "./use-music-playback";

/** The root layout owns playback so page transitions cannot reset the toast. */
export function MusicPlaybackProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const active = pathname === "/music" || pathname.startsWith("/music/");
  const playback = useMusicPlaybackPolling(active);
  const [entitiesFile, setEntitiesFile] = useState<string>();
  const [api, setApi] = useState(false);
  useEffect(() => { setApi(location.hostname === "imjosh.in" || location.hostname.endsWith(".netlify.app")); }, []);
  return <MusicPlaybackContext value={playback}>
    <MusicPlaybackEntitiesContext value={setEntitiesFile}>{children}</MusicPlaybackEntitiesContext>
    <MusicHoverProvider file={entitiesFile} api={api} resetKey={pathname}>
      <MusicNowPlaying snapshot={playback} artistImages={playback?.artistImages} active={active} />
    </MusicHoverProvider>
  </MusicPlaybackContext>;
}
