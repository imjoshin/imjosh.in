# Live playback

## Overview

Now Playing and Last tracks share a lightweight Spotify snapshot that can update while the history publisher is idle.

## Architecture

### Data model

The public snapshot represents playing, stopped, or unknown playback and carries approved track metadata, cached artist images, and eligible recent tracks. Private observations retain original responses and a recent-history reference that the history worker can reuse. Playback observations are separate from the listening events used to calculate plays and measured time. [Public types](../../../src/lib/music/types.ts) · [Playback publication](../../../scripts/music/playback.ts)

### Services and jobs

The minute scheduler starts the playback worker. It fetches current playback and recent history together, archives the responses, and writes the standalone public snapshot. A successful pause or empty playback clears the song. Private sessions and ineligible playback also clear it. An unavailable response keeps the last confirmed state. The endpoint can still serve the bundled manifest’s playback dataset before a standalone snapshot exists. [Scheduler](../../../netlify/functions/music-playback-schedule.mts) · [Worker](../../../netlify/functions/music-playback-background.mts) · [Playback handling](../../../scripts/music/playback.ts) · [Public endpoint](../../../netlify/functions/music-data.mts)

### Routes and views

The root provider polls while a Music route is active and the tab is visible. The Music overview uses the same stream for Last tracks. The provider keeps the toast mounted across Music navigation, and dismissal lives in component state until a full reload. Other routes hide the toast and suspend playback polling. [Root provider](../../../src/components/music-playback-provider.tsx) · [Polling hook](../../../src/components/use-music-playback.ts) · [Music explorer](../../../src/components/music-explorer.tsx) · [Toast](../../../src/components/music-now-playing.tsx)
