import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, unlink, writeFile } from 'node:fs/promises';
import { createElement as h } from 'react';
import { ImageResponse } from 'next/og.js';
import { socialPages } from '../src/lib/social-pages.ts';
import { readArtistCollection } from '../src/lib/music/artist-data.ts';

const root = new URL('../', import.meta.url);
const hash = value => createHash('sha256').update(value).digest('hex').slice(0, 24);
const [regular, italic, extended, artwork] = await Promise.all([
  readFile(new URL('node_modules/@fontsource/instrument-serif/files/instrument-serif-latin-400-normal.woff', root)),
  readFile(new URL('node_modules/@fontsource/instrument-serif/files/instrument-serif-latin-400-italic.woff', root)),
  readFile(new URL('node_modules/@fontsource/instrument-serif/files/instrument-serif-latin-ext-400-normal.woff', root)),
  readFile(new URL('public/social-art.svg', root)),
]);
const art = `data:image/svg+xml;base64,${artwork.toString('base64')}`;
let fonts = [{ name: 'Instrument Serif', data: regular, weight: 400, style: 'normal' }, { name: 'Instrument Serif', data: italic, weight: 400, style: 'italic' }, { name: 'Instrument Serif Extended', data: extended, weight: 400, style: 'normal' }];
const text = (value, style) => h('div', { style: { display: 'flex', position: 'absolute', ...style } }, value);
const chrome = (style = {}) => h('img', { src: art, width: 380, height: 510, style: { position: 'absolute', left: 792, top: 62, ...style } });

function card(page, artist, photo) {
  // Text stays left of x=744; artwork and artist photos stay right of x=792.
  const home = page === socialPages.home;
  const heading = artist?.name || page.heading;
  const fontSize = artist ? (heading.length > 34 ? 76 : heading.length > 22 ? 94 : 116) : (heading.length > 18 ? 118 : 146);
  return h('div', { style: { display: 'flex', width: 1200, height: 630, position: 'relative', background: '#0c0b12', color: '#f1eef8', fontFamily: 'Instrument Serif, Instrument Serif Extended, Artist Names' } },
    text('imjosh.in', { left: 64, top: 48, fontSize: 38, fontStyle: 'italic' }),
    home ? h('div', { style: { display: 'flex', position: 'absolute', left: 60, top: 242, width: 684, fontSize: 176, lineHeight: 1, letterSpacing: -5, whiteSpace: 'nowrap' } }, "I'm Josh", h('span', { style: { color: '#b09aff', fontStyle: 'italic' } }, "in'")) :
      text(heading, { left: 64, top: artist ? 188 : 200, width: 676, height: 280, fontSize, lineHeight: .98, letterSpacing: -2, color: artist ? '#f1eef8' : '#b09aff', overflow: 'hidden' }),
    artist ? h('div', { style: { display: 'flex', position: 'absolute', flexDirection: 'column', left: 67, top: 490, width: 677, gap: 8, lineHeight: 1.1 } },
      h('div', { style: { display: 'flex', fontSize: 48, color: '#f1eef8' } }, `${new Intl.NumberFormat('en-US').format(artist.plays)} recorded ${artist.plays === 1 ? 'play' : 'plays'}`),
      h('div', { style: { display: 'flex', fontSize: 36, color: '#aaa4ba' } }, `#${new Intl.NumberFormat('en-US').format(artist.rank)} all time`),
    ) : text(page.label, { left: 67, top: home ? 474 : 540, width: 677, fontSize: home ? 36 : 30, lineHeight: 1.15, color: '#aaa4ba' }),
    artist ? text('A closer listen. With Josh Johnson.', { left: 67, top: 116, fontSize: 30, color: '#b09aff', fontStyle: 'italic' }) : null,
    chrome(photo ? { opacity: .55 } : {}),
    photo ? h('img', { src: photo, width: 304, height: 304, style: { position: 'absolute', left: 828, top: 163, borderRadius: 152, objectFit: 'cover', border: '3px solid #a597ff' } }) : null,
  );
}
async function render(page, artist, photo) {
  const response = new ImageResponse(card(page, artist, photo), { width: 1200, height: 630, fonts });
  return Buffer.from(await response.arrayBuffer());
}

await mkdir(new URL('public/social/', root), { recursive: true });
for (const [key, page] of Object.entries(socialPages)) {
  await writeFile(new URL(key === 'home' ? 'public/social.png' : `public/social/${key}.png`, root), await render(page));
}
console.log('Generated six page social images (1200 x 630).');

// The collection is already filtered for public use. No original listening records,
// credentials, or private photo catalog are read by this generator.
const publicRoot = new URL('public/music/', root);
const manifest = await readFile(new URL('manifest.json', publicRoot), 'utf8').catch(error => {
  if (error.code === 'ENOENT') return null;
  throw error;
});
let artists = [];
let directory = null;
if (manifest) {
  const collection = await readArtistCollection(async file => JSON.parse(await readFile(new URL(file, publicRoot), 'utf8')));
  directory = collection.directory;
  artists = collection.directory.artists;
}
const imageRoot = new URL('social/', publicRoot), cacheRoot = new URL('.music/social/', root);
await Promise.all([mkdir(imageRoot, { recursive: true }), mkdir(cacheRoot, { recursive: true })]);
const previous = JSON.parse(await readFile(new URL('cards.json', cacheRoot), 'utf8').catch(() => '{}'));
const cache = {}, images = {};
// Cache a tiny Japanese font subset for the public names that need it. Latin
// extensions use the already installed Fontsource font. No font fetch is needed
// on subsequent builds, and names are never replaced with transliterations.
const japanese = [...new Set(artists.flatMap(artist => artist.name.match(/[\u3040-\u30ff\u3400-\u9fff]/gu) || []))].sort().join('');
let nameFont = Buffer.alloc(0);
if (japanese) {
  const fontFile = new URL(`names-${hash(japanese)}.ttf`, cacheRoot);
  nameFont = await readFile(fontFile).catch(() => null);
  if (!nameFont) {
    try {
      const response = await fetch(`https://fonts.googleapis.com/css2?family=Noto+Sans+JP&text=${encodeURIComponent(japanese)}`, { headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; U; Intel Mac OS X 10_6_8; de-at) AppleWebKit/533.21.1 (KHTML, like Gecko) Version/5.0.5 Safari/533.21.1' }, signal: AbortSignal.timeout(5000) });
      const source = (await response.text()).match(/src: url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\) format\('(opentype|truetype)'\)/)?.[1];
      if (!source) throw new Error('Fallback font unavailable');
      const font = await fetch(source, { signal: AbortSignal.timeout(5000) });
      if (!font.ok) throw new Error('Fallback font unavailable');
      nameFont = Buffer.from(await font.arrayBuffer());
      await writeFile(fontFile, nameFont);
    } catch { nameFont = Buffer.alloc(0); console.warn('Optional name font unavailable; using renderer fallback.'); }
  }
  // Satori caches font arrays by identity. A new array makes the additional
  // script available after the primary cards have already been rendered.
  if (nameFont.length) fonts = [...fonts, { name: 'Artist Names', data: nameFont, weight: 400, style: 'normal', lang: 'ja-JP' }];
}
const template = hash(Buffer.concat([await readFile(new URL(import.meta.url)), regular, italic, extended, nameFont, artwork]));
let rateLimited = false, generated = 0, unavailable = 0;
async function artistPhoto(url) {
  if (!url || !/^https:\/\/i\.scdn\.co\/image\/[a-f0-9]+$/.test(url)) return null;
  const file = new URL(`${hash(url)}.photo`, cacheRoot);
  const saved = await readFile(file).catch(() => null);
  if (saved) return `data:image/jpeg;base64,${saved.toString('base64')}`;
  if (rateLimited) return null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
      if (response.status === 429) {
        const retryAfter = response.headers.get('retry-after');
        const delay = Math.max(500 * 2 ** attempt, /^\d+$/.test(retryAfter || '') ? Number(retryAfter) * 1000 : Math.max(0, Date.parse(retryAfter || '') - Date.now()) || 0);
        // Defer optional downloads on a long limit; publication still completes.
        rateLimited = true;
        if (delay > 2000 || attempt === 2) break;
        await new Promise(resolve => setTimeout(resolve, delay));
        rateLimited = false;
        continue;
      }
      if (response.status >= 500) throw new Error('Optional photo temporarily unavailable');
      if (!response.ok || !response.headers.get('content-type')?.startsWith('image/')) break;
      const bytes = Buffer.from(await response.arrayBuffer());
      await writeFile(file, bytes);
      return `data:${response.headers.get('content-type')};base64,${bytes.toString('base64')}`;
    } catch {
      if (attempt < 2) await new Promise(resolve => setTimeout(resolve, 500 * 2 ** attempt));
    }
  }
  unavailable++;
  return null;
}
// Bounded concurrency keeps image generation and optional photo downloads small.
let cursor = 0;
await Promise.all(Array.from({ length: 4 }, async () => {
  while (cursor < artists.length) {
    const artist = artists[cursor++];
    const photo = await artistPhoto(artist.image);
    const fingerprint = hash(JSON.stringify([template, artist.id, artist.name, artist.plays, artist.rank, photo ? hash(photo) : null]));
    const saved = previous[artist.id];
    let url = saved?.fingerprint === fingerprint && /^\/music\/social\/[a-f0-9]{24}\.[a-f0-9]{24}\.png$/.test(saved.url) ? saved.url : null;
    if (url && !await readFile(new URL(`public${url}`, root)).catch(() => null)) url = null;
    if (!url) {
      let png;
      try { png = await render(socialPages.artists, artist, photo); }
      catch (error) {
        if (!photo) throw error;
        // An expired or malformed optional image cannot block the other cards.
        png = await render(socialPages.artists, artist, null);
        unavailable++;
      }
      url = `/music/social/${artist.id}.${hash(png)}.png`;
      await writeFile(new URL(`public${url}`, root), png);
      generated++;
      if (generated % 250 === 0) console.log(`Generated ${generated} artist social images…`);
    }
    images[artist.id] = url;
    cache[artist.id] = { fingerprint, url };
  }
}));
await writeFile(new URL('social.json', publicRoot), JSON.stringify(images));
// A fixed public snapshot keeps the server function's file trace small. Never
// bundle the private archive or all artist image files for a fallback request.
await writeFile(new URL('artist-pages.json', publicRoot), JSON.stringify(directory));
await writeFile(new URL('cards.json', cacheRoot), JSON.stringify(cache));
const current = new Set(Object.values(images).map(url => url.split('/').at(-1)));
for (const file of await readdir(imageRoot)) {
  if (/^[a-f0-9]{24}\.[a-f0-9]{24}\.png$/.test(file) && !current.has(file)) await unlink(new URL(file, imageRoot));
}
console.log(`Prepared ${artists.length} artist social images (${generated} rendered, ${artists.length - generated} cached${unavailable ? `, ${unavailable} optional photos unavailable` : ''}).`);
