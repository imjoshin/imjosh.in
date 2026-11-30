import { publicMusicListens } from "./aggregate.ts";
import { musicEntityKey } from "./entity-links.ts";
import { googlePlayMusicGap } from "./history-gap.ts";
import type { Listen, MusicBinge, MusicBingeDataset } from "./types.ts";

const span = 30 * 86400000;
/** Reasons are a private lookup by canonical event ID, never serialized. */
export function aggregateBinges(input: Listen[], reasons: Map<string, string>, now = new Date()): MusicBingeDataset {
  const groups = new Map<string, Listen[]>();
  const approved = publicMusicListens(input, now).filter(row => row.platform === "spotify" && row.source === "extended-export" && row.msPlayed !== null && Date.parse(row.playedAt) >= Date.UTC(2020, 0, 1) && reasons.has(row.id));
  const coverageEnd = approved.reduce((latest, row) => Math.max(latest, Date.parse(row.playedAt)), 0);
  for (const row of approved) {
    const key = musicEntityKey("track", row.track.title, row.track.artists);
    const list = groups.get(key) || []; list.push(row); groups.set(key, list);
  }
  const tracks: MusicBinge[] = [];
  for (const [key, list] of groups) {
    list.sort((a, b) => a.playedAt.localeCompare(b.playedAt));
    const times = list.map(row => Date.parse(row.playedAt)), prefix = [0];
    for (const row of list) prefix.push(prefix.at(-1)! + Number(row.msPlayed! < 45000 && reasons.get(row.id) === "fwdbtn"));
    let j = 0, k = 0, best: { index: number; score: number; after: number } | null = null;
    for (let i = 0; i < list.length; i++) {
      const start = times[i];
      if (start + 3 * span > coverageEnd) break;
      if (start < googlePlayMusicGap.end && start + 3 * span > googlePlayMusicGap.start) continue;
      j = Math.max(i, j); while (j < list.length && times[j] < start + span) j++;
      const count = j - i, skipped = prefix[j] - prefix[i], score = count - skipped * 2.5;
      if (score <= 20 || skipped / count >= .2) continue;
      k = Math.max(k, j); while (k < list.length && times[k] < start + 3 * span) k++;
      const after = k - j - (prefix[k] - prefix[j]) * 2.5;
      if (after >= 10) continue;
      if (!best || score > best.score || (score === best.score && after < best.after)) best = { index: i, score, after };
    }
    if (!best) continue;
    const anchor = times[best.index];
    // The immediately preceding period may be part of the same binge. Other
    // non-overlapping periods before it, or any later period, disqualify it.
    let repeat = false, end = 0;
    for (let i = 0; i < times.length; i++) {
      const start = times[i];
      if (start < anchor + span && start + span > anchor - span) continue;
      end = Math.max(end, i); while (end < times.length && times[end] < start + span) end++;
      if ((end - i) - (prefix[end] - prefix[i]) * 2.5 >= best.score * .9) { repeat = true; break; }
    }
    // The last possible earlier window may start before its first play.
    if (!repeat) {
      const earlier = anchor - 2 * span;
      const from = times.findIndex(time => time >= earlier);
      if (from >= 0) {
        let to = from; while (to < times.length && times[to] < anchor - span) to++;
        repeat = to - from - (prefix[to] - prefix[from]) * 2.5 >= best.score * .9;
      }
    }
    if (repeat) continue;
    const first = Math.floor((Date.UTC(2020, 0, 1) - anchor) / span), last = Math.floor((now.getTime() - anchor) / span);
    const buckets = Array.from({ length: last - first + 1 }, (_, i) => ({ start: new Date(Math.max(Date.UTC(2020, 0, 1), anchor + (first + i) * span)).toISOString().slice(0, 10), score: 0, plays: 0, skips: 0 }));
    for (let i = 0; i < list.length; i++) {
      const bucket = buckets[Math.floor((times[i] - anchor) / span) - first];
      bucket.plays++; bucket.skips += prefix[i + 1] - prefix[i];
    }
    for (const bucket of buckets) bucket.score = bucket.plays - bucket.skips * 2.5;
    // Include quiet and partial periods after the binge, but not the binge itself.
    const following = buckets.slice(-first + 1);
    if (following.reduce((sum, bucket) => sum + bucket.score, 0) > 2 * following.length) continue;
    const item = list[best.index].track;
    tracks.push({ key, name: item.title, artists: item.artists, image: item.image, url: item.url, bingeStart: new Date(anchor).toISOString().slice(0, 10), bingeScore: best.score, afterScore: best.after, buckets });
  }
  tracks.sort((a, b) => a.key.localeCompare(b.key));
  return { version: 1, period: "all", tracks };
}
