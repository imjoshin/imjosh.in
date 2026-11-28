import { strict as assert } from "node:assert";
import { test } from "node:test";
import { analyticsEnabled, analyticsParams, analyticsUrl, countEvent, flushAnalytics, initializeAnalytics, trackEvent, trackPageView } from "../src/lib/analytics.ts";

test("analytics only enables on the production site or explicitly requested debug sessions", () => {
  assert.equal(analyticsEnabled("G-EXAMPLE123", "imjosh.in", true, false, false), true);
  for (const hostname of ["localhost", "127.0.0.1", "preview--imjoshin.netlify.app", "imjosh.in.evil.example"]) {
    assert.equal(analyticsEnabled("G-EXAMPLE123", hostname, true, false, false), false);
  }
  assert.equal(analyticsEnabled("G-EXAMPLE123", "localhost", false, true, false), true);
  assert.equal(analyticsEnabled("G-EXAMPLE123", "imjosh.in", false, false, false), false);
  assert.equal(analyticsEnabled("G-EXAMPLE123", "imjosh.in", true, false, true), false);
  for (const id of [undefined, "", "UA-123", 'G-123";alert(1)']) assert.equal(analyticsEnabled(id, "imjosh.in", true, false, false), false);
});

test("payloads remove arbitrary query strings, fragments, and credentials, while preserving campaign attribution", () => {
  const url = "https://user:secret@imjosh.in/music/?email=private@example.com&period=all&utm_source=newsletter#private";
  assert.equal(analyticsUrl(url), "https://imjosh.in/music/");
  assert.equal(analyticsUrl(url, true), "https://imjosh.in/music/?utm_source=newsletter");
  assert.equal(analyticsUrl("mailto:private@example.com"), "");
  assert.equal(analyticsUrl("not a URL"), "");
  assert.deepEqual(analyticsParams({ item_name: "x".repeat(200), count: 0, empty: undefined, invalid: NaN }), { item_name: "x".repeat(100), count: 0 });
});

test("pageviews deduplicate hydration and filters, preserve history, and attribute batches to the original route", t => {
  const browser: { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void } = {};
  const address = { hostname: "imjosh.in", pathname: "/", href: "https://imjosh.in/?secret=hidden&utm_source=test" };
  const preferences = { doNotTrack: "0", globalPrivacyControl: false };
  let artistPage: { dataset: { analyticsPagePath: string; analyticsPageTitle: string } } | null = null;
  const page = { title: "Home", referrer: "https://example.com/?private=value", querySelector: () => artistPage };
  const globals = { window: browser, location: address, navigator: preferences, document: page };
  for (const [key, value] of Object.entries(globals)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    t.after(() => { if (original) Object.defineProperty(globalThis, key, original); else Reflect.deleteProperty(globalThis, key); });
  }
  t.after(flushAnalytics);
  trackEvent("theme_change", { theme: "dark" });
  assert.equal(browser.dataLayer, undefined, "disabled analytics does not queue events");
  assert.equal(initializeAnalytics("G-EXAMPLE123", true), true);
  assert.equal(initializeAnalytics("G-EXAMPLE123", true), true);
  const commands = () => browser.dataLayer!.map(value => Array.from(value as ArrayLike<unknown>));
  const events = (name: string) => commands().filter(args => args[0] === "event" && args[1] === name).map(args => args[2] as Record<string, unknown>);
  assert.equal(commands().filter(args => args[0] === "config").length, 1);
  assert.equal((commands().find(args => args[0] === "config")![2] as Record<string, unknown>).send_page_view, false);
  trackPageView("/"); trackPageView("/");
  assert.equal(events("page_view").length, 1);
  for (let i = 0; i < 12; i++) countEvent("pew_shot");
  address.pathname = "/music/"; address.href = "https://imjosh.in/music/?period=all"; page.title = "Home";
  trackPageView("/music/");
  assert.equal(events("page_view")[1].page_title, "Music | Josh Johnson", "streaming metadata cannot leave the previous route's title");
  assert.equal(events("pew_shot")[0].interaction_count, 12);
  assert.equal(events("pew_shot")[0].page_path, "/");
  assert.equal(events("pew_shot")[0].page_location, "https://imjosh.in/?utm_source=test");
  address.href = "https://imjosh.in/music/?period=30d";
  trackPageView("/music/");
  assert.equal(events("page_view").length, 2, "filters are interactions, not visits");
  assert.equal(events("page_view")[1].page_referrer, "https://imjosh.in/?utm_source=test");
  address.pathname = "/"; address.href = "https://imjosh.in/"; page.title = "Home";
  trackPageView("/");
  assert.equal(events("page_view").length, 3, "returning via history counts a new view");
  assert.equal(events("page_view")[2].page_referrer, "https://imjosh.in/music/");
  address.pathname = "/music/artists/"; address.href = "https://imjosh.in/music/artists/";
  trackPageView(address.pathname);
  assert.equal(events("page_view").at(-1)?.page_title, "Artists | Josh Johnson");
  trackEvent("music_search", { section: "artist_search", metric: "artists", period: "all", method: "input" });
  assert.equal(events("music_search")[0].page_path, "/music/artists/");
  const directoryViews = events("page_view").length;
  for (const [method, item_group] of [["scroll", "top_artists"], ["keyboard", "search_results"], ["click", "search_results"]]) {
    trackEvent("music_list_expand", { section: "artist_results", metric: "artists", period: "all", item_group, method });
    const expansion = events("music_list_expand").at(-1)!;
    assert.equal(expansion.page_path, "/music/artists/");
    assert.equal(expansion.section, "artist_results");
    assert.equal(expansion.item_group, item_group);
    assert.equal(expansion.method, method);
  }
  assert.equal(events("page_view").length, directoryViews, "artist pagination does not add visits");
  address.pathname = `/music/artists/${"a".repeat(24)}/`; address.href = `https://imjosh.in${address.pathname}?query=never-send-this`;
  artistPage = { dataset: { analyticsPagePath: address.pathname, analyticsPageTitle: "Artist one listening history | Josh Johnson" } };
  trackPageView(address.pathname);
  assert.equal(events("page_view").at(-1)?.page_title, artistPage.dataset.analyticsPageTitle);
  assert.equal(events("page_view").at(-1)?.page_location, `https://imjosh.in${address.pathname}`);
  const views = events("page_view").length;
  address.href = `https://imjosh.in${address.pathname}?query=changed`;
  trackPageView(address.pathname);
  assert.equal(events("page_view").length, views, "query-only changes do not add pageviews");
  const firstArtist = address.pathname;
  address.pathname = `/music/artists/${"b".repeat(24)}/`; address.href = `https://imjosh.in${address.pathname}`;
  // A stale page/title must not attribute the next artist to the previous artist.
  trackPageView(address.pathname);
  assert.equal(events("page_view").length, views + 1, "different artist routes count separately");
  assert.equal(events("page_view").at(-1)?.page_title, "Artist listening history | Josh Johnson");
  artistPage = { dataset: { analyticsPagePath: firstArtist, analyticsPageTitle: "Artist one listening history | Josh Johnson" } };
  address.pathname = firstArtist; address.href = `https://imjosh.in${firstArtist}`;
  trackPageView(address.pathname);
  assert.equal(events("page_view").length, views + 2, "returning to an artist via history counts once");
  assert.equal(events("page_view").at(-1)?.page_title, artistPage.dataset.analyticsPageTitle);
  preferences.globalPrivacyControl = true;
  trackEvent("theme_change", { theme: "dark" });
  assert.equal(events("theme_change").length, 0);
});
