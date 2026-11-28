import { strict as assert } from "node:assert";
import { test } from "node:test";
import { pageDirection } from "../src/lib/navigation.ts";

test("page motion follows Home, Projects, Uses, Music, Resume order in both directions", () => {
  const pages = ["/", "/projects/", "/uses/", "/music/", "/resume/"];
  for (let source = 0; source < pages.length; source++) {
    for (let target = 0; target < pages.length; target++) {
      assert.equal(pageDirection(pages[source], pages[target]), target > source ? "forward" : target < source ? "back" : "none");
    }
  }
  assert.equal(pageDirection("/uses/?month=2020-04", "/uses"), "none");
  assert.equal(pageDirection("/missing", "/"), "back");
  assert.equal(pageDirection("/music/", "/music/artists/"), "forward");
  const artist = `/music/artists/${"a".repeat(24)}/`;
  assert.equal(pageDirection("/music/artists/", artist), "forward");
  assert.equal(pageDirection(artist, "/music/artists/"), "back");
  assert.equal(pageDirection(artist, "/resume/"), "forward");
  assert.equal(pageDirection("/resume/", artist), "back");
  assert.equal(pageDirection(artist, `/music/artists/${"b".repeat(24)}/`), "none");
  const slug = "/music/artists/owl-city/";
  assert.equal(pageDirection("/music/artists/", slug), "forward");
  assert.equal(pageDirection(slug, "/music/artists/"), "back");
  assert.equal(pageDirection(slug, "/resume/"), "forward");
  assert.equal(pageDirection("/resume/", slug), "back");
  assert.equal(pageDirection(slug, "/music/artists/artist-2/"), "none");
  assert.equal(pageDirection(artist, slug), "none");
});
