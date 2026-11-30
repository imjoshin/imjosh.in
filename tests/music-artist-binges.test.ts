import { test } from "node:test";
import assert from "node:assert/strict";
import { artistBinges } from "../src/lib/music/artist-binges.ts";
import type { MusicArtistProfile, MusicBingeDataset } from "../src/lib/music/types.ts";

test("artist binges match recording identities and show the three strongest scores", () => {
  const profile = { tracks: ["a", "b", "c", "d"].map(key => ({ key })) } as MusicArtistProfile;
  const data = { tracks: [
    { key: "a", bingeScore: 22 }, { key: "b", bingeScore: 40 },
    { key: "c", bingeScore: 30 }, { key: "d", bingeScore: 25 },
    { key: "other", bingeScore: 100 },
  ] } as MusicBingeDataset;
  assert.deepEqual(artistBinges(profile, data).map(item => item.key), ["b", "c", "d"]);
  assert.deepEqual(artistBinges(profile, null), []);
});
