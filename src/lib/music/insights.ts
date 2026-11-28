import type { Listen, MusicChartGranularity, MusicInsightBucket, MusicInsightTrack, MusicListeningInsights, MusicListeningTime } from "./types.ts";
import { artistGenreKey } from "./artist-genres.ts";

export interface InsightDate { year: string; month: string; date: string; hour: number; weekday: number }
const monthIndex = (key: string) => Number(key.slice(0, 4)) * 12 + Number(key.slice(5, 7)) - 1;
export const MUSIC_MIX_TOP_TRACKS = 20;
export const MUSIC_FAMILIAR_PRIOR_PLAYS = 3;

/** Input is already deduplicated and approved. Count strictly earlier plays across all platforms. */
export function musicInsightHistory(listens: Listen[], dates: ReadonlyMap<string, InsightDate>) {
  const first = new Map<string, number>(), prior = new Map<string, number>(), counts = new Map<string, number>();
  const rows = [...listens].sort((a, b) => a.playedAt.localeCompare(b.playedAt) || a.id.localeCompare(b.id));
  for (let i = 0; i < rows.length;) {
    let end = i + 1;
    while (end < rows.length && rows[end].playedAt === rows[i].playedAt) end++;
    for (let j = i; j < end; j++) {
      const row = rows[j];
      first.set(row.track.key, Math.min(first.get(row.track.key) ?? Infinity, monthIndex(dates.get(row.id)!.month)));
      prior.set(row.id, counts.get(row.track.key) || 0);
    }
    for (let j = i; j < end; j++) counts.set(rows[j].track.key, (counts.get(rows[j].track.key) || 0) + 1);
    i = end;
  }
  return { first, prior };
}

/** Only count aggregates and approved recording metadata leave this reducer. */
export function aggregateMusicInsights(rows: Listen[], period: string, calendar: MusicListeningTime, dates: ReadonlyMap<string, InsightDate>, history: ReturnType<typeof musicInsightHistory>): MusicListeningInsights {
  const granularity: MusicChartGranularity = period === "30d" ? "day" : period === "all" ? "year" : "month";
  const keyFor = (date: string) => date.slice(0, granularity === "day" ? 10 : granularity === "month" ? 7 : 4);
  const label = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...(granularity === "day" ? { month: "short", day: "numeric", year: "numeric" } as const : { month: "short", year: "numeric" } as const) });
  const buckets: MusicInsightBucket[] = [];
  if (rows.length) {
    const clock = new Date(`${calendar.startDate}T12:00:00Z`);
    if (granularity !== "day") clock.setUTCDate(1);
    if (granularity === "year") clock.setUTCMonth(0);
    while (keyFor(clock.toISOString()) <= keyFor(calendar.endDate)) {
      const key = keyFor(clock.toISOString());
      buckets.push({ key, label: granularity === "year" ? key : label.format(clock), plays: 0, mix: [0, 0, 0], memory: [0, 0, 0, 0] });
      if (granularity === "day") clock.setUTCDate(clock.getUTCDate() + 1);
      else if (granularity === "month") clock.setUTCMonth(clock.getUTCMonth() + 1);
      else clock.setUTCFullYear(clock.getUTCFullYear() + 1);
    }
  }
  const byBucket = new Map(buckets.map(bucket => [bucket.key, bucket]));
  const tracks = new Map<string, MusicInsightTrack>(), artists = new Map<string, { key: string; name: string; plays: number; tracks: Map<string, MusicInsightTrack> }>();
  const add = (map: Map<string, MusicInsightTrack>, row: Listen) => {
    const track = map.get(row.track.key) || { key: row.track.key, name: row.track.title, artists: row.track.artists, plays: 0 };
    track.plays++; map.set(track.key, track);
  };
  for (const row of rows) {
    add(tracks, row);
    for (const [key, name] of new Map(row.track.artists.map(name => [artistGenreKey(name), name]))) {
      if (!key) continue;
      const artist = artists.get(key) || { key, name, plays: 0, tracks: new Map() };
      artist.plays++; add(artist.tracks, row); artists.set(key, artist);
    }
  }
  const rank = <T extends { key: string; plays: number }>(items: Iterable<T>) => [...items].sort((a, b) => b.plays - a.plays || a.key.localeCompare(b.key));
  const topTracks = rank(tracks.values()).slice(0, MUSIC_MIX_TOP_TRACKS), topKeys = new Set(topTracks.map(track => track.key));
  const week = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  for (const row of rows) {
    const date = dates.get(row.id)!, bucket = byBucket.get(keyFor(date.date))!;
    bucket.plays++;
    bucket.mix[topKeys.has(row.track.key) ? 0 : (history.prior.get(row.id) || 0) >= MUSIC_FAMILIAR_PRIOR_PLAYS ? 1 : 2]++;
    const age = monthIndex(date.month) - history.first.get(row.track.key)!;
    bucket.memory[age < 12 ? 0 : age < 36 ? 1 : age < 60 ? 2 : 3]++;
    week[date.weekday][date.hour]++;
  }
  return { granularity, buckets, topTracks, artists: rank(artists.values()).slice(0, 8).map(artist => ({ key: artist.key, name: artist.name, plays: artist.plays, tracks: rank(artist.tracks.values()) })), week };
}
