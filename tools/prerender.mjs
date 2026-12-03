#!/usr/bin/env node
/* =============================================================================
   prerender.mjs — copies config/wedding.config.js into index.html.

   Why: link-preview crawlers (WhatsApp, Facebook, Messenger) and visitors
   without JavaScript read the raw HTML. This script fills in that HTML from
   the same config + translations the live page uses, so there is still only
   one place to edit. It also points the download links at the rendered
   card files (assets/downloads/, made by tools/render/render_assets.py).

   Usage:   node tools/prerender.mjs
            node tools/prerender.mjs --check    (report only, no write)
   The site is in Bangla only.
   No dependencies. Node 16+.
   ============================================================================= */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const checkOnly = args.includes('--check');

/* --- load config, translations and core exactly as the browser does --- */
const sandbox = { window: {}, console };
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
for (const file of ['config/wedding.config.js', 'assets/js/i18n.js', 'assets/js/core.js']) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), sandbox, { filename: file });
}
const { INVITE_CORE: CORE, WEDDING_CONFIG: CFG, INVITE_I18N: DICT } = sandbox.window;
const lang = 'bn';

const M = CORE.buildModel(CFG);
const V = CORE.vars(M, lang, DICT);
const F = CORE.flags(M, V);
const esc = CORE.esc;
const t = (key, extra) => CORE.t(DICT, lang, key, extra ? Object.assign({}, V, extra) : V);

const siteUrl = String((CFG.site && CFG.site.url) || '').trim().replace(/\/+$/, '');
if (siteUrl && !/^https:\/\/[^\s/]+/.test(siteUrl)) {
  console.error('✖ site.url must start with https:// — got: ' + siteUrl);
  process.exit(1);
}
const abs = (p) => (siteUrl && p && !/^https?:\/\//.test(p) ? siteUrl + '/' + p.replace(/^\/+/, '') : p);

const file = path.join(ROOT, 'index.html');
let html = fs.readFileSync(file, 'utf8');
const before = html;

/* 1. <html lang> */
html = html.replace(/<html lang="[a-z]{2}"([^>]*?) data-lang="[a-z]{2}"/, `<html lang="${lang}"$1 data-lang="${lang}"`);

/* 2. text of leaf elements marked data-i18n / data-bind.
      data-n="3" on the same element supplies {n} (used for "Step 3"). */
html = html.replace(
  /(<([a-zA-Z][a-zA-Z0-9]*)\b[^>]*?\sdata-(i18n|bind)="([^"]+)"[^>]*>)([^<]*)(<\/\2>)/g,
  (m, open, tag, kind, key, inner, close) => {
    const n = /\sdata-n="(\d+)"/.exec(open);
    const extra = n ? { n: CORE.digits(n[1], lang) } : null;
    return open + esc(kind === 'i18n' ? t(key, extra) : (V[key] == null ? '' : V[key])) + close;
  },
);

/* 3. translated attributes: data-i18n-attr="aria-label:key;content:key" */
html = html.replace(/<[a-zA-Z][^>]*\sdata-i18n-attr="([^"]+)"[^>]*>/g, (tag, spec) => {
  spec.split(';').forEach((pair) => {
    const i = pair.indexOf(':');
    if (i < 1) return;
    const attr = pair.slice(0, i).trim();
    const val = esc(t(pair.slice(i + 1).trim()));
    const re = new RegExp(`(\\s${attr}=")[^"]*(")`);
    tag = re.test(tag) ? tag.replace(re, (mm, a, b) => a + val + b) : tag.replace(/\s*>$/, (end) => ` ${attr}="${val}"${end}`);
  });
  return tag;
});

/* 4. conditional blocks: data-requires="rsvp,!time" → hidden attribute */
html = html.replace(/<[a-zA-Z][^>]*\sdata-requires="([^"]+)"[^>]*>/g, (tag, expr) => {
  const clean = tag.replace(/\shidden(?=[\s>])/g, '');
  return CORE.requires(expr, F) ? clean : clean.replace(/>$/, ' hidden>');
});

/* 5. links: venue map, travel-guide places */
const urls = CORE.mapUrls(M);
const hrefs = {
  mapSearch: urls.search,
  mapDirections: urls.directions,
};
const setHref = (tag, url) => (/\shref="/.test(tag)
  ? tag.replace(/\shref="[^"]*"/, () => ` href="${esc(url)}"`)
  : tag.replace(/^<a\b/, () => `<a href="${esc(url)}"`));
html = html.replace(/<a\b[^>]*\sdata-href="(\w+)"[^>]*>/g, (tag, key) => (hrefs[key] ? setHref(tag, hrefs[key]) : tag));
html = html.replace(/<a\b[^>]*\sdata-place="(\w+)"[^>]*>/g, (tag, key) => {
  const u = CORE.placeUrl(CFG, key);
  return u ? setHref(tag, u) : tag;
});

/* 6. absolute URLs for social images (crawlers need absolute URLs) */
html = html.replace(/<meta\b[^>]*\sdata-abs="content"[^>]*>/g, (tag) => {
  const ogImage = (CFG.site && CFG.site.ogImage) || 'assets/images/og-image.jpg';
  return tag.replace(/\scontent="[^"]*"/, () => ` content="${esc(abs(ogImage))}"`);
});

/* 7. robots, locale, canonical, og:url */
html = html.replace(/<meta name="robots" content="[^"]*" data-robots>/,
  `<meta name="robots" content="${CFG.site && CFG.site.allowIndexing === false ? 'noindex, nofollow' : 'index, follow'}" data-robots>`);
html = html.replace(/<meta property="og:locale" content="[^"]*">/, '<meta property="og:locale" content="bn_BD">');
html = html.replace(/<!-- @canonical -->[\s\S]*?<!-- \/@canonical -->/,
  `<!-- @canonical -->${siteUrl ? `<link rel="canonical" href="${esc(siteUrl)}/">` : ''}<!-- /@canonical -->`);
html = html.replace(/<!-- @og-url -->[\s\S]*?<!-- \/@og-url -->/,
  `<!-- @og-url -->${siteUrl ? `<meta property="og:url" content="${esc(siteUrl)}/">` : ''}<!-- /@og-url -->`);

/* 8. generated markup: bus services */
html = html.replace(/<!--@BUS-->[\s\S]*?<!--\/@BUS-->/, () => `<!--@BUS-->${CORE.busHTML(CFG)}<!--/@BUS-->`);

/* 9. downloads: data-dl="png|pdf|jpg" */
const dlFiles = new Set();
html = html.replace(/<(a|img)\b[^>]*\sdata-dl="(png|pdf|jpg)"[^>]*>/g, (tag, el, kind) => {
  const url = CORE.downloadUrl(M, kind);
  dlFiles.add(url);
  if (el === 'img') return tag.replace(/\ssrc="[^"]*"/, () => ` src="${esc(url)}"`);
  const name = esc(url.split('/').pop());
  const out = setHref(tag, url);
  return /\sdownload(="[^"]*")?(?=[\s>])/.test(out)
    ? out.replace(/\sdownload(="[^"]*")?(?=[\s>])/, () => ` download="${name}"`)
    : out.replace(/>$/, () => ` download="${name}">`);
});
['pdf'].forEach((k) => dlFiles.add(CORE.downloadUrl(M, k)));
const missingDl = [...dlFiles].filter((u) => !fs.existsSync(path.join(ROOT, u)));

/* --- report --- */
const todo = [];
if (!M.mapExact) todo.push('venue.map — area search only (add coordinates or googleMapsUrl for the exact house)');
if (!siteUrl) todo.push('site.url — public address unknown (link previews need an absolute image URL)');
if (!M.hasYear) todo.push('event.date.year — year not confirmed');
if (!M.rolesConfirmed) todo.push('couple.rolesConfirmed — bride/groom labels hidden');
if (missingDl.length) todo.push('downloads — ' + missingDl.length + ' card file(s) missing: run  python tools/render/render_assets.py');
if (!M.musicOn) todo.push('music — off (optional; needs a licensed audio file)');
M.warnings.forEach((w) => console.warn('⚠ config: ' + w));

if (checkOnly) {
  console.log(html === before ? '✔ index.html is up to date' : '✖ index.html is out of date — run without --check');
} else if (html !== before) {
  fs.writeFileSync(file, html, 'utf8');
  console.log('✔ index.html updated');
} else {
  console.log('✔ index.html already up to date');
}
if (todo.length) {
  console.log('\nStill to configure:');
  todo.forEach((x) => console.log('  • ' + x));
}
process.exitCode = checkOnly && html !== before ? 1 : 0;
