"use client";

import { ScrollView } from "./scroll-view";
import { useMemo } from "react";
import { useArtistBinges, useArtistCollection, useArtistProfile } from "./use-artist-collection";
import { useArtistProfilePresentation } from "./use-artist-profile-presentation";
import { MusicArtistAvatar } from "./music-artist-avatar";
import { MusicHoverProvider, MusicLink } from "./music-entity-link";
import { ListeningChart } from "./music-history-charts";
import { ArtistLifetimeChart } from "./music-artist-charts";
import { MusicArtistConcentration } from "./music-listening-insights";
import { MusicArtistSoundtrack } from "./music-artist-soundtrack";
import { MusicArtistObsessions, MusicArtistYearFavorites } from "./music-artist-experiments";
import { BingeChart, BingeInfo } from "./music-binges";
import { artistBinges } from "@/lib/music/artist-binges";
import { artistAlbumConcentration, artistListeningInterpretation } from "@/lib/music/artist-catalog";
import { artistProfileDataset } from "@/lib/music/artist-profile-view";
import { formatListeningTime } from "@/lib/music/listening-time";
import { musicPlaceholderStyle } from "@/lib/music/placeholder";
import { spotifyEntityUrl, spotifyImage } from "@/lib/music/entity-links";
import type { MusicArtistProfile, MusicArtistRecording, MusicArtistSummary, MusicBingeDataset, MusicEntityDataset } from "@/lib/music/types";
import "./music-artists.css";
import "./music-artist-entrance.css";

const number = (value: number) => new Intl.NumberFormat("en-US").format(value);
const percent = (value: number, total: number) => value > 0 && total > 0 && value / total * 100 < .1 ? "<0.1%" : `${new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(total ? value / total * 100 : 0)}%`;
const date = (value: string) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", dateStyle: "medium" }).format(new Date(`${value}T12:00:00Z`));
const month = (value: string) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", year: "numeric", month: "long" }).format(new Date(`${value}-01T12:00:00Z`));

export function MusicArtistProfileView({ id, initialArtist }: { id: string; initialArtist: MusicArtistSummary }) {
  return <><ArtistProfileView key={id} id={id} initialArtist={initialArtist} /><noscript><h1 className="artist-name">{initialArtist.name}</h1><p className="artist-note">{number(initialArtist.plays)} recorded {initialArtist.plays === 1 ? "play" : "plays"} · #{initialArtist.rank} all time</p></noscript></>;
}

function ArtistProfileView({ id, initialArtist }: { id: string; initialArtist: MusicArtistSummary }) {
  const { data, error: collectionError, retry: retryCollection } = useArtistCollection(id);
  const { profile, collection, error, retry } = useArtistProfile(data, id);
  const artist = (collection || data)?.directory.artists.find(item => item.id === id);
  const binges = useArtistBinges(collection?.manifest.files.binges, !!artist && artist.rank <= 100);
  const ready = !!(profile && artist && collection);
  const failed = error || collectionError;
  const presentation = useArtistProfilePresentation(ready, failed);
  if (!/^[a-f0-9]{24}$/.test(id)) return <div className="panel artist-empty"><h1 className="font-display text-[48px]">Artist not found</h1><p className="artist-note mt-4">This artist isn’t in the recorded listening history. Return to the artist list to find a familiar name.</p></div>;
  if (!profile || !artist || !collection) {
    if (failed) return <div className="panel artist-empty"><p className="music-label">A closer listen.</p><h1 className="font-display text-[clamp(40px,7vw,80px)] leading-tight mt-4">{initialArtist.name}</h1><p role="status" className="artist-note mt-4">This artist’s listening history is unavailable right now.</p><button type="button" className="pill mt-5" onClick={() => { retryCollection(); retry(); }}>Try again</button></div>;
    return presentation === "loading" ? <div className="artist-profile-loader" role="status"><span className="artist-profile-spinner" aria-hidden="true" /><span className="sr-only">Loading {initialArtist.name}’s listening history…</span></div> : null;
  }
  if (presentation === "pending" || presentation === "loading") return null;
  return <>{failed && <p role="status" className="artist-note">The latest update is unavailable. Showing the saved artist profile. <button type="button" className="text-accent underline" onClick={() => { retryCollection(); retry(); }}>Try again</button></p>}<ArtistProfileContent key={id} artist={artist} profile={profile} binges={binges} totalPlays={collection.directory.totalPlays} generatedAt={collection.manifest.generatedAt} entrance={presentation} /></>;
}

function ArtistProfileContent({ artist, profile, binges, totalPlays, generatedAt, entrance }: { artist: MusicArtistSummary; profile: MusicArtistProfile; binges: MusicBingeDataset | null; totalPlays: number; generatedAt: string; entrance: "instant" | "animated" }) {
  const dataset = useMemo(() => artistProfileDataset(profile, generatedAt), [profile, generatedAt]);
  const hover = useMemo<MusicEntityDataset>(() => ({ version: 1, generatedAt, timezone: profile.timezone, entities: profile.entities }), [profile, generatedAt]);
  const firstYear = Number(profile.firstListen.slice(0, 4)), lastYear = Number(new Intl.DateTimeFormat("en-CA", { timeZone: profile.timezone, year: "numeric" }).format(new Date(generatedAt)));
  const recordedYears = new Map(profile.years.map(item => [item.key, item]));
  const years = Array.from({ length: Math.max(1, lastYear - firstYear + 1) }, (_, i) => { const key = String(firstYear + i); return recordedYears.get(key) || { key, plays: 0, firstPlays: 0, repeatPlays: 0 }; });
  const peakYear = [...profile.years].sort((a, b) => b.plays - a.plays || a.key.localeCompare(b.key))[0];
  const peakMonth = [...profile.months].sort((a, b) => b.plays - a.plays || a.key.localeCompare(b.key))[0];
  const topFive = profile.tracks.slice(0, 5).reduce((sum, track) => sum + track.plays, 0);
  const albums = artist.rank <= 100 && profile.catalog ? artistAlbumConcentration(profile).filter(album => album.tracks.length >= 5) : [];
  const featuredBinges = artist.rank <= 100 ? artistBinges(profile, binges) : [];
  return <MusicHoverProvider initialData={hover} api={false} resetKey={artist.id}><div className="artist-profile" data-entrance={entrance} data-analytics-item-type="artist" data-analytics-item-name={artist.name} data-analytics-item-artists={artist.name} data-analytics-period="all">
    <header className="artist-profile-hero" data-analytics-view="artist_profile">
      <MusicArtistAvatar name={artist.name} image={artist.image} large />
      <div className="artist-profile-identity min-w-0">
        <p className="music-label">Every era. Every recorded listen.</p>
        <h1 className="artist-name">{artist.name}</h1>
        {artist.genres.length > 0 && <div className="artist-genre-tags" aria-label="Artist genres">{artist.genres.map(genre => <span key={genre}>{genre}</span>)}</div>}
        <a href={spotifyEntityUrl({ kind: "artist", name: artist.name, url: artist.url })} target="_blank" rel="noopener noreferrer" className="pill mt-5">Find on Spotify<span className="sr-only"> (opens in a new tab)</span></a>
      </div>
      <dl className="artist-first-last">
        <div><dt className="music-label">First recorded <span className="block sm:inline">listen</span></dt><dd>{date(profile.firstListen)}</dd></div>
        <div><dt className="music-label">Last recorded <span className="block sm:inline">listen</span></dt><dd>{date(profile.lastListen)}</dd></div>
      </dl>
    </header>
    <section aria-label="Lifetime artist statistics" className="artist-stat-grid" data-analytics-view="artist_overview">{[
      ["Recorded plays", number(profile.plays), "Across the collection"],
      ["All-time rank", `#${number(artist.rank)}`, "Among artists by recorded plays"],
      ["Share of listening", percent(profile.plays, totalPlays), "Of all recorded plays"],
      ["Measured listening", formatListeningTime(profile.durationKnown ? profile.msPlayed : null), `${number(profile.durationKnown)} of ${number(profile.plays)} plays have measured time`],
      ["Different songs", number(profile.tracks.length), "Distinct recorded titles and credits"],
      ["Known albums", number(profile.albums.length), "Where album metadata is available"],
    ].map(([label, value, note]) => <div className="panel artist-stat" key={label}><h2 className="music-label">{label}</h2><p className="artist-stat-value">{value}</p><p className="artist-note">{note}</p></div>)}</section>
    <section className="artist-section artist-profile-history" aria-labelledby="artist-history-heading"><SectionHeading id="artist-history-heading" label="The long view" title="A listening history." /><div className="artist-two-columns"><ListeningChart data={dataset} /><ArtistLifetimeChart title="Year after year." description="Every calendar year, including the quieter ones." kind="bars" chart="artist_years" items={years.map(year => ({ key: year.key, label: year.key, value: year.plays }))} /></div></section>
    <section className="artist-section" aria-labelledby="artist-favorites-heading"><SectionHeading id="artist-favorites-heading" label="The ones that stick" title="Back for another listen." /><div className="artist-two-columns items-start"><ArtistRecordings profile={profile} kind="track" /><ArtistRecordings profile={profile} kind="album" /></div></section>
    {featuredBinges.length > 0 && <section className="artist-section" data-analytics-view="artist_binges" aria-labelledby="artist-binges-heading"><div><p className="music-label">Songs that had a moment</p><div className="music-binge-heading"><h2 id="artist-binges-heading" className="font-display text-[clamp(34px,4vw,46px)] leading-none mt-3">The one-time binge.</h2><BingeInfo artistPage /></div><p className="artist-note mt-3">Songs that had one big moment, then fell out of rotation.</p></div><div className="artist-binge-list">{featuredBinges.map((item, index) => <div className="artist-binge-row" key={item.key} data-analytics-item-rank={index + 1} data-analytics-item-group={item.key}><div className="artist-binge-record"><MusicLink entity={{ kind: "track", name: item.name, artists: item.artists, url: item.url, image: item.image }} analyticsSlot="cover" className="music-binge-cover"><span className="music-cover block aspect-square w-full rounded-[14px]" style={musicPlaceholderStyle(item.name)}>{spotifyImage(item.image) ? <img src={spotifyImage(item.image)} width="180" height="180" loading="lazy" alt="" /> : <span aria-hidden="true">♫</span>}</span></MusicLink><h3 className="artist-binge-title"><MusicLink entity={{ kind: "track", name: item.name, artists: item.artists, url: item.url, image: item.image }}>{item.name}</MusicLink></h3><p className="artist-note mt-1">{item.artists.join(", ")}</p></div><BingeChart item={item} artistPage /></div>)}</div></section>}
    <MusicArtistConcentration data={dataset} chart="artist_song_concentration" group={profile.id} className="artist-catalog-depth" rows={[
      { key: profile.id, name: artist.name, label: "The whole discography", plays: profile.plays, tracks: profile.tracks, url: artist.url, image: artist.image },
      ...albums.map((album, index) => ({ ...album, dividerBefore: index === 0, rank: index + 1 })),
    ]} description={artistListeningInterpretation(profile) + (albums.length ? " Below: the same split for albums with at least five different recorded tracks." : "")} />
    {artist.rank <= 100 && profile.catalog && <><MusicArtistSoundtrack profile={profile} generatedAt={generatedAt} /><MusicArtistObsessions profile={profile} /><MusicArtistYearFavorites profile={profile} generatedAt={generatedAt} /></>}
    <section className="artist-section" aria-labelledby="artist-milestones-heading" data-analytics-view="artist_milestones"><SectionHeading id="artist-milestones-heading" label="A few things to remember" title="Little milestones." /><dl className="artist-milestones">{[
      ["Busiest year", peakYear?.key || "Unavailable", `${number(peakYear?.plays || 0)} recorded plays`],
      ["Busiest month", peakMonth ? month(peakMonth.key) : "Unavailable", `${number(peakMonth?.plays || 0)} recorded plays`],
      ["Busiest day", date(profile.busiestDay.date), `${number(profile.busiestDay.plays)} recorded plays`],
      ["Days with a listen", number(profile.activeDays), "Different Eastern calendar dates"],
      ["Years with a listen", number(profile.activeYears), "Different calendar years"],
      ["Longest recorded streak", `${number(profile.longestStreak.days)} ${profile.longestStreak.days === 1 ? "day" : "days"}`, `${date(profile.longestStreak.start)} to ${date(profile.longestStreak.end)}`],
      ["The top five songs", percent(topFive, profile.plays), `${number(topFive)} of this artist’s recorded plays`],
      ["Measured-time coverage", percent(profile.durationKnown, profile.plays), "Track length is never substituted"],
    ].map(([label, value, detail]) => <div className="panel" key={label}><dt className="music-label">{label}</dt><dd className="font-display text-[30px] leading-tight mt-3">{value}</dd><dd className="artist-note mt-2">{detail}</dd></div>)}</dl></section>
    <p className="artist-note artist-collection-note">Based on the recorded history, updated {date(new Intl.DateTimeFormat("en-CA", { timeZone: profile.timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(generatedAt)))}. Some history is missing, including Google Play Music from around November 2014 through April 2020. First listens and streaks describe the available records.</p>
  </div></MusicHoverProvider>;
}

function SectionHeading({ id, label, title }: { id: string; label: string; title: string }) {
  return <div><p className="music-label">{label}</p><h2 id={id} className="font-display text-[clamp(34px,4vw,46px)] leading-none mt-3">{title}</h2></div>;
}
function ArtistRecordings({ profile, kind }: { profile: MusicArtistProfile; kind: "track" | "album" }) {
  const recordings: MusicArtistRecording[] = (kind === "track" ? profile.tracks : profile.albums).slice(0, 100);
  return <section className="panel artist-recordings" data-analytics-view={`artist_${kind}s`} data-analytics-metric={`${kind}s`} aria-label={`Favorite ${kind}s`}><div className="artist-list-heading"><h3 className="font-display text-[36px]">Favorite <em className="text-accent">{kind === "track" ? "tracks." : "albums."}</em></h3><span className="artist-note">All time</span></div><ScrollView axis="y" className="music-ranking-scroll" role="region" tabIndex={0} aria-label={`Favorite ${kind}s list`}><ol>{recordings.map((recording, index) => {
    const entity = profile.entities[recording.key], image = spotifyImage(recording.image);
    return <li key={recording.key} data-analytics-item-rank={index + 1}><span className="artist-recording-rank" aria-hidden="true">{index + 1}</span><span className="artist-recording-art" aria-hidden="true" style={musicPlaceholderStyle(recording.name)}>{image ? <img src={image} width="48" height="48" alt="" loading="lazy" /> : recording.name[0]}</span><div className="min-w-0 flex-1"><MusicLink entity={{ kind, name: recording.name, artists: recording.artists, url: recording.url, image: recording.image }} details={entity} className="artist-recording-name">{recording.name}</MusicLink><p className="artist-note">{kind === "album" ? `${number(recording.tracks)} ${recording.tracks === 1 ? "song" : "songs"}` : recording.artists.join(", ")}</p></div><div className="artist-recording-count"><strong>{number(recording.plays)}</strong><span>{percent(recording.plays, profile.plays)}</span></div></li>;
  })}</ol></ScrollView>{!recordings.length && <p className="artist-note py-5">No verified {kind} metadata is available for these recorded plays yet.</p>}</section>;
}
