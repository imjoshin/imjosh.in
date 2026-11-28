import type { Metadata, Viewport } from "next";
import "@fontsource/instrument-serif/latin-400.css";
import "@fontsource/instrument-serif/latin-400-italic.css";
import "@fontsource-variable/bricolage-grotesque/opsz.css";
import "./globals.css";
import { BlobCanvas } from "@/components/blob-canvas";
import { SiteAnalytics } from "@/components/site-analytics";
import { MusicPlaybackProvider } from "@/components/music-playback-provider";
import { SiteFooter, SiteHeader } from "@/components/site-shell";
import socialImage from "../../public/social.png";
import { pageMetadata } from "@/lib/metadata";
import { socialPages } from "@/lib/social-pages";

export const metadata: Metadata = {
  ...pageMetadata(socialPages.home, socialImage, "I'm Joshin' - Josh Johnson"),
  metadataBase: new URL("https://imjosh.in"),
  title: { default: "Josh Johnson", template: "%s | Josh Johnson" },
};

export const viewport: Viewport = { themeColor: [{ media: "(prefers-color-scheme: light)", color: "#eceaf3" }, { media: "(prefers-color-scheme: dark)", color: "#0c0b12" }] };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Apply stored overrides during parsing, before the OS theme can paint. */}
        <script dangerouslySetInnerHTML={{ __html: `(function(){try{var theme=localStorage.getItem("imjosh.in:theme");if(theme==="light"||theme==="dark")document.documentElement.dataset.theme=theme}catch{}})()` }} />
      </head>
      <body className="flex min-h-dvh flex-col">
        <SiteAnalytics />
        <a className="skip-link fixed top-3 left-gutter z-50 -translate-y-24 rounded-full bg-ink px-5 py-3 text-background focus:translate-y-0" href="#main">Skip to content</a>
        <BlobCanvas />
        <SiteHeader />
        <MusicPlaybackProvider>{children}</MusicPlaybackProvider>
        <SiteFooter />
      </body>
    </html>
  );
}
