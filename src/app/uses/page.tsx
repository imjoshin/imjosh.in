import { pageMetadata } from "@/lib/metadata";
import { socialPages } from "@/lib/social-pages";
import socialImage from "../../../public/social/uses.png";
import { UsesExplorer } from "@/components/uses-explorer";
import { timelineStartYear } from "@/lib/uses";

export const metadata = pageMetadata({ ...socialPages.uses, description: `Josh Johnson’s gear since ${timelineStartYear}. Explore computers, cameras, lenses, desk equipment, audio, and game consoles through time.` }, socialImage);

export default function UsesPage() {
  return <main id="main" className="relative z-10 mx-auto flex w-full max-w-[1360px] flex-1 flex-col gap-9 px-gutter pt-[clamp(24px,5vw,72px)] pb-16"><UsesExplorer initialMonth={new Date().toISOString().slice(0, 7)} /></main>;
}
