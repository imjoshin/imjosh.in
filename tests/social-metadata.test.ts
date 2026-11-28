import { strict as assert } from "node:assert";
import { test } from "node:test";
import { pageMetadata } from "../src/lib/metadata.ts";
import { socialPages, socialTitle } from "../src/lib/social-pages.ts";
import { artistPageDescription, artistPageTitle, artistPath } from "../src/lib/music/artist-routes.ts";

test("every primary page has matching canonical, Open Graph, and Twitter metadata", () => {
  const paths = new Set<string>();
  for (const [key, page] of Object.entries(socialPages)) {
    const image = { src: `/social/${key}.content-hash.png`, width: 1200, height: 630 };
    const metadata = pageMetadata(page, image);
    assert.equal(metadata.title, page.title);
    assert.equal(metadata.description, page.description);
    assert.deepEqual(metadata.alternates, { canonical: page.path });
    assert.deepEqual(metadata.openGraph, { type: "website", siteName: "imjosh.in", locale: "en_US", url: page.path, title: socialTitle(page.title), description: page.description, images: [{ url: image.src, width: 1200, height: 630, alt: socialTitle(page.title) }] });
    assert.deepEqual(metadata.twitter, { card: "summary_large_image", creator: "@imjosh_in", title: socialTitle(page.title), description: page.description, images: [{ url: image.src, width: 1200, height: 630, alt: socialTitle(page.title) }] });
    assert.ok(!JSON.stringify(metadata).includes("\u2014"));
    assert.ok(!paths.has(page.path));
    paths.add(page.path);
  }
});

test("artist metadata uses its public identity and image without query strings or private data", () => {
  const artist = { id: "a".repeat(24), slug: "artist-and-friends", name: "Artist & Friends" };
  const image = { src: `/music/social/${artist.id}.${"b".repeat(24)}.png`, width: 1200, height: 630 };
  const metadata = pageMetadata({ path: artistPath(artist.id, artist.slug), title: artistPageTitle(artist), description: artistPageDescription(artist) }, image);
  assert.equal(metadata.title, "Artist & Friends listening history");
  assert.deepEqual(metadata.alternates, { canonical: "/music/artists/artist-and-friends/" });
  assert.equal(metadata.openGraph?.url, "/music/artists/artist-and-friends/");
  assert.ok(metadata.description?.includes(artist.name));
  assert.ok(!JSON.stringify(metadata).includes("?"));
  assert.equal(socialTitle(socialPages.home.title), "Josh Johnson");
});
