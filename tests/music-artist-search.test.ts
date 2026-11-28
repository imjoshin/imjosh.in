import { strict as assert } from "node:assert";
import { test } from "node:test";
import { createArtistSearch } from "../src/lib/music/artist-search.ts";
import type { MusicArtistSummary } from "../src/lib/music/types.ts";

const artists: MusicArtistSummary[] = [
  { id: "a", name: "Owl City", genres: ["synthpop", "christian"], plays: 500, rank: 1, image: null, url: null },
  { id: "b", name: "twenty one pilots", genres: ["alternative rock", "indie pop"], plays: 400, rank: 2, image: null, url: null },
  { id: "c", name: "Relient K", genres: ["christian", "pop punk", "rock"], plays: 200, rank: 3, image: null, url: null },
  { id: "d", name: "Beyoncé", genres: ["pop", "r&b"], plays: 50, rank: 4, image: null, url: null },
  { id: "e", name: "Rock", genres: ["electronic"], plays: 1, rank: 5, image: null, url: null },
];
const search = createArtistSearch(artists);
test("artist search handles partial names, case, accents, typos, and short exact names", () => {
  assert.equal(search("  OWL CITY ")[0].id, "a");
  assert.equal(search("pilots")[0].id, "b");
  assert.equal(search("owl cty")[0].id, "a");
  assert.equal(search("beyonce")[0].id, "d");
});
test("genres are searchable at lower strength, every token must match, and exact names come first", () => {
  assert.equal(search("rock")[0].name, "Rock");
  assert.deepEqual(search("christian rock").map(artist => artist.name), ["Relient K"]);
  assert.deepEqual(search("christian owl").map(artist => artist.name), ["Owl City"]);
  assert.deepEqual(search("christian xyzzyplugh"), []);
  assert.equal(search("indie pop")[0].name, "twenty one pilots");
  const genreSearch = createArtistSearch([...artists, { id: "f", name: "Mack Brock", genres: ["christian"], plays: 1, rank: 6, image: null, url: null }]);
  assert.equal(genreSearch("christian rock")[0].name, "Relient K", "complete genre words precede approximate name fragments");
});
test("blank queries restore lifetime ranking and unknown searches remain empty", () => {
  assert.deepEqual(search("   "), artists);
  assert.deepEqual(search("zzxxqqvvnnmm"), []);
  assert.deepEqual(search("pop"), search("pop"));
});

test("both merged artist spellings find one canonical result", () => {
  const artist: MusicArtistSummary = { ...artists[0], name: "Strings And Heart", slug: "strings-and-heart", aliases: [{ id: "old", name: "Strings & Heart", slug: "strings-and-heart-2" }] };
  const merged = createArtistSearch([artist]);
  assert.deepEqual(merged("Strings And Heart"), [artist]);
  assert.deepEqual(merged("Strings & Heart"), [artist]);
});
