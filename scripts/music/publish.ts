import { aggregateBinges } from "../../src/lib/music/binges.ts";
import { spotifyListen } from "../../src/lib/music/normalize.ts";
import { aggregateMusic } from "../../src/lib/music/aggregate.ts";
import { aggregateSoundtrackSongs, aggregateSoundtrack } from "../../src/lib/music/soundtrack.ts";
import { aggregateArtistHistory } from "../../src/lib/music/artist-history.ts";
import { aggregateRecommendations } from "../../src/lib/music/recommendations.ts";
import { publicSpotifyRecentTracks, recentTracksFromListens } from "../../src/lib/music/recent-tracks.ts";
import { digest, musicTrack } from "../../src/lib/music/normalize.ts";
import { allListens, readJson, writeJson, type MusicStore } from "./store.ts";
import type { GenreIndex } from "./spotify.ts";
import type { MusicArtistDirectory, MusicEntity, MusicSongsDataset, MusicManifest, MusicPlaybackSnapshot, MusicTrack, SpotifySnapshot } from "../../src/lib/music/types.ts";
import { isKidsGenre, isDisneyMusic } from "../../src/lib/music/genres.ts";
import { aggregateEntities, type MusicEntityMetadata } from "../../src/lib/music/entities.ts";
import type { MusicEntityRef } from "../../src/lib/music/types.ts";
import { musicEntityKey } from "../../src/lib/music/entity-links.ts";
import { publicSpotifyPlayback, type SpotifyPlaybackSource } from "../../src/lib/music/playback.ts";
import savedArtistGenres from "../../content/artist_genres.json" with { type: "json" };
import { artistGenreKey, normalizeArtistGenres, parseArtistGenreCatalog, resolveArtistGenres, type ArtistGenreCatalog } from "../../src/lib/music/artist-genres.ts";
import { ARTIST_IMAGES_FILE, type ArtistImages } from "./artist-images.ts";
import { spotifyImage } from "../../src/lib/music/entity-links.ts";
import { nextHistoryRefreshAt } from "./history-fingerprint.ts";
import { aggregateArtistProfiles, artistProfileId } from "../../src/lib/music/artist-profiles.ts";
import { saveArtistSlugs } from "./artist-slugs.ts";
import { addArtistAliasEntities, createArtistAliases } from "./artist-aliases.ts";
import { artistFile, validateArtistDirectory } from "../../src/lib/music/artist-data.ts";

export async function publishMusic(privateStore: MusicStore, publicStore: MusicStore, now = new Date(), artistGenreCatalog: ArtistGenreCatalog = parseArtistGenreCatalog(savedArtistGenres)) {
  const excluded = await readJson<Record<string, { reason: string; excludedAt: string }>>(privateStore, "catalog/excluded-imports.json") || {};
  // An explicitly rejected archive remains private, including its normalized events.
  const rows = (await allListens(privateStore)).filter(row => !excluded[row.rawRef.split("#")[0]]);
  const google = await readJson<Record<string, MusicTrack>>(privateStore, "catalog/google-tracks.json.gz") || {};
  const policy = await readJson<{ requireGoogleLibraryMatch?: boolean }>(privateStore, "catalog/music-policy.json");
  for (const listen of rows) {
    const track = listen.platform === "youtube-music" && listen.track.platformId ? google[listen.track.platformId] : null;
    if (track) listen.track = { ...listen.track, ...track, genres: [...new Set([...listen.track.genres, ...track.genres])] };
  }
  let verifiedRows = rows.filter(listen => !policy?.requireGoogleLibraryMatch || listen.platform !== "youtube-music" || !!(listen.track.platformId && google[listen.track.platformId]));
  const spotifyGenres = await readJson<GenreIndex>(privateStore, "catalog/genres.json") || {};
  const genres = resolveArtistGenres(spotifyGenres, artistGenreCatalog);
  const catalog = await readJson<Record<string, any>>(privateStore, "catalog/spotify-tracks.json.gz") || {};
  const metadata = new Map(Object.values(catalog).map(t => [musicTrack(t.name || "", (t.artists || []).map((a: any) => a.name)).key, t]));
  const genreByTrack = new Map<string, Set<string>>();
  const disneyTracks = new Set<string>();
  const catalogTrack = (t: any) => ({ title: t.name || "", artists: (t.artists || []).map((a: any) => a.name || ""), album: t.album?.name || null, labels: [t.label, t.album?.label, ...(t.album?.copyrights || []).map((c: any) => c.text)].filter(Boolean) });
  for (const [key, t] of metadata) if (isDisneyMusic(catalogTrack(t))) disneyTracks.add(key);
  for (const [key, t] of metadata) genreByTrack.set(key, new Set([...(t.genres || []), ...(t.album?.genres || []), ...(t.artists || []).flatMap((a: any) => genres[artistGenreKey(a.name || "")]?.genres || [])]));
  for (const l of verifiedRows) {
    const t = metadata.get(l.track.key);
    if (t) { l.track.image ||= t.album?.images?.[0]?.url || null; l.track.isrc ||= t.external_ids?.isrc || null; l.track.album ||= t.album?.name || null; l.track.albumArtists = t.album?.artists?.map((a: any) => a.name).filter(Boolean) || l.track.albumArtists; l.track.labels = [...new Set([...(l.track.labels || []), ...catalogTrack(t).labels])]; }
    if (isDisneyMusic(l.track)) disneyTracks.add(l.track.key);
    const all = genreByTrack.get(l.track.key) || new Set<string>();
    for (const genre of [...l.track.genres, ...(t?.genres || []), ...(t?.album?.genres || []), ...l.track.artists.flatMap(name => genres[artistGenreKey(name)]?.genres || [])]) all.add(genre);
    genreByTrack.set(l.track.key, all);
  }
  for (const [key, values] of genreByTrack) genreByTrack.set(key, new Set(normalizeArtistGenres([...values])));
  for (const l of verifiedRows) l.track.genres = [...genreByTrack.get(l.track.key) || []];
  const previous = await readJson<MusicManifest>(publicStore, "manifest.json");
  const previousArtists = previous?.files.artists;
  if (previousArtists && !artistFile(previousArtists)) throw new Error("Invalid previous artist directory filename");
  const priorDirectory = previousArtists ? validateArtistDirectory((await readJson<MusicArtistDirectory>(publicStore, previousArtists))!) : null;
  const providerIds = new Map<string, Set<string>>();
  const rememberArtist = (name: string, id?: string | null) => { if (id) { const key = artistGenreKey(name), ids = providerIds.get(key) || new Set<string>(); ids.add(id); providerIds.set(key, ids); } };
  for (const [name, item] of Object.entries(spotifyGenres)) rememberArtist(name, item.artistId);
  for (const item of Object.values(artistGenreCatalog.artists)) rememberArtist(item.name, item.spotifyArtistId);
  for (const track of Object.values(catalog)) for (const artist of track.artists || []) rememberArtist(artist.name || "", artist.id);
  const artistAliases = createArtistAliases(verifiedRows, priorDirectory?.artists || [], providerIds, now);
  verifiedRows = artistAliases.rows;
  const result = aggregateMusic(verifiedRows, now);
  // Write immutable payloads first; switch one manifest last so readers never see a partial release.
  const manifest: MusicManifest = { ...result.manifest, files: {} };
  async function immutable(key: string, value: object) {
    const priorFile = previous?.files[key];
    if (priorFile && /^datasets\/[a-f0-9]{24}\.json$/.test(priorFile)) {
      const prior = await readJson<Record<string, unknown>>(publicStore, priorFile);
      if (prior && JSON.stringify({ ...prior, generatedAt: undefined }) === JSON.stringify({ ...value, generatedAt: undefined })) { manifest.files[key] = priorFile; return priorFile; }
    }
    const file = `datasets/${digest(JSON.stringify(value)).slice(0, 24)}.json`;
    await writeJson(publicStore, file, value); manifest.files[key] = file; return file;
  }
  const spotify = await readJson<SpotifySnapshot>(privateStore, "public/spotify.json");
  const artistImages = await readJson<ArtistImages>(privateStore, ARTIST_IMAGES_FILE) || {};
  const favorites: MusicEntityRef[] = [];
  const entityMetadata: MusicEntityMetadata[] = [];
  // Seed fallbacks first; actual Spotify imagery below takes precedence when supplied.
  for (const [key, item] of Object.entries(artistImages)) entityMetadata.push({ kind: "artist", name: item.name, url: `https://open.spotify.com/artist/${item.spotifyArtistId}`, image: item.images.find(image => spotifyImage(image.url))?.url, genres: genres[key]?.genres || [] });
  // Whitelist recording metadata. The entity publisher never serializes catalog/provider payloads.
  for (const t of Object.values(catalog)) {
    const names = (t.artists || []).map((a: any) => a.name).filter(Boolean);
    const albumCredits = t.album?.artists?.map((a: any) => a.name).filter(Boolean) || [];
    const albumArtists = albumCredits.length ? albumCredits : names;
    entityMetadata.push({ kind: "track", name: t.name || "", artists: names, url: t.external_urls?.spotify || (t.id ? `https://open.spotify.com/track/${t.id}` : null), image: t.album?.images?.[0]?.url, genres: [...genreByTrack.get(musicTrack(t.name || "", names).key) || []], album: t.album?.name, albumArtists });
    if (t.album?.name) entityMetadata.push({ kind: "album", name: t.album.name, artists: albumArtists, url: t.album.external_urls?.spotify || (t.album.id ? `https://open.spotify.com/album/${t.album.id}` : null), image: t.album.images?.[0]?.url, genres: normalizeArtistGenres(t.album.genres || []) });
    for (const a of t.artists || []) if (a.name) entityMetadata.push({ kind: "artist", name: a.name, url: a.external_urls?.spotify || (a.id ? `https://open.spotify.com/artist/${a.id}` : null), image: a.images?.find((image: { url?: string }) => spotifyImage(image.url))?.url, genres: genres[artistGenreKey(a.name)]?.genres || [] });
  }
  for (const [name, item] of Object.entries(spotifyGenres)) if (item.artistId) entityMetadata.push({ kind: "artist", name, url: `https://open.spotify.com/artist/${item.artistId}`, genres: genres[artistGenreKey(name)]?.genres || [] });
  for (const [key, item] of Object.entries(artistGenreCatalog.artists)) if (item.spotifyArtistId) entityMetadata.push({ kind: "artist", name: item.name, url: `https://open.spotify.com/artist/${item.spotifyArtistId}`, genres: genres[key]?.genres || [] });
  if (spotify) {
    const kids = (names: string[]) => names.flatMap(name => genres[artistGenreKey(name)]?.genres || []).some(isKidsGenre);
    for (const range of Object.values(spotify.ranges)) {
      range.tracks = range.tracks.filter(t => !kids(t.artists) && !isDisneyMusic({ title: t.name, artists: t.artists }) && !disneyTracks.has(musicTrack(t.name, t.artists).key) && ![...genreByTrack.get(musicTrack(t.name, t.artists).key) || []].some(isKidsGenre));
      range.artists = range.artists.filter(a => !kids([a.name]) && !isDisneyMusic({ artists: [a.name] }));
      range.tracks = range.tracks.map(artistAliases.recording);
      range.artists = [...new Map(range.artists.map(artist => [artistGenreKey(artistAliases.name(artist.name)), { ...artist, name: artistAliases.name(artist.name) }])).values()];
      for (const artist of range.artists) artist.image = spotifyImage(artist.image) || artistImages[artistGenreKey(artist.name)]?.images.find(image => spotifyImage(image.url))?.url || null;
      favorites.push(...range.tracks.map(t => ({ kind: "track" as const, name: t.name, artists: t.artists, url: t.url, image: t.image })), ...range.artists.map(a => ({ kind: "artist" as const, name: a.name, url: a.url, image: a.image })));
      entityMetadata.push(...range.artists.map(a => ({ kind: "artist" as const, name: a.name, url: a.url, image: a.image, genres: genres[artistGenreKey(a.name)]?.genres || [] })));
    }
    // Playlist originals remain private; publish listening and affinity rankings only.
    spotify.playlists = [];
    await immutable("spotify", spotify);
  }
  let playback = publicSpotifyPlayback(await readJson<SpotifyPlaybackSource>(privateStore, "state/spotify-playback.json"), now);
  if (playback.status === "unknown" && previous?.files.playback && /^datasets\/[a-f0-9]{24}\.json$/.test(previous.files.playback)) {
    const prior = await readJson<MusicPlaybackSnapshot>(publicStore, previous.files.playback);
    if (prior?.version === 1) playback = prior;
  }
  playback = { ...playback, recentTracks: publicSpotifyRecentTracks(await readJson<SpotifyPlaybackSource>(privateStore, "state/spotify-last-tracks.json"), genres, now) ?? recentTracksFromListens(verifiedRows, now) };
  playback = { ...playback, track: playback.track ? artistAliases.recording(playback.track) : null, recentTracks: playback.recentTracks!.map(artistAliases.recording) };
  if (playback.track) favorites.push({ kind: "track", ...playback.track });
  favorites.push(...playback.recentTracks!.map(track => ({ kind: "track" as const, ...track })));
  const entities = aggregateEntities(verifiedRows, favorites.map(artistAliases.ref), entityMetadata.map(item => ({ ...artistAliases.ref(item), ...(item.albumArtists ? { albumArtists: artistAliases.credits(item.albumArtists) } : {}) })), now);
  addArtistAliasEntities(entities.entities, artistAliases.aliases);
  for (const entity of Object.values(entities.entities)) if (entity.kind === "artist" && entity.plays > 0) entity.profileId = artistProfileId(entity.name);
  const artistProfiles = aggregateArtistProfiles(verifiedRows, entities.entities, genres, now);
  for (const artist of artistProfiles.directory.artists) {
    const aliases = artistAliases.aliases.get(artist.id);
    if (aliases?.length) artist.aliases = aliases;
  }
  artistProfiles.directory = await saveArtistSlugs(privateStore, publicStore, artistProfiles.directory, previous?.files.artists);
  for (const artist of artistProfiles.directory.artists) {
    const entity = entities.entities[musicEntityKey("artist", artist.name)];
    if (entity?.profileId === artist.id) entity.profileSlug = artist.slug;
  }
  const aliasedEntities = Object.entries(entities.entities).filter(([key, entity]) => key !== entity.key);
  for (const profile of Object.values(artistProfiles.profiles)) for (const [key, entity] of aliasedEntities) if (profile.entities[entity.key]) profile.entities[key] = entity;
  // Profile payloads have no per-run timestamp: unchanged content needs no read or write.
  const profileEntries = Object.entries(artistProfiles.profiles);
  for (let offset = 0; offset < profileEntries.length; offset += 8) {
    await Promise.all(profileEntries.slice(offset, offset + 8).map(async ([id, profile]) => {
      const file = `datasets/${digest(JSON.stringify(profile)).slice(0, 24)}.json`;
      if (previous?.files[`artist/${id}`] !== file) await writeJson(publicStore, file, profile);
      manifest.files[`artist/${id}`] = file;
    }));
  }
  await immutable("artists", artistProfiles.directory);
  const recommendations = aggregateRecommendations(verifiedRows, now);
  for (const artist of recommendations.artists) {
    const entity = entities.entities[musicEntityKey("artist", artist.name)];
    artist.url = entity?.url || null; artist.image = entity?.image || null;
    for (const track of artist.tracks) {
      const song = entities.entities[track.key];
      track.url = song?.url || track.url; track.image = song?.image || track.image;
    }
  }
  await immutable("recommendations", recommendations);
  // Load only referenced parsed exports. Raw end reasons never enter public data.
  let binges: ReturnType<typeof aggregateBinges> | null = null;
  try {
    const references = new Set(verifiedRows.filter(row => row.source === "extended-export" && row.platform === "spotify").map(row => row.rawRef));
    const reasons = new Map<string, string>();
    for (const reference of references) {
      const saved = await readJson<{ data: unknown }>(privateStore, `imports/${digest(reference)}.json.gz`);
      if (!saved || !Array.isArray(saved.data)) throw new Error("Spotify export metadata unavailable");
      for (const row of saved.data) {
        if (!row || typeof row !== "object" || typeof row.reason_end !== "string") continue;
        const listen = spotifyListen(row, reference);
        if (listen) reasons.set(listen.id, row.reason_end);
      }
    }
    binges = aggregateBinges(verifiedRows, reasons, now);
    for (const track of binges.tracks) {
      const entity = entities.entities[track.key];
      const artistImage = track.artists.map(name => entities.entities[musicEntityKey("artist", name)]?.image).find(image => spotifyImage(image));
      track.image = spotifyImage(entity?.image) || spotifyImage(track.image) || spotifyImage(artistImage) || null;
      track.url = entity?.url || track.url;
    }
    await immutable("binges", binges);
  } catch {
    // Optional historical metadata must not interrupt the rest of publication.
    if (previous?.files.binges && /^datasets\/[a-f0-9]{24}\.json$/.test(previous.files.binges)) {
      manifest.files.binges = previous.files.binges;
      binges = await readJson<ReturnType<typeof aggregateBinges>>(publicStore, previous.files.binges).catch(() => null);
    }
  }

  const artistHistory = aggregateArtistHistory(verifiedRows, now);
  for (const group of artistHistory.groups) for (const artist of group.artists) {
    const entity = entities.entities[musicEntityKey("artist", artist.name)];
    artist.url = entity?.url || null;
    artist.image = entity?.image || null;
  }
  await immutable("artist-history", artistHistory);
  // Playback artwork belongs to the current artist, independent of any period's top 100.
  playback = { ...playback, artistImages: (playback.track?.artists || []).map(name => ({ name, image: entities.entities[musicEntityKey("artist", name)]?.image || null })) };
  await immutable("playback", playback);
  for (const dataset of Object.values(result.datasets)) {
    for (const season of dataset.stats.seasonUnique || []) for (const artist of season.artists) {
      const entity = entities.entities[musicEntityKey("artist", artist.name)];
      artist.url = entity?.url || null; artist.image = entity?.image || null;
    }
    for (const [kind, ranked] of [["track", dataset.stats.topTracks], ["artist", dataset.stats.topArtists], ["album", dataset.stats.topAlbums]] as const) {
      for (const item of ranked) {
        const entity = entities.entities[musicEntityKey(kind, item.name, item.artists)];
        if (entity) { item.url = entity.url || null; if (kind === "artist") item.image = entity.image || null; }
      }
    }
  }
  const soundtrack = aggregateSoundtrack(verifiedRows, now);
  const songGroups = aggregateSoundtrackSongs(verifiedRows, soundtrack, now);
  for (const [key, dataset] of Object.entries(soundtrack)) {
    dataset.songFiles = { genres: {}, artists: {}, albums: {} };
    for (const metric of ["genres", "artists", "albums"] as const) {
      for (const line of dataset.metrics[metric].series) {
        const tracks = songGroups[key][metric][line.key] || [];
        const details: Record<string, MusicEntity> = {};
        for (const track of tracks) {
          const entity = entities.entities[track.key];
          if (!entity) continue;
          details[entity.key] = entity;
          for (const artist of entity.artists || []) {
            const artistKey = musicEntityKey("artist", artist);
            if (entities.entities[artistKey]) details[artistKey] = entities.entities[artistKey];
          }
        }
        const payload: MusicSongsDataset = { version: 1, generatedAt: now.toISOString(), period: dataset.period, metric, key: line.key, tracks, entities: details };
        dataset.songFiles[metric]![line.key] = await immutable(`${key}/${metric.slice(0, -1)}/${digest(line.key).slice(0, 24)}`, payload);
      }
    }
  }
  for (const dataset of Object.values(soundtrack)) for (const metric of ["artists", "albums"] as const) for (const line of dataset.metrics[metric].series) {
    const entity = entities.entities[musicEntityKey(metric === "artists" ? "artist" : "album", line.name, line.artists)];
    line.url = entity?.url || null;
    line.image = entity?.image || null;
  }
  for (const [key, value] of Object.entries({ ...result.datasets, ...soundtrack })) {
    await immutable(key, value);
  }
  // Count the complete approved history, but send hover details only for displayed music.
  const visible = new Set<string>();
  function include(ref: MusicEntityRef) {
    const key = musicEntityKey(ref.kind, ref.name, ref.artists);
    if (visible.has(key)) return;
    visible.add(key);
    for (const name of ref.artists || []) include({ kind: "artist", name });
    const entity = entities.entities[key];
    if (entity?.album) include({ kind: "album", name: entity.album, artists: entity.albumArtists?.length ? entity.albumArtists : ref.artists });
  }
  for (const ref of favorites) include(ref);
  for (const track of binges?.tracks || []) include({ kind: "track", ...track });
  for (const artist of recommendations.artists) {
    include({ kind: "artist", name: artist.name });
    for (const track of artist.tracks) include({ kind: "track", ...track });
  }
  for (const group of artistHistory.groups) for (const artist of group.artists) include({ kind: "artist", name: artist.name });
  for (const dataset of Object.values(result.datasets)) {
    for (const season of dataset.stats.seasonUnique || []) for (const artist of season.artists) include({ kind: "artist", name: artist.name });
    for (const artist of dataset.stats.insights?.artists || []) {
      include({ kind: "artist", name: artist.name });
      for (const track of artist.tracks) include({ kind: "track", ...track });
    }
    for (const track of dataset.stats.insights?.topTracks || []) include({ kind: "track", ...track });
    for (const [kind, ranked] of [["track", dataset.stats.topTracks], ["artist", dataset.stats.topArtists], ["album", dataset.stats.topAlbums]] as const) {
      for (const item of ranked) include({ kind, ...item });
    }
  }
  for (const dataset of Object.values(soundtrack)) for (const metric of ["artists", "albums"] as const) {
    for (const line of dataset.metrics[metric].series) include({ kind: metric === "artists" ? "artist" : "album", ...line });
  }
  await immutable("entities", { ...entities, entities: Object.fromEntries(Object.entries(entities.entities).filter(([key, entity]) => visible.has(key) || visible.has(entity.key))) });
  manifest.notes.push("Tracks with known kids genres and identified Disney music are excluded from all summaries. Unclassified genres remain unknown.", "Soundtrack charts follow the selected listening period: daily for the last 30 days, monthly for the last year or a calendar year, and yearly for all time. Each bucket contributes its top five, with single plays qualifying for the last 30 days and at least 11 plays required for other periods. Song files retain all approved matching plays in the selected window, including low-volume buckets.");
  await writeJson(publicStore, "manifest.json", manifest);
  return { listens: verifiedRows.length, datasets: Object.keys(manifest.files).length, manifest, nextRefreshAt: nextHistoryRefreshAt(verifiedRows, now) };
}
