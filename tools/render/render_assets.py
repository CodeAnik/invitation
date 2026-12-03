#!/usr/bin/env python3
"""
render_assets.py — renders the downloadable invitation, the link-preview image
and the icons from the live page itself (same markup, fonts and artwork).

  assets/downloads/<names>-invitation.pdf   the invitation letter (index.html#letter,
                                            ?print=letter) as one page of exactly its
                                            size, 600 px wide; real, selectable text
  assets/downloads/<names>-invitation.png   the same letter as a picture, 3× (1800 px
                                            wide), with its metallic gold and paper light
  assets/images/og-image.jpg                1200×630 link preview (WhatsApp, Facebook)
  assets/icons/favicon-32.png, apple-touch-icon.png  (from assets/icons/favicon.svg)

Run it again whenever names, date, venue or wording change in config/wedding.config.js:
    python tools/render/render_assets.py
Needs: Python 3.9+, Playwright for Python with Chromium, Pillow, and an internet
connection (the page's fonts come from Google Fonts). The script serves the
site itself on a temporary local port; nothing else needs to be running.
"""
import base64
import functools
import http.server
import io
import json
import math
import os
import subprocess
import sys
import threading

from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
DL_DIR = os.path.join(ROOT, 'assets', 'downloads')
LETTER_W = 600                               # CSS px: width of the PDF page (≈ 6.25 in)
PNG_SCALE = 3                                # the PNG: 3 × 600 = 1800 px wide
# Web fonts each render must have loaded before anything is captured
FONTS_CARD = ['Anek Bangla', 'Cormorant Garamond', 'Amiri']
FONTS_LETTER = ['Anek Bangla', 'Cormorant Garamond', 'Amiri']


def serve():
    handler = functools.partial(QuietHandler, directory=ROOT)
    httpd = http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd, 'http://127.0.0.1:%d/' % httpd.server_address[1]


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def slug():
    """Same file names as the page (core.js downloadUrl), read through Node."""
    js = (
        "const fs=require('fs'),vm=require('vm');const s={window:{},console};s.globalThis=s;vm.createContext(s);"
        "for(const f of ['config/wedding.config.js','assets/js/i18n.js','assets/js/core.js'])"
        "vm.runInContext(fs.readFileSync(f,'utf8'),s);"
        "const C=s.window.INVITE_CORE,M=C.buildModel(s.window.WEDDING_CONFIG);"
        "console.log(JSON.stringify({pdf:C.downloadUrl(M,'pdf'),png:C.downloadUrl(M,'png'),"
        "og:(s.window.WEDDING_CONFIG.site&&s.window.WEDDING_CONFIG.site.ogImage)||'assets/images/og-image.jpg'}))"
    )
    out = subprocess.run(['node', '-e', js], cwd=ROOT, capture_output=True, text=True, check=True)
    return json.loads(out.stdout)


def wait_fonts(page, fonts):
    page.wait_for_function(
        """(names) => names.every(n => [...document.fonts].some(f => f.family.replace(/["']/g, '') === n && f.status === 'loaded'))""",
        arg=fonts, timeout=20000)
    page.evaluate('document.fonts.ready')
    page.wait_for_timeout(400)


def wait_ready(page):
    page.wait_for_function('window.__cardReady === true', timeout=20000)
    wait_fonts(page, FONTS_CARD)


def render_letter(browser, base, path):
    """The invitation letter as a one-page PDF of exactly its size (print media, no margins)."""
    ctx = browser.new_context(viewport={'width': LETTER_W, 'height': 900}, reduced_motion='reduce')
    page = ctx.new_page()
    page.goto(base + '?print=letter', wait_until='networkidle')
    page.wait_for_function('window.__letterReady === true', timeout=20000)
    wait_fonts(page, FONTS_LETTER)
    page.emulate_media(media='print')
    page.wait_for_timeout(200)
    height = math.ceil(page.evaluate("document.querySelector('.print-sheet').getBoundingClientRect().height"))
    page.pdf(path=os.path.join(ROOT, path), width='%dpx' % LETTER_W, height='%dpx' % height,
             print_background=True, page_ranges='1',
             margin={'top': '0', 'right': '0', 'bottom': '0', 'left': '0'})
    ctx.close()
    return height


def render_letter_png(browser, base, path):
    """The invitation letter as a sharp PNG (screen look: metallic gold, paper light; no grain)."""
    ctx = browser.new_context(viewport={'width': LETTER_W, 'height': 900}, device_scale_factor=PNG_SCALE,
                              reduced_motion='reduce')
    page = ctx.new_page()
    page.goto(base + '?print=letter', wait_until='networkidle')
    page.wait_for_function('window.__letterReady === true', timeout=20000)
    wait_fonts(page, FONTS_LETTER)
    page.wait_for_timeout(300)
    shot = page.locator('.print-sheet').screenshot(type='png', animations='disabled')
    ctx.close()
    img = Image.open(io.BytesIO(shot)).convert('RGB')
    img.save(os.path.join(ROOT, path), 'PNG', optimize=True)
    return img.size


def render_og(browser, base, path):
    ctx = browser.new_context(viewport={'width': 1200, 'height': 630}, device_scale_factor=1, reduced_motion='reduce')
    page = ctx.new_page()
    page.goto(base + '?print=og', wait_until='networkidle')
    wait_ready(page)
    shot = page.screenshot(type='png')
    ctx.close()
    Image.open(io.BytesIO(shot)).convert('RGB').save(os.path.join(ROOT, path), 'JPEG', quality=88, optimize=True, progressive=True)


def render_icons(browser):
    svg = open(os.path.join(ROOT, 'assets', 'icons', 'favicon.svg'), 'rb').read()
    square = svg.replace(b'rx="14"', b'rx="0"')     # iOS rounds the corners itself
    for name, size, src, transparent in (('favicon-32.png', 32, svg, True), ('apple-touch-icon.png', 180, square, False)):
        ctx = browser.new_context(viewport={'width': size, 'height': size}, device_scale_factor=1)
        page = ctx.new_page()
        uri = 'data:image/svg+xml;base64,' + base64.b64encode(src).decode('ascii')
        page.set_content('<html><body style="margin:0;background:transparent">'
                         '<img src="%s" style="display:block;width:%dpx;height:%dpx"></body></html>' % (uri, size, size))
        page.wait_for_timeout(100)
        page.screenshot(path=os.path.join(ROOT, 'assets', 'icons', name), omit_background=transparent)
        ctx.close()


def main():
    os.makedirs(DL_DIR, exist_ok=True)
    files = slug()
    httpd, base = serve()
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch()
            height = render_letter(browser, base, files['pdf'])
            print('✔ %s  %dx%d px (one page)' % (files['pdf'], LETTER_W, height))
            size = render_letter_png(browser, base, files['png'])
            print('✔ %s  %dx%d px' % (files['png'], size[0], size[1]))
            render_og(browser, base, files['og'])
            print('✔ %s  1200x630' % files['og'])
            render_icons(browser)
            print('✔ assets/icons/favicon-32.png, apple-touch-icon.png')
            browser.close()
    finally:
        httpd.shutdown()


if __name__ == '__main__':
    try:
        main()
    except Exception as err:  # noqa: BLE001 — print a plain message for the site owner
        print('✖ rendering failed: %s' % err, file=sys.stderr)
        print('  Check the internet connection (fonts come from Google Fonts) and that Playwright Chromium is installed:'
              '\n  python -m playwright install chromium', file=sys.stderr)
        sys.exit(1)
