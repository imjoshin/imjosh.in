# Artist profiles

## Overview

Public artist profiles display approved lifetime listening summaries. Stored identity and slug assignments keep links stable across metadata changes and new publications.

## Architecture

### Data model

Canonical IDs identify public artists. Slug assignments persist privately and remain stable as other artists enter the directory. Publication can combine standalone `and` and `&` spellings that otherwise match, with conflicting Spotify identities kept distinct. Public summaries preserve former IDs and slugs as aliases. [Slug assignments](../../../scripts/music/artist-slugs.ts) · [Alias reconciliation](../../../scripts/music/artist-aliases.ts) · [Public types](../../../src/lib/music/types.ts)

### Routes and views

- **Directory.** The directory renders from the bundled public snapshot. Browser-side collection updates supply current directory data for search and ranking. [Directory route](../../../src/app/music/artists/page.tsx) · [Directory component](../../../src/components/music-artist-directory.tsx)
- **Resolution.** The detail route pre-renders known segments, including aliases. It checks the build snapshot first and can use the latest public directory when a segment is absent. For an artist with an assigned slug, IDs and aliases redirect permanently to that slug. Artists without slugs use their IDs as canonical paths. Malformed and unknown segments return 404, and upstream failures propagate. [Detail route](../../../src/app/music/artists/%5Bid%5D/page.tsx) · [Route resolver](../../../src/lib/music/artist-page-data.ts) · [Routing tests](../../../tests/music-artist-routing.test.ts)
- **Social cards.** The build generates versioned artist cards and a lookup index. New artists without an indexed card use the shared card until the next build. [Card generator](../../../scripts/generate-social.mjs) · [Detail route](../../../src/app/music/artists/%5Bid%5D/page.tsx)

### Infrastructure

The runtime’s explicit artist files are the fixed public page snapshot and image index. On-demand lookup reads approved datasets from the public store, with the public HTTP endpoint available in local production previews. [File tracing configuration](../../../next.config.ts) · [Snapshot reader](../../../src/lib/music/artist-pages.ts) · [Runtime reader](../../../src/lib/music/artist-runtime.ts)
