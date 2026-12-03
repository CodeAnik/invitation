"""Responsive QA for the 3D invitation at 11 sizes (the site is Bangla only).

    python tools/qa/qa_layout.py            (checks only)
    python tools/qa/qa_layout.py 375,1440   (also saves screenshots to tools/qa/shots/)

1. While the card opens (real animation, first visit): the doors' projected bounds are
   sampled every frame and must stay inside the viewport (never clipped). On phones
   (< 560 px) the doors open wide and may run off the sides: there the middle panel must
   stay inside the screen and at least 40% of each open door must be visible. The frame
   rate is reported; the open card's text must fit inside its frame; the
   Download button must sit inside the screen.
2. Static page (reduced motion): no horizontal overflow, no clipped text, no text
   under 10px, tap targets at least 24px, no console errors or failed requests.
The script serves the site itself on a temporary local port.
Needs: pip install playwright && python -m playwright install chromium
"""
import functools
import http.server
import json
import os
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'shots')
os.makedirs(OUT, exist_ok=True)
SIZES = [(320, 568), (360, 740), (375, 667), (390, 844), (414, 896), (430, 932),
         (768, 1024), (1024, 768), (1280, 720), (1440, 900), (1920, 1080)]
SHOTS = set(int(x) for x in (sys.argv[1].split(',') if len(sys.argv) > 1 and sys.argv[1] else []))


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


httpd = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=ROOT))
threading.Thread(target=httpd.serve_forever, daemon=True).start()
BASE = 'http://127.0.0.1:%d/' % httpd.server_address[1]

SAMPLER = """
(() => {
  const b = { l: 1e9, r: -1e9, t: 1e9, bo: -1e9, pl: 1e9, pr: -1e9, frames: [], last: 0 };
  window.__bounds = b;
  let start = 0;
  function tick(ts) {
    if (!start) start = ts;
    const inv = document.getElementById('invite');
    if (inv && +getComputedStyle(inv).opacity > 0.05) {
      document.querySelectorAll('.door__face, .invite__panel').forEach(el => {
        const r = el.getBoundingClientRect();
        if (!r.width) return;
        b.l = Math.min(b.l, r.left); b.r = Math.max(b.r, r.right);
        b.t = Math.min(b.t, r.top); b.bo = Math.max(b.bo, r.bottom);
        if (el.classList.contains('invite__panel')) { b.pl = Math.min(b.pl, r.left); b.pr = Math.max(b.pr, r.right); }
      });
    }
    if (b.last) b.frames.push(ts - b.last);
    b.last = ts;
    if (ts - start < 8500) requestAnimationFrame(tick);
  }
  addEventListener('DOMContentLoaded', () => requestAnimationFrame(tick));
})();
"""

AFTER_OPEN = r"""
() => {
  const c = window.__invite.card();
  const content = document.querySelector('.invite__content');
  const cb = content.getBoundingClientRect();
  const kids = [...content.children].filter(k => k.offsetParent).map(k => k.getBoundingClientRect());
  const ctl = [...document.querySelectorAll('.stage__actions .btn')]
    .filter(e => e.offsetParent).map(e => e.getBoundingClientRect());
  const f = window.__bounds.frames.slice(10).sort((a, b) => a - b);
  // the share of each open door that is on screen
  const shown = [...document.querySelectorAll('.door__face')].map(e => e.getBoundingClientRect())
    .filter(r => r.width).map(r => (Math.min(r.right, innerWidth) - Math.max(r.left, 0)) / r.width);
  return { state: c.state(), fit: c.fit(), b: window.__bounds, doorShown: Math.min(...shown),
           overflowKids: kids.filter(r => r.top < cb.top - 1 || r.bottom > cb.bottom + 1).length,
           need: content.scrollHeight, have: Math.round(cb.height),
           ctlOut: ctl.filter(r => r.left < 0 || r.right > innerWidth || r.bottom > innerHeight + 1).length,
           median: f[f.length >> 1] || 0, p95: f[Math.floor(f.length * .95)] || 0 };
}
"""

STATIC = r"""
() => {
  const vw = document.documentElement.clientWidth;
  const res = { scrollWidth: document.documentElement.scrollWidth, vw, offenders: [], clipped: [], tiny: [], small: [] };
  // decorative layers (the mesh light and the hover light are larger than their boxes, which
  // clip them) and the 3D card (measured separately, frame by frame) are skipped
  const skip = el => el.closest('.stage__bg, .mesh, .letter__glare, .sprite, .visually-hidden, [hidden], .invite__scene');
  document.querySelectorAll('body *').forEach(el => {
    if (skip(el) || el.ownerSVGElement) return;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden') return;
    if (r.right > vw + 1 || r.left < -1) res.offenders.push((typeof el.className === 'string' ? el.className : el.tagName) + ' ' + Math.round(r.left) + '→' + Math.round(r.right));
    if (['P','H1','H2','H3','H4','SPAN','A','BUTTON','DD','DT','LI','FIGCAPTION'].includes(el.tagName) && el.children.length === 0 && el.textContent.trim()) {
      if (el.scrollWidth > el.clientWidth + 2 && cs.overflow !== 'visible') res.clipped.push(el.className + ' ' + el.textContent.slice(0, 30));
      if (parseFloat(cs.fontSize) < 10) res.tiny.push(el.className + ' ' + cs.fontSize);
    }
    if ((el.tagName === 'A' || el.tagName === 'BUTTON') && (r.width < 24 || r.height < 24) && !el.closest('.invite')) {
      res.small.push((el.className || el.tagName) + ' ' + Math.round(r.width) + '×' + Math.round(r.height));
    }
  });
  // text inside the open card must fit its frame (it is a flat element inside the 3D scene)
  const content = document.querySelector('.invite__content');
  res.cardFits = content.scrollHeight <= content.clientHeight + 1;
  for (const k of ['offenders', 'clipped', 'tiny', 'small']) res[k] = [...new Set(res[k])].slice(0, 10);
  return res;
}
"""

problems = 0
with sync_playwright() as p:
    browser = p.chromium.launch()

    print('— Opening animation (first visit, Bangla) —')
    for (w, h) in SIZES:
        mobile = w < 768
        ctx = browser.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1, is_mobile=mobile, has_touch=mobile)
        page = ctx.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.add_init_script(SAMPLER)
        page.goto(BASE, wait_until='domcontentloaded')
        try:
            page.wait_for_function("document.getElementById('invite').dataset.state === 'open'", timeout=10000)
        except Exception:  # noqa: BLE001
            errors.append('card did not open')
        page.wait_for_timeout(1500)
        r = page.evaluate(AFTER_OPEN)
        b = r['b']
        if w < 560:   # phones: wide-open doors may run off the sides; the panel may not
            clip = b['pl'] < 0 or b['pr'] > w or b['t'] < 0 or b['bo'] > h or r['doorShown'] < 0.4
        else:
            clip = b['l'] < 0 or b['r'] > w or b['t'] < 0 or b['bo'] > h
        bad = clip or r['overflowKids'] or r['need'] > r['have'] + 1 or r['ctlOut'] or errors or r['state'] != 'open'
        problems += bool(bad)
        print(('!! ' if bad else 'OK ') + f'{w}x{h}  angle {r["fit"]["deg"]}°  card {round(r["fit"]["cw"])}px  '
              f'doors x {round(b["l"])}…{round(b["r"])} ({round(r["doorShown"] * 100)}% shown)  y {round(b["t"])}…{round(b["bo"])}  '
              f'text {r["need"]}/{r["have"]}px  frame {r["median"]:.1f}ms (p95 {r["p95"]:.1f})'
              + (f'  errors {errors}' if errors else ''))
        if w in SHOTS:
            page.screenshot(path=os.path.join(OUT, f'open-bn-{w}.png'))
        ctx.close()

    print('\n— Static layout (reduced motion) —')
    for lang in ('bn',):
        for (w, h) in SIZES:
            ctx = browser.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1,
                                      reduced_motion='reduce', is_mobile=w < 768, has_touch=w < 768)
            page = ctx.new_page()
            errors = []
            page.on('console', lambda m: errors.append(m.type + ': ' + m.text) if m.type in ('error', 'warning') else None)
            page.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
            page.on('requestfailed', lambda r: errors.append('requestfailed: ' + r.url[:90]))
            page.goto(BASE, wait_until='networkidle')
            page.evaluate('document.fonts.ready')
            page.wait_for_timeout(300)
            res = page.evaluate(STATIC)
            res['errors'] = errors
            bad = res['scrollWidth'] > res['vw'] or res['offenders'] or res['clipped'] or res['tiny'] or res['small'] or errors or not res['cardFits']
            problems += bool(bad)
            print(('!! ' if bad else 'OK ') + f'{lang}-{w}  page width {res["scrollWidth"]}/{res["vw"]}  card text fits: {res["cardFits"]}')
            for key in ('offenders', 'clipped', 'tiny', 'small', 'errors'):
                if res[key]:
                    print('     ', key, json.dumps(res[key], ensure_ascii=False)[:500])
            if w in SHOTS:
                page.screenshot(path=os.path.join(OUT, f'{lang}-{w}-full.png'), full_page=True)
            ctx.close()
    browser.close()

httpd.shutdown()
print('\n' + ('All sizes OK' if not problems else f'{problems} size(s) need attention'))
raise SystemExit(1 if problems else 0)
