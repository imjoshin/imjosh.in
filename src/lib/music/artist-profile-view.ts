import { listeningTimeCalendar } from "./listening-time.ts";
import type { MusicArtistProfile, MusicDataset } from "./types.ts";

/** Adapt lifetime artist aggregates to the shared Music charts without changing their units or denominators. */
export function artistProfileDataset(profile: MusicArtistProfile, generatedAt: string): MusicDataset {
  const listeningTime = listeningTimeCalendar("all", new Date(generatedAt), profile.firstListen, profile.timezone);
  for (const field of ["weekdaysMsPlayed", "hoursMsPlayed", "weekdaysDurationKnown", "hoursDurationKnown"] as const) listeningTime[field] = profile[field];
  return { version: 1, generatedAt, timezone: profile.timezone, period: "all", platform: "all", stats: { plays: profile.plays, artists: 1, tracks: profile.tracks.length, msPlayed: profile.msPlayed, durationKnown: profile.durationKnown, genreUnknown: 0, firstListen: profile.firstListen, lastListen: profile.lastListen, topTracks: profile.tracks, topArtists: [], topAlbums: profile.albums, months: profile.months.map(month => ({ month: month.key, plays: month.plays, msPlayed: month.msPlayed })), weekdays: profile.weekdays, hours: profile.hours, listeningTime, platforms: {} } };
}
