export type MusicPlatform = "spotify" | "google-play-music" | "youtube-music";
export const platformLabels: Record<MusicPlatform, string> = { spotify: "Spotify", "google-play-music": "Google Play Music", "youtube-music": "YouTube Music" };

export interface MusicTrack {
  key: string;
  title: string;
  artists: string[];
  album: string | null;
  albumArtists?: string[];
  platformId: string | null;
  isrc: string | null;
  url: string | null;
  image: string | null;
  genres: string[];
  labels?: string[];
}

/** Private canonical event. Raw provider records are archived separately, without field loss. */
export interface Listen {
  version: 1;
  id: string;
  platform: MusicPlatform;
  playedAt: string;
  timestampKind: "start" | "end" | "activity";
  timestampPrecision: "second" | "minute";
  msPlayed: number | null;
  trackDurationMs: number | null;
  skipped: boolean | null;
  privateSession: boolean | null;
  media: "music" | "podcast" | "video";
  track: MusicTrack;
  source: "extended-export" | "account-export" | "takeout" | "api";
  rawRef: string;
}

export interface RankedMusic {
  key: string;
  name: string;
  artists: string[];
  image: string | null;
  url: string | null;
  plays: number;
  msPlayed: number;
}

export type MusicEntityKind = "track" | "album" | "artist";
export interface MusicEntityRef {
  kind: MusicEntityKind;
  name: string;
  artists?: string[];
  url?: string | null;
  image?: string | null;
}
export interface MusicEntity extends MusicEntityRef {
  profileId?: string;
  profileSlug?: string;
  key: string;
  plays: number;
  firstListen: string | null;
  lastListen: string | null;
  genres: string[];
  album?: string | null;
  albumArtists?: string[];
  tracks: number;
  msPlayed: number;
  durationKnown: number;
}
export interface MusicEntityDataset {
  version: 1;
  generatedAt: string;
  timezone: string;
  entities: Record<string, MusicEntity>;
}

export interface MusicArtistAlias { id: string; name: string; slug?: string }
export interface MusicArtistSummary {
  id: string;
  /** Absent only in public datasets published before canonical name URLs. */
  slug?: string;
  aliases?: MusicArtistAlias[];
  name: string;
  genres: string[];
  image: string | null;
  url: string | null;
  plays: number;
  rank: number;
}
export interface MusicArtistDirectory {
  version: 1;
  timezone: string;
  totalPlays: number;
  artists: MusicArtistSummary[];
}
export interface MusicArtistRecording extends RankedMusic { tracks: number }
export interface MusicArtistCatalog {
  tracks: Record<string, Record<string, number>>;
  albums: Record<string, { months: Record<string, number>; tracks: { key: string; plays: number }[]; years?: Record<string, Record<string, number>> }>;
}
/** Content-addressed lifetime aggregates. The manifest supplies the collection date. */
export interface MusicArtistProfile {
  version: 1;
  id: string;
  timezone: string;
  plays: number;
  msPlayed: number;
  durationKnown: number;
  firstListen: string;
  lastListen: string;
  tracks: MusicArtistRecording[];
  albums: MusicArtistRecording[];
  months: { key: string; plays: number; msPlayed: number; newTracks: number; distinctTracks: number }[];
  years: { key: string; plays: number; firstPlays: number; repeatPlays: number }[];
  weekdays: number[];
  hours: number[];
  weekdaysMsPlayed: number[];
  hoursMsPlayed: number[];
  weekdaysDurationKnown: number[];
  hoursDurationKnown: number[];
  week: number[][];
  activeDays: number;
  activeYears: number;
  longestStreak: { days: number; start: string; end: string };
  busiestDay: { date: string; plays: number };
  entities: Record<string, MusicEntity>;
  /** Detailed recording history for the current lifetime top 100 artists. */
  catalog?: MusicArtistCatalog;
}

export interface MusicListeningTime {
  startDate: string;
  endDate: string;
  days: number;
  weekdayDays: number[];
  weekdaysMsPlayed: number[];
  hoursMsPlayed: number[];
  weekdaysDurationKnown: number[];
  hoursDurationKnown: number[];
}

export type MusicSeason = "winter" | "spring" | "summer" | "autumn";
export interface MusicSeasonUnique {
  season: MusicSeason;
  status: "ready" | "incomplete" | "not_applicable";
  artists: Pick<RankedMusic, "key" | "name" | "plays" | "url" | "image">[];
}

export type MusicInsightTrack = Pick<RankedMusic, "key" | "name" | "artists" | "plays">;
export interface MusicInsightBucket extends MusicBucket {
  plays: number;
  /** Period top twenty, other familiar (3+ prior), and new (0–2 prior) plays. */
  mix: [number, number, number];
  /** Months since first recorded: under 12, 12–35, 36–59, and 60+. */
  memory: [number, number, number, number];
}
export interface MusicListeningInsights {
  granularity: MusicChartGranularity;
  buckets: MusicInsightBucket[];
  topTracks: MusicInsightTrack[];
  artists: { key: string; name: string; plays: number; tracks: MusicInsightTrack[] }[];
  /** Monday-first recorded play counts, one cell per Eastern hour. */
  week: number[][];
}

export interface MusicStats {
  plays: number;
  artists: number;
  tracks: number;
  msPlayed: number;
  durationKnown: number;
  genreUnknown: number;
  firstListen: string | null;
  lastListen: string | null;
  topTracks: RankedMusic[];
  topArtists: RankedMusic[];
  topAlbums: RankedMusic[];
  months: { month: string; plays: number; msPlayed: number }[];
  /** Daily aggregates for the rolling 30-day view; absent in older summaries. */
  days?: { date: string; plays: number; msPlayed: number }[];
  weekdays: number[];
  hours: number[];
  /** Measured duration and calendar-day denominators; absent in older summaries. */
  listeningTime?: MusicListeningTime;
  /** Distinct seasonal favorites selected in widening rounds; absent in older summaries. */
  seasonUnique?: MusicSeasonUnique[];
  /** Compact listening-pattern aggregates; absent in older summaries. */
  insights?: MusicListeningInsights;
  platforms: Partial<Record<MusicPlatform, number>>;
}

export interface MusicDataset {
  version: 1;
  generatedAt: string;
  timezone: string;
  period: string;
  platform: MusicPlatform | "all";
  stats: MusicStats;
}

export interface MusicRecommendedTrack extends RankedMusic {
  period: "all" | "6m";
}
export interface MusicRecommendedArtist extends RankedMusic {
  tracks: MusicRecommendedTrack[];
}
export interface MusicRecommendationsDataset {
  version: 1;
  generatedAt: string;
  timezone: string;
  period: "6m";
  platform: "all";
  artists: MusicRecommendedArtist[];
}

export interface MusicArtistSeason {
  key: string;
  label: string;
  plays: number;
}
export interface MusicHistoryArtist {
  key: string;
  name: string;
  plays: number;
  topSeasons: number;
  seasonPlays: number[];
  url?: string | null;
  image?: string | null;
}
export interface MusicArtistHistoryDataset {
  version: 1;
  generatedAt: string;
  timezone: string;
  period: "all";
  platform: "all";
  startYear: number | null;
  endYear: number;
  recentSeasons: number;
  buckets: MusicArtistSeason[];
  groups: { key: "all-time" | "recent" | "past"; artists: MusicHistoryArtist[] }[];
}

export interface MusicManifest {
  version: 1;
  generatedAt: string;
  timezone: string;
  periods: string[];
  platforms: MusicPlatform[];
  files: Record<string, string>;
  notes: string[];
}

export type SoundtrackMetric = "genres" | "artists" | "albums";
export type MusicChartGranularity = "day" | "month" | "year";
export interface MusicBucket { key: string; label: string }
export interface SoundtrackSeries {
  key: string;
  name: string;
  artists: string[];
  url?: string | null;
  image?: string | null;
  /** Qualifying plays per bucket, including buckets outside this series' top five; lower counts are zero. */
  plays: number[];
}
export interface SoundtrackMetricData {
  series: SoundtrackSeries[];
  classifiedPlays: number;
  unclassifiedPlays: number;
}
export interface MusicSoundtrackDataset {
  version: 1;
  generatedAt: string;
  timezone: string;
  platform: MusicPlatform | "all";
  period: string;
  granularity: MusicChartGranularity;
  buckets: MusicBucket[];
  metrics: Record<SoundtrackMetric, SoundtrackMetricData>;
  minimumPlays?: number;
  songFiles?: Partial<Record<SoundtrackMetric, Record<string, string>>>;
}

export interface MusicSongCounts {
  key: string;
  plays: number;
  buckets: Record<string, number>;
}

export interface MusicSongsDataset {
  version: 1;
  generatedAt: string;
  period: string;
  metric: SoundtrackMetric;
  key: string;
  tracks: MusicSongCounts[];
  entities: Record<string, MusicEntity>;
}

export interface SpotifySnapshot {
  generatedAt: string;
  ranges: Record<string, { tracks: RankedMusic[]; artists: RankedMusic[] }>;
  playlists: { id: string; name: string; image: string | null; url: string; tracks: number }[];
}

export interface MusicRecentTrack {
  id: string;
  key: string;
  name: string;
  artists: string[];
  album: string | null;
  url: string | null;
  image: string | null;
}

export interface MusicPlaybackSnapshot {
  version: 1;
  checkedAt: string;
  status?: "playing" | "stopped" | "unknown";
  /** Legacy observations may include an expiry, which current playback ignores. */
  expiresAt?: string;
  artistImages?: { name: string; image: string | null }[];
  recentTracks?: MusicRecentTrack[];
  track: { key: string; name: string; artists: string[]; album: string | null; url: string | null; image: string | null } | null;
}

/** Public 30-day aggregates from eligible historical Spotify exports. */
export interface MusicBinge {
  key: string; name: string; artists: string[]; image: string | null; url: string | null;
  bingeStart: string; bingeScore: number; afterScore: number;
  buckets: { start: string; score: number; plays: number; skips: number }[];
}
export interface MusicBingeDataset { version: 1; period: "all"; tracks: MusicBinge[] }
