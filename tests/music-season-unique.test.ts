import { strict as assert } from "node:assert";
import { test } from "node:test";
import { aggregateMusic } from "../src/lib/music/aggregate.ts";
import { musicTrack, spotifyListen } from "../src/lib/music/normalize.ts";
import { musicEntityKey } from "../src/lib/music/entity-links.ts";
import { publishMusic } from "../scripts/music/publish.ts";
import { readJson, saveListens, writeJson, type MusicStore } from "../scripts/music/store.ts";
import type { Listen, MusicDataset, MusicEntityDataset } from "../src/lib/music/types.ts";

const now = new Date("2026-11-27T15:00:00Z");
function plays(count: number, name: string, date: string, genres = ["indie pop"]): Listen[] {
  return Array.from({ length: count }, (_, index) => ({ ...spotifyListen({ ts: date, master_metadata_track_name: name, master_metadata_album_artist_name: name, ms_played: 60000 }, "PRIVATE-ORIGINAL")!, id: `${name}:${date}:${index}`, track: musicTrack(name, [name], { genres }) }));
}
const favorites = () => Array.from({ length: 5 }, (_, index) => plays(100 + index, `Lifetime ${index}`, "2020-01-15T12:00:00Z")).flat();
const seasonal = (rows: Listen[], period = "all", at = now) => aggregateMusic(rows, at).datasets[`all/${period}`].stats.seasonUnique!;

test("completed seasons keep their top ten reserved even when those artists are not selected", () => {
  const rows = [...favorites(), ...plays(10, "Returning", "2025-04-01T12:00:00Z"), ...plays(11, "Returning", "2026-04-01T12:00:00Z"), ...plays(2, "Returning", "2026-07-01T12:00:00Z"),
    ...Array.from({ length: 8 }, (_, index) => plays(9 - index, `Spring ${index}`, "2026-04-01T12:00:00Z")).flat()];
  const before = JSON.stringify(rows), all = seasonal(rows);
  assert.deepEqual(all.map(s => s.season), ["winter", "spring", "summer", "autumn"]);
  assert.deepEqual(all[1].artists.map(a => [a.name, a.plays]), [["Spring 0", 9], ["Spring 1", 8], ["Spring 2", 7], ["Spring 3", 6], ["Spring 4", 5]]);
  assert.deepEqual(all[2].artists, []);
  assert.equal(all[0].artists.length, 5);
  assert.ok(all[0].artists.every(a => a.name.startsWith("Lifetime")));
  assert.ok(all.every(s => s.status === "ready"));
  assert.equal(seasonal(rows, "2025")[1].artists[0].plays, 10);
  assert.deepEqual(seasonal(rows, "2026")[2].artists, []);
  const keys = all.flatMap(season => season.artists.map(artist => artist.key));
  assert.equal(new Set(keys).size, keys.length);
  assert.equal(JSON.stringify(rows), before);
  assert.deepEqual(aggregateMusic(rows, now).datasets["spotify/all"].stats.seasonUnique, all);
});

test("unfinished seasons widen together through rank fifty without filling from rank fifty-one", () => {
  const rows = [
    ...Array.from({ length: 49 }, (_, i) => [...plays(70 - i, `Shared ${i}`, "2026-04-01T12:00:00Z"), ...plays(70 - i, `SHARED ${i}`, "2026-07-01T12:00:00Z")]).flat(),
    ...plays(2, "Spring fiftieth", "2026-04-01T12:00:00Z"), ...plays(1, "Spring fifty-first", "2026-04-01T12:00:00Z"),
    ...plays(2, "Summer fiftieth", "2026-07-01T12:00:00Z"),
  ];
  const data = seasonal(rows, "2026");
  assert.deepEqual(data[1].artists.map(a => a.name), ["Spring fiftieth"]);
  assert.deepEqual(data[2].artists.map(a => a.name), ["Summer fiftieth"]);
});

test("lower rankings in another season do not block a distinctive top-ten pick", () => {
  const rows = [...plays(10, "Spring favorite", "2026-04-01T12:00:00Z"), ...plays(1, "Spring favorite", "2026-07-01T12:00:00Z"),
    ...Array.from({ length: 50 }, (_, i) => plays(2 + i, `Summer ${i}`, "2026-07-01T12:00:00Z")).flat()];
  const data = seasonal(rows, "2026");
  assert.deepEqual(data[1].artists.map(a => [a.name, a.plays]), [["Spring favorite", 10]]);
  assert.equal(data[2].artists.length, 5);
  assert.ok(data[2].artists.every(a => a.name !== "Spring favorite"));
});

test("top-ten reservations remain in force after completion and across later rounds", () => {
  const ranked = (names: string[], date: string) => names.flatMap((name, i) => plays(60 - i, name, date));
  const common = Array.from({ length: 9 }, (_, i) => `Common ${i}`);
  const rows = [
    ...ranked(["Unlocked", ...Array.from({ length: 5 }, (_, i) => `Spring ${i}`)], "2026-04-01T12:00:00Z"),
    ...ranked(["Unlocked", ...common], "2026-07-01T12:00:00Z"),
    ...ranked([...common, "Autumn starter", "Unlocked"], "2026-10-01T12:00:00Z"),
  ];
  const data = seasonal(rows, "2026", new Date("2026-12-02T12:00:00Z"));
  assert.equal(data[1].artists.length, 5);
  assert.ok(data[1].artists.every(artist => artist.name.startsWith("Spring")));
  assert.deepEqual(data[2].artists, []);
  assert.deepEqual(data[3].artists.map(artist => artist.name), ["Autumn starter"]);
  assert.deepEqual(seasonal([...rows].reverse(), "2026", new Date("2026-12-02T12:00:00Z")), data);
});

test("completed seasons still release unused candidates below their top ten", () => {
  const ranked = (names: string[], date: string) => names.flatMap((name, i) => plays(60 - i, name, date));
  const common = Array.from({ length: 9 }, (_, i) => `Common ${i}`);
  const rows = [
    ...ranked([...common, "Spring starter", ...Array.from({ length: 4 }, (_, i) => `Spring deeper ${i}`), "Released"], "2026-04-01T12:00:00Z"),
    ...ranked([...common, "Summer starter", "Released", ...Array.from({ length: 3 }, (_, i) => `Summer deeper ${i}`)], "2026-07-01T12:00:00Z"),
  ];
  const data = seasonal(rows, "2026");
  assert.equal(data[1].artists.length, 5);
  assert.ok(data[1].artists.every(artist => artist.name.startsWith("Spring")));
  assert.deepEqual(data[2].artists.map(artist => artist.name), ["Summer starter", "Released", "Summer deeper 0", "Summer deeper 1", "Summer deeper 2"]);
  const keys = data.flatMap(season => season.artists.map(artist => artist.key));
  assert.equal(new Set(keys).size, keys.length);
});

test("the permanent reservation includes rank ten but does not extend to rank eleven", () => {
  const ranked = (names: string[], date: string) => names.flatMap((name, i) => plays(30 - i, name, date));
  const common = Array.from({ length: 4 }, (_, i) => `Common ${i}`);
  const rows = [
    ...ranked([...Array.from({ length: 5 }, (_, i) => `Spring ${i}`), ...common, "Tenth", "Eleventh"], "2026-04-01T12:00:00Z"),
    ...ranked(["Tenth", ...common, "Eleventh"], "2026-07-01T12:00:00Z"),
  ];
  const data = seasonal(rows, "2026");
  assert.equal(data[1].artists.length, 5);
  assert.deepEqual(data[2].artists.map(artist => artist.name), ["Eleventh"]);
});

test("early picks stay locked when later rounds introduce overlap, and chosen artists never repeat", () => {
  const ranked = (names: string[], date: string) => names.flatMap((name, i) => plays(60 - i, name, date));
  const common = Array.from({ length: 9 }, (_, i) => `Common ${i}`);
  const rows = [
    ...ranked(["Locked", ...common, ...Array.from({ length: 4 }, (_, i) => `Spring deeper ${i}`)], "2026-04-01T12:00:00Z"),
    ...ranked([...common, "Summer starter", "Locked", ...Array.from({ length: 3 }, (_, i) => `Summer deeper ${i}`)], "2026-07-01T12:00:00Z"),
  ];
  const data = seasonal(rows, "2026");
  assert.deepEqual(data[1].artists.map(artist => artist.name), ["Locked", "Spring deeper 0", "Spring deeper 1", "Spring deeper 2", "Spring deeper 3"]);
  assert.equal(data[2].artists.length, 4);
  assert.ok(data[2].artists.every(artist => artist.name !== "Locked"));
  const keys = data.flatMap(season => season.artists.map(artist => artist.key));
  assert.equal(new Set(keys).size, keys.length);
});

test("overlap checks include recorded rankings from unfinished seasons", () => {
  const rows = [...plays(3, "Shared", "2026-04-01T12:00:00Z"), ...plays(1, "Shared", "2026-10-01T12:00:00Z"), ...plays(2, "Spring only", "2026-04-01T12:00:00Z")];
  const data = seasonal(rows, "2026");
  assert.deepEqual(data[1].artists.map(a => a.name), ["Spring only"]);
  assert.equal(data[3].status, "incomplete");
  assert.deepEqual(data[3].artists, []);
});

test("platform-specific seasonal selection uses only that platform's listens", () => {
  const other = plays(1, "Shared", "2026-07-01T12:00:00Z").map(row => ({ ...row, platform: "google-play-music" as const }));
  const data = aggregateMusic([...plays(3, "Shared", "2026-04-01T12:00:00Z"), ...other], now).datasets;
  assert.deepEqual(data["all/2026"].stats.seasonUnique![1].artists, []);
  assert.deepEqual(data["spotify/2026"].stats.seasonUnique![1].artists.map(a => a.name), ["Shared"]);
});

test("season years honor Eastern boundaries and assign December to the following winter", () => {
  const dates = ["2025-12-01T04:59:59Z", "2025-12-01T05:00:00Z", "2026-03-01T04:59:59Z", "2026-03-01T05:00:00Z", "2026-12-01T05:00:00Z"];
  const rows = dates.flatMap((date, i) => plays(1, ["Autumn", "Winter", "Winter", "Spring", "Winter"][i], date));
  const data = seasonal(rows, "2026", new Date("2026-12-02T12:00:00Z"));
  assert.equal(data[0].artists[0].plays, 2);
  assert.equal(data[1].artists[0].plays, 1);
  assert.equal(data[3].artists.length, 0);
  assert.equal(seasonal(rows, "2025", new Date("2026-12-02T12:00:00Z"))[3].artists[0].plays, 1);
  assert.equal(seasonal(rows, "all", new Date("2026-12-02T12:00:00Z"))[0].artists[0].plays, 3);
});

test("current-year seasons enable only at their Eastern end boundary; short windows stay disabled", () => {
  const rows = [...favorites(), ...plays(1, "Current", "2026-01-02T12:00:00Z")];
  const boundaries = ["2026-03-01T05:00:00Z", "2026-06-01T04:00:00Z", "2026-09-01T04:00:00Z", "2026-12-01T05:00:00Z"];
  boundaries.forEach((end, index) => {
    const before = seasonal(rows, "2026", new Date(Date.parse(end) - 1));
    const after = seasonal(rows, "2026", new Date(end));
    assert.equal(before[index].status, "incomplete");
    assert.deepEqual(before[index].artists, []);
    assert.equal(after[index].status, "ready");
    assert.ok(after.slice(index + 1).every(s => s.status === "incomplete"));
  });
  assert.deepEqual(seasonal(rows, "30d").map(s => [s.status, s.artists.length]), Array(4).fill(["not_applicable", 0]));
  assert.deepEqual(seasonal(rows, "2026").map(s => s.status), ["ready", "ready", "ready", "incomplete"]);
});

test("rolling-year counts use exact timestamp cutoffs and all public exclusions, with unique collaboration credits", () => {
  const cutoff = new Date(now.getTime() - 365 * 86400000);
  const collaboration = plays(1, "Collaboration", "2026-04-02T12:00:00Z")[0]; collaboration.track.artists = ["One", "one", "Two"];
  const privateListen = { ...plays(1, "Private", "2026-04-02T12:00:00Z")[0], privateSession: true };
  const podcast = { ...plays(1, "Podcast", "2026-04-02T12:00:00Z")[0], media: "podcast" as const };
  const disney = plays(1, "Disney", "2026-04-02T12:00:00Z")[0]; disney.track.album = "Frozen";
  const rows = [...favorites(), ...plays(1, "Cutoff", new Date(cutoff.getTime() - 1).toISOString()), ...plays(1, "Cutoff", cutoff.toISOString()),
    collaboration, privateListen, podcast, disney, ...plays(1, "Kids", "2026-04-02T12:00:00Z", ["kids music"]), ...plays(1, "Future", "2026-11-28T12:00:00Z")];
  const seasons = seasonal(rows, "365d");
  assert.equal(seasons[3].artists.find(a => a.name === "Cutoff")?.plays, 1);
  assert.deepEqual(seasons[1].artists.map(a => a.plays), [1, 1]);
  for (const forbidden of ["PRIVATE-ORIGINAL", "rawRef", "playedAt", "msPlayed", "Private", "Podcast", "Disney", "Kids", "Future"]) assert.equal(JSON.stringify(seasons).includes(forbidden), false);
});

test("public exclusions and rolling cutoffs apply before overlap checks", () => {
  const cutoff = new Date(now.getTime() - 365 * 86400000);
  const rows = [...plays(2, "Safe", "2026-04-02T12:00:00Z"), ...plays(30, "Safe", "2026-07-02T12:00:00Z", ["kids music"]),
    ...plays(1, "Safe", new Date(cutoff.getTime() - 1).toISOString())];
  assert.deepEqual(seasonal(rows, "365d")[1].artists.map(a => [a.name, a.plays]), [["Safe", 2]]);
  assert.deepEqual(seasonal(rows)[1].artists, []);
});

test("seasonal ties are deterministic and empty archives retain four honest empty tables", () => {
  const rows = [...favorites(), ...plays(1, "Zulu", "2026-04-02T12:00:00Z"), ...plays(1, "Alpha", "2026-04-02T12:00:00Z")];
  assert.deepEqual(seasonal(rows)[1].artists.map(a => a.name), ["Alpha", "Zulu"]);
  assert.deepEqual(seasonal([...rows].reverse()), seasonal(rows));
  assert.ok(seasonal([]).every(s => s.status === "ready" && s.artists.length === 0));
});

test("publication preserves seasonal leaders outside the general top 100 and supplies their hover metadata", async () => {
  const memory = (): MusicStore => {
    const values = new Map<string, Uint8Array>();
    return { async get(key) { return values.get(key) || null; }, async set(key, value) { values.set(key, value); }, async list(prefix) { return [...values.keys()].filter(key => key.startsWith(prefix)); } };
  };
  const privateStore = memory(), publicStore = memory();
  const rows = [...Array.from({ length: 101 }, (_, i) => plays(3, `Winter ${i}`, "2025-01-15T12:00:00Z")).flat(), ...plays(1, "Summer hidden", "2026-07-01T12:00:00Z")];
  await saveListens(privateStore, rows);
  await writeJson(privateStore, "catalog/spotify-tracks.json.gz", { summer: { name: "Summer hidden", artists: [{ name: "Summer hidden", id: "a".repeat(22), images: [{ url: "https://i.scdn.co/seasonal" }] }] } });
  const { manifest } = await publishMusic(privateStore, publicStore, now);
  const data = (await readJson<MusicDataset>(publicStore, manifest.files["all/all"]))!;
  const entities = (await readJson<MusicEntityDataset>(publicStore, manifest.files.entities))!;
  assert.equal(data.stats.topArtists.some(a => a.name === "Summer hidden"), false);
  const artist = data.stats.seasonUnique![2].artists[0];
  assert.equal(artist.name, "Summer hidden");
  assert.equal(artist.url, `https://open.spotify.com/artist/${"a".repeat(22)}`);
  assert.equal(artist.image, "https://i.scdn.co/seasonal");
  assert.equal(entities.entities[musicEntityKey("artist", artist.name)].plays, 1);
  const short = (await readJson<MusicDataset>(publicStore, manifest.files["all/30d"]))!;
  assert.ok(short.stats.seasonUnique!.every(s => s.status === "not_applicable" && !s.artists.length));
});
