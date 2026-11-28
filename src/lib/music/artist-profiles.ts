import { MUSIC_TIMEZONE, publicMusicListens } from "./aggregate.ts";
import { artistGenreKey } from "./artist-genres.ts";
import { musicEntityKey } from "./entity-links.ts";
import { digest } from "./normalize.ts";
import type { Listen, MusicArtistDirectory, MusicArtistProfile, MusicEntity, MusicArtistRecording, MusicArtistCatalog } from "./types.ts";

const ordered = <T extends { key: string; plays: number; msPlayed: number }>(values: Iterable<T>) => [...values].sort((a, b) => b.plays - a.plays || b.msPlayed - a.msPlayed || a.key.localeCompare(b.key));
export const artistProfileId = (name: string) => digest(musicEntityKey("artist", name)).slice(0, 24);

/** One pass over approved events for every artist. Only explicit aggregate fields leave this function. */
export function aggregateArtistProfiles(input: Listen[], entities: Record<string, MusicEntity>, genres: Record<string, { genres: string[] }>, now = new Date(), timezone = MUSIC_TIMEZONE) {
  const rows = publicMusicListens(input, now);
  const dateFormat = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23", weekday: "short" });
  type Acc = { profile: MusicArtistProfile; tracks: Map<string, MusicArtistRecording>; albums: Map<string, MusicArtistRecording & { trackKeys: Set<string> }>; days: Map<string, number>; months: Map<string, { key: string; plays: number; msPlayed: number; newTracks: number }>; years: Map<string, { key: string; plays: number; firstPlays: number; repeatPlays: number }> };
  const artists = new Map<string, Acc>();
  for (const row of rows) {
    const parts = Object.fromEntries(dateFormat.formatToParts(new Date(row.playedAt)).map(part => [part.type, part.value]));
    const day = `${parts.year}-${parts.month}-${parts.day}`, month = day.slice(0, 7), hour = Number(parts.hour), weekday = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(parts.weekday);
    const trackKey = musicEntityKey("track", row.track.title, row.track.artists);
    const credits = new Map(row.track.artists.map(name => [artistGenreKey(name), name]));
    for (const [key, name] of credits) {
      if (!key) continue;
      let acc = artists.get(key);
      if (!acc) {
        const profile: MusicArtistProfile = { version: 1, id: artistProfileId(name), timezone, plays: 0, msPlayed: 0, durationKnown: 0, firstListen: day, lastListen: day, tracks: [], albums: [], months: [], years: [], weekdays: Array(7).fill(0), hours: Array(24).fill(0), weekdaysMsPlayed: Array(7).fill(0), hoursMsPlayed: Array(24).fill(0), weekdaysDurationKnown: Array(7).fill(0), hoursDurationKnown: Array(24).fill(0), week: Array.from({ length: 7 }, () => Array(24).fill(0)), activeDays: 0, activeYears: 0, longestStreak: { days: 0, start: day, end: day }, busiestDay: { date: day, plays: 0 }, entities: {} };
        acc = { profile, tracks: new Map(), albums: new Map(), days: new Map(), months: new Map(), years: new Map() }; artists.set(key, acc);
      }
      const { profile } = acc, ms = row.msPlayed || 0, known = Number(row.msPlayed !== null);
      profile.plays++; profile.msPlayed += ms; profile.durationKnown += known; profile.lastListen = day;
      profile.weekdays[weekday]++; profile.hours[hour]++; profile.week[weekday][hour]++;
      profile.weekdaysMsPlayed[weekday] += ms; profile.hoursMsPlayed[hour] += ms;
      profile.weekdaysDurationKnown[weekday] += known; profile.hoursDurationKnown[hour] += known;
      acc.days.set(day, (acc.days.get(day) || 0) + 1);
      const isNew = !acc.tracks.has(trackKey);
      const bucket = acc.months.get(month) || { key: month, plays: 0, msPlayed: 0, newTracks: 0 };
      bucket.plays++; bucket.msPlayed += ms; bucket.newTracks += Number(isNew); acc.months.set(month, bucket);
      const year = acc.years.get(parts.year) || { key: parts.year, plays: 0, firstPlays: 0, repeatPlays: 0 };
      year.plays++; year.firstPlays += Number(isNew); year.repeatPlays += Number(!isNew); acc.years.set(parts.year, year);
      const entity = entities[trackKey];
      const track = acc.tracks.get(trackKey) || { key: trackKey, name: row.track.title, artists: [...new Set(row.track.artists)], image: entity?.image || null, url: entity?.url || null, plays: 0, msPlayed: 0, tracks: 1 };
      track.plays++; track.msPlayed += ms; acc.tracks.set(trackKey, track);
      if (row.track.album) {
        const names = row.track.albumArtists?.length ? row.track.albumArtists : row.track.artists;
        const albumKey = musicEntityKey("album", row.track.album, names), metadata = entities[albumKey];
        const album = acc.albums.get(albumKey) || { key: albumKey, name: row.track.album, artists: names, image: metadata?.image || null, url: metadata?.url || null, plays: 0, msPlayed: 0, tracks: 0, trackKeys: new Set<string>() };
        album.plays++; album.msPlayed += ms; album.trackKeys.add(trackKey); album.tracks = album.trackKeys.size; acc.albums.set(albumKey, album);
      }
    }
  }
  const profiles: Record<string, MusicArtistProfile> = {};
  const ranked = [...artists.entries()].sort(([a, aa], [b, bb]) => bb.profile.plays - aa.profile.plays || bb.profile.msPlayed - aa.profile.msPlayed || a.localeCompare(b));
  const directory: MusicArtistDirectory = { version: 1, timezone, totalPlays: rows.length, artists: [] };
  const catalogs = new Map(ranked.slice(0, 100).map(([key]) => [key, { tracks: {}, albums: {} } as MusicArtistCatalog]));
  // A second shared pass enriches only the top 100. Album membership follows
  // each source play, including recordings that occur on multiple albums.
  for (const row of rows) {
    const date = Object.fromEntries(dateFormat.formatToParts(new Date(row.playedAt)).map(part => [part.type, part.value]));
    const month = `${date.year}-${date.month}`, trackKey = musicEntityKey("track", row.track.title, row.track.artists);
    for (const artist of new Set(row.track.artists.map(artistGenreKey))) {
      const catalog = catalogs.get(artist); if (!catalog) continue;
      const months = catalog.tracks[trackKey] ||= {}; months[month] = (months[month] || 0) + 1;
      if (!row.track.album) continue;
      const key = musicEntityKey("album", row.track.album, row.track.albumArtists?.length ? row.track.albumArtists : row.track.artists);
      const album = catalog.albums[key] ||= { months: {}, tracks: [], years: {} };
      album.months[month] = (album.months[month] || 0) + 1;
      const year = album.years![date.year] ||= {};
      year[trackKey] = (year[trackKey] || 0) + 1;
      const recording = album.tracks.find(track => track.key === trackKey);
      if (recording) recording.plays++; else album.tracks.push({ key: trackKey, plays: 1 });
    }
  }
  for (const [index, [key, acc]] of ranked.entries()) {
    const { profile } = acc;
    profile.catalog = catalogs.get(key);
    if (profile.catalog) for (const album of Object.values(profile.catalog.albums)) album.tracks.sort((a, b) => b.plays - a.plays || a.key.localeCompare(b.key));
    const entity = entities[musicEntityKey("artist", key)];
    const name = entity?.name || key;
    directory.artists.push({ id: profile.id, name, genres: [...genres[key]?.genres || []], image: entity?.image || null, url: entity?.url || null, plays: profile.plays, rank: index + 1 });
    profile.tracks = ordered(acc.tracks.values());
    profile.albums = ordered(acc.albums.values()).map(({ trackKeys: _keys, ...album }) => album);
    let cumulative = 0;
    profile.months = [...acc.months.values()].sort((a, b) => a.key.localeCompare(b.key)).map(month => ({ ...month, distinctTracks: cumulative += month.newTracks }));
    profile.years = [...acc.years.values()].sort((a, b) => a.key.localeCompare(b.key));
    profile.activeDays = acc.days.size; profile.activeYears = acc.years.size;
    let previous = "", start = "", streak = 0;
    for (const [date, plays] of [...acc.days].sort(([a], [b]) => a.localeCompare(b))) {
      if (Date.parse(date) - Date.parse(previous) === 86400000) streak++; else { start = date; streak = 1; }
      if (streak > profile.longestStreak.days) profile.longestStreak = { days: streak, start, end: date };
      if (plays > profile.busiestDay.plays) profile.busiestDay = { date, plays };
      previous = date;
    }
    // Hover cards retain complete all-time entity totals, independently of this artist's album subset.
    const include = (entityKey: string) => { if (entities[entityKey]) profile.entities[entityKey] = entities[entityKey]; };
    include(musicEntityKey("artist", name));
    for (const recording of [...profile.tracks, ...profile.albums]) {
      include(recording.key);
      for (const credit of recording.artists) include(musicEntityKey("artist", credit));
      const track = entities[recording.key];
      if (track?.album) include(musicEntityKey("album", track.album, track.albumArtists));
    }
    profiles[profile.id] = profile;
  }
  return { directory, profiles };
}
