# Site shell

## Overview

The App Router renders each page inside a shared shell. The shell keeps navigation, theme, the chrome canvas, and music playback state available across client navigation.

## Architecture

### Key concepts

- **Persistent layout.** The root layout owns the header, footer, canvas, analytics, and playback provider. The route template wraps replaceable page content in a React ViewTransition boundary so those shared elements stay outside capture. [Root layout](../../src/app/layout.tsx) · [Route template](../../src/app/template.tsx)
- **Directional navigation.** `DirectionalLink` derives forward and back transition types from the ordered routes, including the Music directory and artist profiles. Direct visits and refreshes render without an entrance transition. [Link wrapper](../../src/components/navigation-motion.tsx) · [Route order](../../src/lib/navigation.ts)
- **Theme before paint.** The layout reads the saved theme override before the page paints. CSS follows the OS by default, and the canvas component keeps the effective theme synchronized with system and storage changes. The desktop toggle persists explicit choices. [Root layout](../../src/app/layout.tsx) · [Global styles](../../src/app/globals.css) · [Header](../../src/components/site-shell.tsx) · [Canvas](../../src/components/blob-canvas.tsx)

### Routes and views

Home, Projects, Uses, Music, and Resume are separate App Router pages. Music also has a directory and individual artist pages. Page metadata defines the canonical URL and social image, and the sitemap lists primary routes and known artist profiles. The mobile header uses native disclosure, and the global print styles provide a résumé layout. [Routes](../../src/app/) · [Metadata](../../src/lib/metadata.ts) · [Sitemap](../../src/app/sitemap.ts) · [Artist profiles](music/artist_profiles.md)

### Infrastructure

Netlify runs the Next.js build and explicitly loads the Next.js adapter for pre-rendered pages and the on-demand artist route. The local build plugin prepares a public Music snapshot ahead of the build. Social generation uses local fonts and chrome artwork and adds public artist photos when available. Primary page metadata imports generated images for versioned URLs. The production Git branch is `main`. [Netlify configuration](../../netlify.toml) · [Build scripts](../../package.json) · [Snapshot plugin](../../netlify/plugins/prepare-music/index.js) · [Social image generator](../../scripts/generate-social.mjs) · [Deploy guide](../../README.md#deploy-to-netlify)
