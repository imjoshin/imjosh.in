# Listening publication

## Overview

The publisher combines recorded listening from Spotify and historical exports into datasets safe for public display. It keeps the original inputs available privately for reconciliation and future reprocessing.

## Architecture

### Data model

- **Private inputs.** Raw responses and exports have archive references. Normalized listening events carry source, timestamp kind and precision, track identity, and measured listening time when supplied. Track duration stays separate. [Store](../../../scripts/music/store.ts) · [Normalization](../../../src/lib/music/normalize.ts)
- **Public projection.** Publication reconciles overlapping sources and canonical artist identities before deriving totals, rankings, charts, and profile summaries. It filters excluded tracks from public aggregates, including known kids genres and identified Disney music. Spotify affinity rankings retain their own provenance. [Publisher](../../../scripts/music/publish.ts) · [Public types](../../../src/lib/music/types.ts)

### Services and jobs

- **Scheduled refresh.** The history scheduler starts a background worker. The worker compares a recent-play fingerprint and publication inputs with the last successful checkpoint. It can reuse the playback worker’s fresh archived history observation, and it republishes when data, publication inputs, or a time-dependent refresh requires it. [Schedule](../../../netlify/functions/music-schedule.mts) · [Worker](../../../netlify/functions/music-update-background.mts) · [History job](../../../scripts/music/history-job.ts)
- **Commit order.** The publisher writes immutable datasets before replacing the manifest. The worker records the successful fingerprint after publication, so a failed run remains eligible for retry. [Publisher](../../../scripts/music/publish.ts) · [History job tests](../../../tests/music-history-job.test.ts)
- **Metadata.** The committed genre catalog takes priority where it has usable labels. Artist images use cached metadata when an optional lookup fails. The [Music collection guide](../../music.md) covers catalog maintenance and eligibility. [Genre catalog](../../../content/artist_genres.json) · [Artist image collection](../../../scripts/music/artist-images.ts)

### Infrastructure

Private and public storage use separate Netlify Blobs stores. The CLI can use local stores for imports and preparation. The public build plugin snapshots only the published data. Preparation verifies immutable dataset hashes and commits the local manifest after the required files are available. [Store](../../../scripts/music/store.ts) · [Build plugin](../../../netlify/plugins/prepare-music/index.js) · [Preparation](../../../scripts/music/prepare.ts)
