#!/usr/bin/env node
/* =============================================================================
   render_assets.mjs — the Node version of render_assets.py, for a computer
   without Python. It drives the Chrome (or Edge) already installed, through the
   DevTools protocol, and makes the same files from the live page:

     assets/downloads/<names>-invitation.pdf   the letter (?print=letter) as one page
                                               of exactly its size, 600 px wide
     assets/downloads/<names>-invitation.png   the same letter as a picture, 1800 px wide
     assets/images/og-image.jpg                1200×630 link preview

       node tools/render/render_assets.mjs

   Needs Node 22+ (built-in WebSocket), Chrome or Edge, and an internet connection
   (the fonts come from Google Fonts). The icons are made only by the Python script.
   ============================================================================= */
import { spawn, execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const LETTER_W = 600, PNG_SCALE = 3;
const FONTS = ['Anek Bangla', 'Cormorant Garamond', 'Amiri'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------------------------------------------------------------- the file names */
function slug() {
  const js =
    "const fs=require('fs'),vm=require('vm');const s={window:{},console};s.globalThis=s;vm.createContext(s);" +
    "for(const f of ['config/wedding.config.js','assets/js/i18n.js','assets/js/core.js'])" +
    "vm.runInContext(fs.readFileSync(f,'utf8'),s);" +
    "const C=s.window.INVITE_CORE,M=C.buildModel(s.window.WEDDING_CONFIG);" +
    "console.log(JSON.stringify({pdf:C.downloadUrl(M,'pdf'),png:C.downloadUrl(M,'png')," +
    "og:(s.window.WEDDING_CONFIG.site&&s.window.WEDDING_CONFIG.site.ogImage)||'assets/images/og-image.jpg'}))";
  return JSON.parse(execFileSync(process.execPath, ['-e', js], { cwd: ROOT, encoding: 'utf8' }));
}

/* ---------------------------------------------------------------- a static server */
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.pdf': 'application/pdf', '.webmanifest': 'application/manifest+json' };
function serve() {
  return new Promise((resolve) => {
    const srv = createServer((req, res) => {
      let file = path.normalize(path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
      if (!file.startsWith(ROOT)) return res.writeHead(403).end();
      try {
        if (fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
        const body = fs.readFileSync(file);
        res.writeHead(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream' }).end(body);
      } catch { res.writeHead(404).end(); }
    });
    srv.listen(0, '127.0.0.1', () => resolve({ srv, base: `http://127.0.0.1:${srv.address().port}/` }));
  });
}

/* ---------------------------------------------------------------- the browser */
function findBrowser() {
  const pf = process.env['PROGRAMFILES'] || 'C:\\Program Files', pf86 = process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)';
  const local = process.env.LOCALAPPDATA || '';
  const list = [process.env.CHROME_PATH,
    path.join(pf, 'Google/Chrome/Application/chrome.exe'), path.join(pf86, 'Google/Chrome/Application/chrome.exe'),
    path.join(local, 'Google/Chrome/Application/chrome.exe'),
    path.join(pf86, 'Microsoft/Edge/Application/msedge.exe'), path.join(pf, 'Microsoft/Edge/Application/msedge.exe'),
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'];
  const hit = list.find((p) => p && fs.existsSync(p));
  if (!hit) throw new Error('Chrome or Edge was not found (set CHROME_PATH to its program file)');
  return hit;
}

async function launch() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'invite-render-'));
  const proc = spawn(findBrowser(), ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`,
    '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--mute-audio', 'about:blank'], { stdio: 'ignore' });
  const portFile = path.join(dir, 'DevToolsActivePort');
  for (let i = 0; i < 100 && !fs.existsSync(portFile); i++) await sleep(100);
  const port = fs.readFileSync(portFile, 'utf8').split('\n')[0].trim();
  return { port, close: () => { proc.kill(); setTimeout(() => fs.rmSync(dir, { recursive: true, force: true }), 800); } };
}

/* one tab, spoken to over its DevTools socket */
async function openTab(port) {
  const t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0; const wait = new Map(), events = [];
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id && wait.has(d.id)) { const { r, j } = wait.get(d.id); wait.delete(d.id); d.error ? j(new Error(d.error.message)) : r(d.result); }
    else if (d.method) events.forEach((f) => f(d));
  };
  const send = (method, params = {}) => new Promise((r, j) => { const n = ++id; wait.set(n, { r, j }); ws.send(JSON.stringify({ id: n, method, params })); });
  const evaluate = async (expr) => {
    const res = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (res.exceptionDetails) throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
    return res.result.value;
  };
  const until = async (expr, ms = 20000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) { if (await evaluate(expr)) return; await sleep(100); }
    throw new Error('timed out waiting for ' + expr);
  };
  const goto = async (url) => {
    const loaded = new Promise((r) => events.push((d) => d.method === 'Page.loadEventFired' && r()));
    await send('Page.navigate', { url });
    await loaded;
  };
  await send('Page.enable'); await send('Runtime.enable');
  return { send, evaluate, until, goto, close: () => { ws.close(); return fetch(`http://127.0.0.1:${port}/json/close/${t.id}`).catch(() => {}); } };
}

async function setup(tab, width, height, scale) {
  await tab.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: false });
  await tab.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
}
const fontsLoaded = `(${JSON.stringify(FONTS)}).every(n => [...document.fonts].some(f => f.family.replace(/["']/g, '') === n && f.status === 'loaded'))`;

/* ---------------------------------------------------------------- the renders */
async function renderPdf(port, base, out) {
  const tab = await openTab(port);
  await setup(tab, LETTER_W, 900, 1);
  await tab.goto(base + '?print=letter');
  await tab.until('window.__letterReady === true');
  await tab.until(fontsLoaded); await tab.evaluate('document.fonts.ready.then(() => 1)'); await sleep(400);
  await tab.send('Emulation.setEmulatedMedia', { media: 'print', features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await sleep(200);
  const h = Math.ceil(await tab.evaluate("document.querySelector('.print-sheet').getBoundingClientRect().height"));
  const { data } = await tab.send('Page.printToPDF', { paperWidth: LETTER_W / 96, paperHeight: h / 96, printBackground: true,
    marginTop: 0, marginBottom: 0, marginLeft: 0, marginRight: 0, pageRanges: '1', preferCSSPageSize: false });
  fs.writeFileSync(path.join(ROOT, out), Buffer.from(data, 'base64'));
  await tab.close();
  return h;
}

async function renderPng(port, base, out) {
  const tab = await openTab(port);
  await setup(tab, LETTER_W, 900, PNG_SCALE);
  await tab.goto(base + '?print=letter');
  await tab.until('window.__letterReady === true');
  await tab.until(fontsLoaded); await tab.evaluate('document.fonts.ready.then(() => 1)'); await sleep(500);
  const r = await tab.evaluate("(() => { const b = document.querySelector('.print-sheet').getBoundingClientRect(); return { x: b.left + scrollX, y: b.top + scrollY, width: b.width, height: b.height }; })()");
  const { data } = await tab.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { ...r, scale: 1 } });
  fs.writeFileSync(path.join(ROOT, out), Buffer.from(data, 'base64'));
  await tab.close();
  return [Math.round(r.width * PNG_SCALE), Math.round(r.height * PNG_SCALE)];
}

async function renderOg(port, base, out) {
  const tab = await openTab(port);
  await setup(tab, 1200, 630, 1);
  await tab.goto(base + '?print=og');
  await tab.until('window.__cardReady === true');
  await tab.until(fontsLoaded); await tab.evaluate('document.fonts.ready.then(() => 1)'); await sleep(400);
  const { data } = await tab.send('Page.captureScreenshot', { format: 'jpeg', quality: 88, clip: { x: 0, y: 0, width: 1200, height: 630, scale: 1 } });
  fs.writeFileSync(path.join(ROOT, out), Buffer.from(data, 'base64'));
  await tab.close();
}

/* ---------------------------------------------------------------- main */
const files = slug();
fs.mkdirSync(path.join(ROOT, 'assets', 'downloads'), { recursive: true });
const { srv, base } = await serve();
let browser;
try {
  browser = await launch();
  const h = await renderPdf(browser.port, base, files.pdf);
  console.log(`✔ ${files.pdf}  ${LETTER_W}x${h} px (one page)`);
  const [w, ph] = await renderPng(browser.port, base, files.png);
  console.log(`✔ ${files.png}  ${w}x${ph} px`);
  await renderOg(browser.port, base, files.og);
  console.log(`✔ ${files.og}  1200x630`);
} catch (err) {
  console.error('✖ rendering failed: ' + err.message);
  console.error('  Check the internet connection (fonts come from Google Fonts) and that Chrome or Edge is installed.');
  process.exitCode = 1;
} finally {
  browser?.close();
  srv.close();
}
