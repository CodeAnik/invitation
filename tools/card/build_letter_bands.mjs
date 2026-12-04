#!/usr/bin/env node
/* =============================================================================
   build_letter_bands.mjs — draws the side bands of the invitation letter.

       node tools/card/build_letter_bands.mjs

   Writes:
     assets/images/letter-band.svg      one tile of the band (repeats down the page):
                                        champagne paper, a white lace ogee chain with
                                        small flowers, and a cusped edge with a gold line
                                        on the side that faces the text
     assets/images/letter-band-cap.svg  the gold flower at each end of a band
     assets/images/letter-naksha.svg    the faint star-and-cross pattern behind the text

   The band is drawn for the LEFT side; the CSS mirrors it for the right.
   Everything is drawn from geometry. No dependencies. Node 16+.
   ============================================================================= */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = path.join(ROOT, 'assets', 'images');

const f = (v) => {
  let s = (Math.round(v * 100) / 100).toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
  return s === '-0' ? '0' : s;
};
const fp = (p) => f(p[0]) + ' ' + f(p[1]);
function petal(cx, cy, ang, r0, r1, wd) {
  const a = ang * Math.PI / 180, ux = Math.sin(a), uy = -Math.cos(a), vx = -uy, vy = ux;
  const P = (t, s) => [cx + ux * t + vx * s, cy + uy * t + vy * s];
  const L = r1 - r0, A = P(r0, 0), B = P(r1, 0);
  return 'M' + fp(A) + 'C' + fp(P(r0 + L * .12, wd * 1.3)) + ' ' + fp(P(r0 + L * .78, wd * .95)) + ' ' + fp(B) +
    'C' + fp(P(r0 + L * .78, -wd * .95)) + ' ' + fp(P(r0 + L * .12, -wd * 1.3)) + ' ' + fp(A) + 'Z';
}
const circle = (cx, cy, r) => `M${f(cx - r)} ${f(cy)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0Z`;
const flower = (cx, cy, n, r0, r1, w, rot = 0) => Array.from({ length: n }, (_, k) => petal(cx, cy, rot + k * 360 / n, r0, r1, w)).join('');

/* ---------------------------------------------------------------- the band tile */
// tile: 56 x 64. The band is x 0..46; the cusps bulge to x 50 on the text side.
const TW = 56, TH = 64, BW = 46, CX = 22;
function band() {
  // paper with a cusped inner edge: eight half-discs per tile
  let edge = `M0 0H${BW}`;
  for (let y = 0; y < TH; y += 8) edge += `A4 4 0 0 1 ${BW} ${y + 8}`;
  edge += `H0Z`;
  const goldLine = `M${BW - 3.2} 0V${TH}`;
  const goldDots = Array.from({ length: 8 }, (_, i) => circle(BW + 1.2, 4 + i * 8, .85)).join('');
  // lace: an ogee chain (two S-curves crossing every half tile)
  const ogee =
    `M${CX} 0C${CX - 13} 9 ${CX - 15} 23 ${CX} 32C${CX + 15} 41 ${CX + 13} 55 ${CX} 64` +
    `M${CX} 0C${CX + 13} 9 ${CX + 15} 23 ${CX} 32C${CX - 15} 41 ${CX - 13} 55 ${CX} 64`;
  const ogeeIn =
    `M${CX} 5C${CX - 8.5} 11 ${CX - 10} 21 ${CX} 27C${CX + 10} 21 ${CX + 8.5} 11 ${CX} 5Z` +
    `M${CX} 37C${CX - 8.5} 43 ${CX - 10} 53 ${CX} 59C${CX + 10} 53 ${CX + 8.5} 43 ${CX} 37Z`;
  const lacePetals = flower(CX, 16, 6, 1.6, 6.6, 2.1, 0) + flower(CX, 48, 4, 1.2, 5, 1.9, 45);
  const laceDots = [circle(CX, 0, 1.7), circle(CX, 32, 1.7), circle(CX, 64, 1.7), circle(CX, 16, 1.1), circle(CX, 48, 1)].join('') +
    // sprigs where the curves swing out
    [[CX - 14, 16], [CX + 14, 16], [CX - 14, 48], [CX + 14, 48]].map(([x, y]) => circle(x, y, 1.15)).join('');
  const leaves = [[CX - 12, 8, -35], [CX + 12, 8, 35], [CX - 12, 24, -145], [CX + 12, 24, 145],
    [CX - 12, 40, -35], [CX + 12, 40, 35], [CX - 12, 56, -145], [CX + 12, 56, 145]]
    .map(([x, y, a]) => petal(x, y, a, 0, 4.6, 1.5)).join('');
  // outer edge: a fine white rule with beads
  const outer = `M3.4 0V${TH}`;
  const beads = Array.from({ length: 4 }, (_, i) => circle(3.4, 8 + i * 16, .9)).join('');
  const defs =
    `<linearGradient id="paper" x1="0" y1="0" x2="${BW + 4}" y2="0" gradientUnits="userSpaceOnUse">` +
    '<stop offset="0" stop-color="#E9D1AD"/><stop offset=".55" stop-color="#F1E0C6"/><stop offset="1" stop-color="#F6E9D6"/></linearGradient>' +
    `<linearGradient id="gold" x1="0" y1="0" x2="0" y2="${TH}" gradientUnits="userSpaceOnUse">` +
    '<stop offset="0" stop-color="#C9A257"/><stop offset=".5" stop-color="#E9D29C"/><stop offset="1" stop-color="#B48F45"/></linearGradient>';
  const body =
    `<path d="${edge}" fill="url(#paper)"/>` +
    `<g fill="none" stroke="#FFFFFF" stroke-linecap="round" stroke-linejoin="round">` +
    `<path d="${ogee}" stroke-width="1.15" stroke-opacity=".95"/>` +
    `<path d="${ogeeIn}" stroke-width=".7" stroke-opacity=".8"/>` +
    `<path d="${outer}" stroke-width=".8" stroke-opacity=".85"/></g>` +
    `<path d="${lacePetals + leaves}" fill="#FFFFFF" fill-opacity=".92"/>` +
    `<path d="${laceDots + beads}" fill="#FFFFFF"/>` +
    `<path d="${goldLine}" stroke="url(#gold)" stroke-width=".9" fill="none"/>` +
    `<path d="${goldDots}" fill="url(#gold)"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${TW} ${TH}" width="${TW}" height="${TH}"><defs>${defs}</defs>${body}</svg>\n`;
}

/* ---------------------------------------------------------------- the cap flower */
function cap() {
  const c = 24;
  const body =
    `<circle cx="${c}" cy="${c}" r="21" fill="url(#disc)"/>` +
    `<circle cx="${c}" cy="${c}" r="21" fill="none" stroke="url(#gold)" stroke-width="1"/>` +
    `<circle cx="${c}" cy="${c}" r="18.2" fill="none" stroke="#FFFFFF" stroke-width=".7" stroke-dasharray=".1 2.4" stroke-linecap="round"/>` +
    `<path d="${flower(c, c, 8, 3.2, 15, 4.4, 0)}" fill="url(#gold)"/>` +
    `<path d="${flower(c, c, 8, 2.4, 9.5, 2.2, 22.5)}" fill="#FFF7E6" fill-opacity=".85"/>` +
    `<path d="${circle(c, c, 3.4)}" fill="url(#gold)"/>` +
    `<path d="${circle(c, c, 1.3)}" fill="#FFF7E6"/>`;
  const defs =
    '<radialGradient id="disc" cx=".45" cy=".4" r=".7"><stop offset="0" stop-color="#FBF3E4"/><stop offset="1" stop-color="#EBD5B2"/></radialGradient>' +
    '<linearGradient id="gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#E9D29C"/>' +
    '<stop offset=".45" stop-color="#B48F45"/><stop offset=".7" stop-color="#E4CF9C"/><stop offset="1" stop-color="#9F7A36"/></linearGradient>';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="48" height="48"><defs>${defs}</defs>${body}</svg>\n`;
}

/* ---------------------------------------------------------------- the naksha behind the text */
// The classic star-and-cross (khatam) pattern: eight-point stars on a square grid whose
// diagonal points meet, leaving crosses between them; a small rosette in every star.
function naksha() {
  const S = 80, r = S * Math.SQRT2 / 4;          // diagonal neighbours touch point to point
  const star = (cx, cy) => {
    const pts = [];
    for (let k = 0; k < 16; k++) {
      const rr = k % 2 ? r * .7654 : r, a = k * 22.5 * Math.PI / 180;
      pts.push([cx + rr * Math.sin(a), cy - rr * Math.cos(a)]);
    }
    return 'M' + pts.map(fp).join('L') + 'Z';
  };
  const centres = [[S / 2, S / 2], [0, 0], [S, 0], [0, S], [S, S]];
  const stars = centres.map(([x, y]) => star(x, y)).join('');
  const inner = centres.map(([x, y]) => flower(x, y, 8, r * .18, r * .62, r * .12, 22.5) + circle(x, y, r * .12)).join('');
  const rings = centres.map(([x, y]) => circle(x, y, r * .7)).join('');
  // a small four-point star in the middle of each cross
  const cross = [[S / 2, 0], [0, S / 2], [S, S / 2], [S / 2, S]].map(([x, y]) => circle(x, y, 1.6)).join('');
  const body =
    `<g fill="none" stroke="#9A7A3A" stroke-linejoin="round"><path d="${stars}" stroke-width="1.1"/>` +
    `<path d="${rings}" stroke-width=".6"/><path d="${inner}" stroke-width=".7"/></g>` +
    `<path d="${cross}" fill="#9A7A3A"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${S} ${S}" width="${S}" height="${S}">${body}</svg>
`;
}

for (const [name, text] of [['letter-band.svg', band()], ['letter-band-cap.svg', cap()], ['letter-naksha.svg', naksha()]]) {
  fs.writeFileSync(path.join(OUT, name), text, 'utf8');
  console.log('  assets/images/' + name.padEnd(22) + (Buffer.byteLength(text) / 1024).toFixed(1).padStart(5) + ' KB');
}
