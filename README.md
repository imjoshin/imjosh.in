# imjosh.in

Josh Johnson’s personal site, rebuilt from the **Option B / Liquid Chrome** design handoff using Next.js App Router, React, TypeScript, and Tailwind CSS.

## Develop

Use Node.js 24 (see `.nvmrc`) and npm.

```sh
npm ci
npm run dev
```

The site has five primary routes: `/`, `/projects/`, `/uses/`, `/music/`, and `/resume/`. Photography opens [jj.photos](https://www.jj.photos). Fonts are self-hosted, and known pages are pre-rendered. Newly published artist IDs render on demand through the existing Netlify site. Music collection uses independent Netlify Functions and private Blobs storage; credentials are never shipped to the browser. See [the music pipeline guide](docs/music.md) for connection, imports, daily updates, and local production pulls.

```sh
npm run check   # strict TypeScript and gear, navigation, blob, and music regressions
npm run build   # production Next.js build in .next/
npm start      # preview the production server
```

## Content and design

- `docs/design/` contains the original supplied handoff, reference prototype, scripts, and twelve screenshots. The prototype runtime is not bundled or deployed.
- `content/projects.ts` lists CardScout, Dishin, and Oak Apparel with local homepage previews in `public/projects/`. Descriptions come from the public project sites. Dishin and Oak Apparel carry Building tags.
- `content/uses.ts` retains the original gear history and Josh’s confirmed updates, preserving exact dates when supplied. `src/lib/uses.ts` derives eight inventory categories and the acquisition/retirement event log. Historical snapshots show inventory at the end of the selected month.
- The Uses scrubber moves continuously without snapping, with animated year/month labels and month-specific changes. Arrow keys move one month; Shift + arrows move one year. Shareable `?month=2020-04` URLs and browser history work without reloads; existing `?year=2014` links still open year-end snapshots. It defaults to the visitor’s current month.
- `content/resume.ts` contains verified LinkedIn roles, individual role dates, accomplishments, education, and recommendation excerpts, replacing the handoff’s placeholders. Its comments record the sources and verification date. Company and university names link to their websites.
- `src/lib/blob.js` preserves the handoff’s chrome shading, with independent gravitational particles in `src/lib/blob-physics.ts`. The pointer acts as an additional gravity source. Clicks hit-test the visible surface and affect only that bubble and its connected group, using a surface-gap threshold that matches the chrome blend. Their velocity impulses ease in over roughly 55 ms, with local shape changes and gradual recovery. An order-independent exponential surface blend keeps joins smooth across different sizes and burst states. Empty-space clicks do not burst bubbles. A single lazy-loaded canvas persists across routes and hidden-tab pauses.
- Each starting bubble has a persistent root identity and volume. Clicking an isolated root splits it into equal half-volume pieces, down to one sixteenth of its root's volume over four split levels. Minimum-size pieces only move. Attached different roots separate as whole blobs. After a short cooldown, touching fragments from the same root merge smoothly until the exact starting count and sizes return. Volume is conserved, and complete roots cannot over-merge. Rendering supports up to 128 pieces, with a lower capacity on devices with limited WebGL uniforms and an adaptive pixel budget for larger fragment counts.
- On inner pages, the background blurs and eases to 4% of homepage speed, with pointer interaction disabled. Returning Home eases it back to full speed and clears the blur. Internal links animate page exits and entrances according to Home → Projects → Uses → Music → Resume order. Direct visits, refreshes, and untyped history navigation do not run page transitions. The header and canvas remain outside the transition, and a reserved scrollbar gutter keeps the layout steady.
- Theme follows the operating system. The résumé has a print-specific layout; its **Save as PDF** action is hidden until a real résumé PDF is hosted.
- Desktop navigation uses borderless text links with accent underlines for the current page, hover, and keyboard focus. Below 768px, the header uses a hamburger menu with native disclosure behavior, including without JavaScript. It closes on navigation, Escape, outside clicks, and switching to the desktop layout.
- Every page has its own 1200 × 630 social card, title, description, and canonical URL. Cards use local Instrument Serif fonts, text on the left, and chrome artwork on the right. `npm run generate:social` rebuilds `public/social.png`, primary page cards in `public/social/`, and artist cards in ignored `public/music/social/`; production builds run this automatically after preparing music. Metadata imports primary cards and reads the generated `public/music/social.json` index for artists, with content hashes refreshing preview URLs when images change. Artist cards show approved public names, a large recorded-play count and all-time rank, and available Spotify photos, with chrome artwork as the missing-photo fallback. Optional downloads back off on rate limits; photos, fallback name fonts, and unchanged cards are cached in ignored `.music/social/`.
- Artist profiles use `/music/artists/<id>/`, with one pre-rendered page per artist in the build’s public directory and matching sitemap entries. A newly published artist missing from the build snapshot resolves on demand from the latest approved public directory. Unknown IDs return 404. A rebuild refreshes the static snapshot and individual social cards; new dynamic pages use the shared artist card until then. Listening data continues to update independently. The former `/music/artist/?id=` route is removed.

The prior Gatsby source is preserved locally in ignored `.legacy-gatsby/` and in Git history. It is not used as a source of personal facts.

## Deploy to Netlify

Google Analytics setup, event definitions, reporting, and verification are documented in [docs/analytics.md](docs/analytics.md).

The existing Netlify project is **imjoshin**, ID `6a5688c4-8c76-4dd5-afb1-1157eb780c56`, serving [imjosh.in](https://imjosh.in). Its production Git branch is `main`.

```sh
npx netlify link --id 6a5688c4-8c76-4dd5-afb1-1157eb780c56
npx netlify status
npm run deploy:preview
npm run deploy
```

`netlify.toml` sets `npm run build`, publishes `.next/`, selects Node 24, and explicitly enables Netlify’s Next.js adapter for cached pre-rendered pages and the dynamic artist fallback. The old Gatsby build plugin has been removed from the Netlify project. Git pushes to `main` also trigger Netlify’s production build.

The Next.js runtime serves client navigation and RSC requests for hybrid builds. The postbuild helper retains Windows RSC segment normalization for legacy static exports and skips it for runtime builds.

The runtime dependency audit is clean. The current Netlify CLI has upstream moderate advisories in its development-only glob dependencies; npm’s proposed automatic fix downgrades the CLI by twelve major versions, so it is not applied. These development tools are not shipped to the browser.

## Agent instructions

Canonical instructions live in `AGENTS.md`, with scoped guidance in `src/`, `content/`, and `docs/design/`. Each corresponding `CLAUDE.md` is stored in Git as a relative symbolic link to `AGENTS.md`.

On Windows checkouts with `core.symlinks=false`, Git represents symlinks as small files containing the target path. Enable Windows Developer Mode and clone with `core.symlinks=true` if native filesystem links are needed. The Git symlink entries remain valid on Linux and macOS.
