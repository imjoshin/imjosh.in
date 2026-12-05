# Music

## Overview

Music presents listening history and artist profiles from approved public datasets. Live Spotify playback and recent tracks refresh independently of historical aggregates.

## Architecture

### Key concepts

| Area | Responsibility |
| --- | --- |
| [Listening publication](music/listening_publication.md) | Archive private sources, normalize listening events, and publish approved aggregates. |
| [Artist profiles](music/artist_profiles.md) | Publish canonical identities, resolve stable routes, and render public profiles. |
| [Live playback](music/live_playback.md) | Observe Spotify playback and recent tracks, publish a small snapshot, and share it across Music routes. |

### Data model

A versioned public manifest maps named views and periods to immutable, content-addressed datasets. The standalone playback snapshot has its own publication path. Public clients consume these files and approved metadata. The private archive contains source payloads, normalized events, provider credentials, and collection checkpoints. [Public types](../../src/lib/music/types.ts) · [Publisher](../../scripts/music/publish.ts) · [Store abstraction](../../scripts/music/store.ts)

### Routes and views

The server renders Music from the prepared public snapshot. The browser checks for updates while visible and on reconnect or period selection. It loads the selected history, rankings, and soundtrack before displaying the new revision together. A failed or superseded request leaves the current view in place. Playback refreshes on a separate request. [Music page](../../src/app/music/page.tsx) · [Collection hook](../../src/components/use-music-collection.ts) · [Collection reader](../../src/lib/music/collection.ts)

### Infrastructure

`/api/music` reads the public store and accepts the manifest, playback snapshot, and hashed dataset filenames. Mutable files use conditional revalidation with ETags. Hashed datasets are immutable and remain reusable across revisions. Local builds use the prepared `public/music/` mirror. The [Music collection guide](../music.md) covers imports, deployment preparation, and production operations. [Public endpoint](../../netlify/functions/music-data.mts) · [Mirror preparation](../../scripts/music/prepare.ts)
