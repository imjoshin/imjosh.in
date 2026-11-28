import type { Listen, MusicSeasonUnique } from "./types.ts";
import { artistGenreKey } from "./artist-genres.ts";
import { musicSeasonArtistLimit, musicSeasonArtistStep, musicSeasonAt, musicSeasons } from "./seasons.ts";

/** Receives only approved, deduplicated listens for one platform. Never publishes events. */
export function aggregateSeasonUnique(listens: Listen[], period: string, now: Date, timezone: string, calendar: ReadonlyMap<string, { year: string; month: string }>): MusicSeasonUnique[] {
  const format = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit" });
  const parts = (date: Date) => {
    const values = Object.fromEntries(format.formatToParts(date).map(part => [part.type, part.value]));
    return { year: Number(values.year), month: Number(values.month) };
  };
  const today = parts(now), year = /^\d{4}$/.test(period) ? Number(period) : null;
  const seasons: MusicSeasonUnique[] = musicSeasons.map(({ key }, index) => ({
    season: key,
    status: period === "30d" ? "not_applicable" : year !== null && today.year * 12 + today.month < year * 12 + index * 3 + 3 ? "incomplete" : "ready",
    artists: [],
  }));
  if (period === "30d") return seasons;
  const counts = musicSeasons.map(() => new Map<string, { key: string; name: string; plays: number; msPlayed: number }>());
  const cutoff = period === "365d" ? now.getTime() - 365 * 86400000 : null;
  for (const listen of listens) {
    if (cutoff !== null && Date.parse(listen.playedAt) < cutoff) continue;
    const date = calendar.get(listen.id)!, bucket = musicSeasonAt(Number(date.year), Number(date.month.slice(5)));
    if (year !== null && bucket.year !== year) continue;
    // Collaborations count once for each distinct credited artist, including case aliases.
    for (const [key, name] of new Map(listen.track.artists.map(name => [artistGenreKey(name), name]))) {
      if (!key) continue;
      const artist = counts[bucket.season].get(key) || { key, name, plays: 0, msPlayed: 0 };
      artist.plays++; artist.msPlayed += listen.msPlayed || 0;
      counts[bucket.season].set(key, artist);
    }
  }
  const leaders = counts.map(artists => [...artists.values()]
    .sort((a, b) => b.plays - a.plays || b.msPlayed - a.msPlayed || a.key.localeCompare(b.key))
    .slice(0, musicSeasonArtistLimit));
  const selected: typeof leaders = leaders.map(() => []);
  const claimed = new Set<string>();
  for (let depth = musicSeasonArtistStep; depth <= musicSeasonArtistLimit; depth += musicSeasonArtistStep) {
    // Pick each round together so season order cannot decide who gets an artist.
    // Completed seasons keep their top ten reserved as well as all five picks.
    // Unfinished calendar seasons participate too, while their cards stay disabled.
    let completed: boolean;
    do {
      const reservations = leaders.map((artists, index) => new Set(artists.slice(0, selected[index].length === 5 ? musicSeasonArtistStep : depth).map(artist => artist.key)));
      const additions = leaders.map((artists, index) => artists.slice(0, depth)
        .filter(artist => !claimed.has(artist.key) && reservations.every((other, peer) => peer === index || !other.has(artist.key)))
        .slice(0, 5 - selected[index].length));
      completed = false;
      additions.forEach((artists, index) => {
        if (artists.length && selected[index].length + artists.length === 5) completed = true;
        selected[index].push(...artists);
        artists.forEach(artist => claimed.add(artist.key));
      });
      // A newly completed season can unlock candidates at this same depth.
    } while (completed);
    if (selected.every(artists => artists.length === 5)) break;
  }
  return seasons.map((season, index) => ({ ...season, artists: season.status !== "ready" ? [] : selected[index]
    .sort((a, b) => b.plays - a.plays || b.msPlayed - a.msPlayed || a.key.localeCompare(b.key))
    .map(({ key, name, plays }) => ({ key, name, plays, url: null, image: null })) }));
}
