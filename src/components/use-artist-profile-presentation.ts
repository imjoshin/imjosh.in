"use client";

import { useLayoutEffect, useRef, useState } from "react";

type Presentation = "pending" | "loading" | "instant" | "animated";

/** Time the whole initial load, including the collection and artist requests. */
export function useArtistProfilePresentation(ready: boolean, failed: boolean) {
  const startedAt = useRef<number | null>(null);
  const settled = useRef(false);
  const [presentation, setPresentation] = useState<Presentation>("pending");

  useLayoutEffect(() => {
    startedAt.current ??= performance.now();
    if (settled.current) return;
    const elapsed = performance.now() - startedAt.current;
    if (ready) {
      settled.current = true;
      setPresentation(elapsed < 100 || matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "animated");
      return;
    }
    if (failed) {
      startedAt.current = null;
      setPresentation("pending");
      return;
    }
    const timer = setTimeout(() => setPresentation("loading"), Math.max(0, 1000 - elapsed));
    return () => clearTimeout(timer);
  }, [ready, failed]);

  return presentation;
}
