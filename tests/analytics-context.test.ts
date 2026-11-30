import { strict as assert } from "node:assert";
import { test } from "node:test";
import { analyticsContext, analyticsDataAttributes, musicInspectionContext, type AnalyticsNode } from "../src/lib/analytics-context.ts";

function node(attributes: Record<string, unknown> = {}, parentElement: AnalyticsNode | null = null): AnalyticsNode {
  return { parentElement, getAttribute: name => attributes[name] === undefined ? null : String(attributes[name]) };
}

test("qualified music views retain their original section and ranking through a body portal", () => {
  const section = node({ "data-analytics-view": "favorites", "data-analytics-metric": "albums", "data-analytics-period": "365d" });
  const row = node({ "data-analytics-item-rank": 4 }, section);
  const anchor = node({ "data-analytics-item-slot": "title" }, row);
  const captured = musicInspectionContext(anchor, { kind: "album", name: "Example Album", artists: ["Example Artist"] }, "hover");
  const portal = node(analyticsDataAttributes(captured), node());
  assert.deepEqual(analyticsContext(portal), {
    section: "favorites", metric: "albums", period: "365d", item_type: "album", item_name: "Example Album",
    item_artists: "Example Artist", item_rank: 4, item_slot: "title", method: "hover",
  });
});

test("the same artist in different sections produces distinct inspection contexts", () => {
  const artist = { kind: "artist" as const, name: "Example Artist" };
  const picks = musicInspectionContext(node({ "data-analytics-view": "artist_picks", "data-analytics-period": "6m" }), artist, "hover");
  const rotation = musicInspectionContext(node({ "data-analytics-view": "heavy_rotation", "data-analytics-period": "spotify_short_term" }), artist, "hover");
  assert.equal(picks.item_name, rotation.item_name);
  assert.equal(picks.item_artists, artist.name);
  assert.notEqual(JSON.stringify(picks), JSON.stringify(rotation));
  assert.equal(analyticsContext(node(analyticsDataAttributes(rotation))).section, "heavy_rotation");
});

test("nearer song and chart context overrides broad period context without losing the chart", () => {
  const chart = node({ "data-analytics-section": "soundtrack", "data-analytics-chart": "soundtrack", "data-analytics-period": "all", "data-analytics-metric": "genres" });
  const songs = node({ "data-analytics-section": "soundtrack_songs", "data-analytics-bucket": "2026" }, chart);
  const anchor = node({ "data-analytics-item-rank": 2 }, songs);
  const context = musicInspectionContext(anchor, { kind: "track", name: "Example Song", artists: ["One", "Two"] }, "touch");
  assert.deepEqual(context, { section: "soundtrack_songs", chart: "soundtrack", metric: "genres", period: "all", bucket: "2026", item_rank: 2,
    item_type: "track", item_name: "Example Song", item_artists: "One, Two", method: "touch" });
  const recentPick = node({ "data-analytics-period": "all", "data-analytics-item-group": "all_time_pick" }, node({ "data-analytics-view": "artist_picks", "data-analytics-period": "6m" }));
  assert.equal(analyticsContext(recentPick).period, "all");
  assert.equal(analyticsContext(recentPick).section, "artist_picks");
});

test("input methods and recording artists distinguish otherwise identical item names", () => {
  const anchor = node({ "data-analytics-view": "favorites" });
  const one = musicInspectionContext(anchor, { kind: "track", name: "Same name", artists: ["One"] }, "keyboard");
  const two = musicInspectionContext(anchor, { kind: "track", name: "Same name", artists: ["Two"] }, "hover");
  assert.notEqual(JSON.stringify(one), JSON.stringify(two));
  assert.equal(one.method, "keyboard");
  for (const rank of ["", "0", "-1", "2.5", "NaN", "Infinity"]) assert.equal(analyticsContext(node({ "data-analytics-item-rank": rank })).item_rank, undefined);
});

test("artist profiles and internal detail links retain selected artist and source context", () => {
  const profile = node({ "data-analytics-item-type": "artist", "data-analytics-item-name": "Artist", "data-analytics-item-artists": "Artist", "data-analytics-period": "all" });
  const chart = node({ "data-analytics-chart": "artist_years", "data-analytics-metric": "plays" }, profile);
  assert.equal(analyticsContext(chart).item_name, "Artist");
  const recording = musicInspectionContext(node({ "data-analytics-view": "artist_tracks", "data-analytics-item-rank": 3 }, profile), { kind: "track", name: "Song", artists: ["Artist", "Guest"] }, "keyboard");
  const captured = analyticsContext(node(analyticsDataAttributes(recording)));
  assert.equal(captured.item_name, "Song"); assert.equal(captured.item_artists, "Artist, Guest"); assert.equal(captured.section, "artist_tracks"); assert.equal(captured.item_rank, 3);
  const detail = node({ "data-analytics-item-slot": "artist_profile" }, node(analyticsDataAttributes({ ...recording, item_type: "artist", item_name: "Guest", item_artists: "Guest" })));
  assert.equal(analyticsContext(detail).item_slot, "artist_profile"); assert.equal(analyticsContext(detail).section, "artist_tracks");
});

test("average-time tooltips inherit their chart, displayed period, hour, and input method", () => {
  const chart = node({ "data-analytics-section": "hourly", "data-analytics-chart": "hourly", "data-analytics-metric": "average_listening_time", "data-analytics-period": "30d" });
  const surface = node({ "data-analytics-method": "keyboard" }, chart);
  const tooltip = node({ "data-analytics-inspect": "chart", "data-analytics-bucket": "09", "data-analytics-item-group": "chart_tooltip" }, surface);
  assert.deepEqual(analyticsContext(tooltip), { section: "hourly", chart: "hourly", metric: "average_listening_time", period: "30d", bucket: "09", item_group: "chart_tooltip", method: "keyboard" });
  assert.notDeepEqual(analyticsContext(tooltip), analyticsContext(node({ "data-analytics-bucket": "10" }, surface)));
  const weekday = node({ "data-analytics-section": "weekday", "data-analytics-chart": "weekday", "data-analytics-metric": "average_listening_time", "data-analytics-period": "365d" });
  assert.equal(analyticsContext(node({ "data-analytics-bucket": "Monday" }, weekday)).chart, "weekday");
  assert.equal(analyticsContext(node({ "data-analytics-bucket": "Monday" }, weekday)).period, "365d");
});

test("seasonal artist cards retain displayed season, rank, and period through portals", () => {
  const section = node({ "data-analytics-view": "season_unique", "data-analytics-period": "2025", "data-analytics-metric": "artists" });
  const season = (bucket: string) => node({ "data-analytics-chart": "season_unique", "data-analytics-bucket": bucket, "data-analytics-item-group": bucket }, section);
  const artist = { kind: "artist" as const, name: "Seasonal Artist" };
  const captured = musicInspectionContext(node({ "data-analytics-item-slot": "artist_name" }, node({ "data-analytics-item-rank": 3 }, season("winter"))), artist, "keyboard");
  assert.deepEqual(analyticsContext(node(analyticsDataAttributes(captured), node())), {
    section: "season_unique", chart: "season_unique", metric: "artists", period: "2025", bucket: "winter", item_group: "winter",
    item_type: "artist", item_name: artist.name, item_artists: artist.name, item_rank: 3, item_slot: "artist_name", method: "keyboard",
  });
  assert.notDeepEqual(captured, musicInspectionContext(node({ "data-analytics-item-rank": 3 }, season("summer")), artist, "keyboard"));
});

test("concentration song portals retain their segment and displayed period independently of the requested filter", () => {
  const requested = node({ "data-analytics-period": "2026" });
  const chart = node({ "data-analytics-section": "artist_concentration", "data-analytics-chart": "artist_concentration", "data-analytics-period": "2025", "data-analytics-metric": "track_share" }, requested);
  const tooltip = node({ "data-analytics-bucket": "artist:2", "data-analytics-item-group": "other_tracks" }, chart);
  const source = node({ "data-analytics-item-rank": 7 }, tooltip);
  const captured = musicInspectionContext(source, { kind: "track", name: "Song", artists: ["Artist", "Guest"] }, "keyboard");
  assert.deepEqual(analyticsContext(node(analyticsDataAttributes(captured), node())), {
    section: "artist_concentration", chart: "artist_concentration", period: "2025", metric: "track_share", bucket: "artist:2", item_group: "other_tracks", item_rank: 7,
    item_type: "track", item_name: "Song", item_artists: "Artist, Guest", method: "keyboard",
  });
  assert.equal(analyticsContext(node({ "data-analytics-bucket": "Monday:09" }, node({ "data-analytics-chart": "weekly_rhythm", "data-analytics-metric": "average_plays", "data-analytics-period": "30d" }))).bucket, "Monday:09");
});

test("artist catalog inspections preserve source profile, recording, month, and album segment", () => {
  const profile = node({ "data-analytics-item-type": "artist", "data-analytics-item-name": "Artist", "data-analytics-period": "all" });
  const chart = node({ "data-analytics-section": "artist_soundtrack", "data-analytics-chart": "artist_soundtrack", "data-analytics-metric": "albums", "data-analytics-item-group": "profile-id" }, profile);
  const source = node({ "data-analytics-bucket": "2026-11", "data-analytics-item-rank": 2 }, chart);
  const captured = musicInspectionContext(source, { kind: "album", name: "Record", artists: ["Artist"] }, "keyboard");
  assert.deepEqual(analyticsContext(node(analyticsDataAttributes(captured))), {
    section: "artist_soundtrack", chart: "artist_soundtrack", metric: "albums", period: "all", item_group: "profile-id", bucket: "2026-11", item_rank: 2,
    item_type: "album", item_name: "Record", item_artists: "Artist", method: "keyboard",
  });
  const album = node({ "data-analytics-chart": "artist_song_concentration", "data-analytics-section": "artist_song_concentration", "data-analytics-metric": "track_share", "data-analytics-item-group": "profile-id:next_four", "data-analytics-bucket": "album-key:1" }, profile);
  const song = musicInspectionContext(album, { kind: "track", name: "Song", artists: ["Artist", "Guest"] }, "touch");
  const portal = analyticsContext(node(analyticsDataAttributes(song)));
  assert.equal(portal.item_group, "profile-id:next_four");
  assert.equal(portal.bucket, "album-key:1");
  assert.equal(portal.item_name, "Song");
  assert.equal(portal.item_artists, "Artist, Guest");
});

test("artist experiment links preserve active-year and scatter inspection context", () => {
  const profile = node({ "data-analytics-item-type": "artist", "data-analytics-item-name": "Artist", "data-analytics-period": "all" });
  const yearly = node({ "data-analytics-section": "artist_year_favorites", "data-analytics-chart": "artist_year_favorites", "data-analytics-metric": "plays" }, profile);
  const year = node({ "data-analytics-period": "2025", "data-analytics-bucket": "2025", "data-analytics-item-group": "profile-id:2025:album", "data-analytics-item-rank": "1" }, yearly);
  const captured = musicInspectionContext(year, { kind: "album", name: "Album", artists: ["Artist"] }, "keyboard");
  const portal = analyticsContext(node(analyticsDataAttributes(captured)));
  assert.equal(portal.period, "2025"); assert.equal(portal.bucket, "2025"); assert.equal(portal.item_group, "profile-id:2025:album");
  assert.equal(portal.item_name, "Album"); assert.equal(portal.item_rank, 1);
  const scatter = node({ "data-analytics-section": "artist_obsessions", "data-analytics-chart": "artist_obsessions", "data-analytics-metric": "plays_active_months", "data-analytics-item-group": "profile-id", "data-analytics-bucket": "song-key" }, profile);
  const song = analyticsContext(node(analyticsDataAttributes(musicInspectionContext(scatter, { kind: "track", name: "Song", artists: ["Artist"] }, "touch"))));
  assert.equal(song.period, "all"); assert.equal(song.chart, "artist_obsessions"); assert.equal(song.bucket, "song-key"); assert.equal(song.item_group, "profile-id");
});

test("featured binge chart inspection keeps the selected track context", () => {
  const section = node({ "data-analytics-view": "featured_binges", "data-analytics-period": "all" });
  const row = node({ "data-analytics-item-rank": 2 }, section);
  const chart = node({ "data-analytics-chart": "binge_score", "data-analytics-metric": "binge_score", "data-analytics-item-type": "track", "data-analytics-item-name": "Song", "data-analytics-item-artists": "Artist", "data-analytics-method": "keyboard" }, row);
  const tip = node({ "data-analytics-inspect": "chart", "data-analytics-bucket": "2024-01-01", "data-analytics-item-group": "track-key" }, chart);
  assert.deepEqual(analyticsContext(tip), { section: "featured_binges", chart: "binge_score", metric: "binge_score", period: "all", bucket: "2024-01-01", item_type: "track", item_name: "Song", item_artists: "Artist", item_rank: 2, item_group: "track-key", method: "keyboard" });
});

test("artist binge inspections retain the artist section and displayed recording", () => {
  const profile = node({ "data-analytics-item-type": "artist", "data-analytics-item-name": "Artist", "data-analytics-period": "all" });
  const section = node({ "data-analytics-view": "artist_binges" }, profile);
  const row = node({ "data-analytics-item-rank": 2, "data-analytics-item-group": "track-key" }, section);
  const chart = node({ "data-analytics-chart": "artist_binge_score", "data-analytics-metric": "binge_score", "data-analytics-item-type": "track", "data-analytics-item-name": "Song", "data-analytics-item-artists": "Artist", "data-analytics-method": "keyboard" }, row);
  const tip = node({ "data-analytics-inspect": "chart", "data-analytics-bucket": "2024-01-01" }, chart);
  assert.deepEqual(analyticsContext(tip), { section: "artist_binges", chart: "artist_binge_score", metric: "binge_score", period: "all", bucket: "2024-01-01", item_type: "track", item_name: "Song", item_artists: "Artist", item_rank: 2, item_group: "track-key", method: "keyboard" });
});
