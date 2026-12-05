#!/usr/bin/env python3
"""
render_assets.py — renders the downloadable invitation, the link-preview image
and the icons from the live page itself (same markup, fonts and artwork).

  assets/downloads/<names>-invitation.png   the invitation letter (index.html#letter,
                                            ?print=letter) exactly as on a computer screen
                                            (675 px wide), at 3× (2025 px wide), in 256
                                            colours (small file, sharp when zoomed)
  assets/downloads/<names>-invitation.pdf   one page of exactly the letter's size holding
                                            that same PNG, so it looks exactly the same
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
import os
import struct
import subprocess
import sys
import threading

from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
DL_DIR = os.path.join(ROOT, 'assets', 'downloads')
DESKTOP_W = 1440                             # CSS px: a computer screen (the letter is 675 px
                                             # wide there; .print-sheet in main.css)
PNG_SCALE = 3                                # the PNG: 3 × 675 = 2025 px wide
PNG_COLOURS = 256                            # a palette PNG: about half the size, looks the same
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


def wait_images(page):
    """Every image loaded and decoded (the corner bouquets load lazily: without this the
    capture can catch them as empty placeholders)."""
    page.evaluate("""() => Promise.all([...document.images].map(i => {
        i.loading = 'eager';
        return (i.complete ? Promise.resolve() : new Promise(r => { i.onload = i.onerror = r; }))
            .then(() => i.decode ? i.decode().catch(() => {}) : null);
    }))""")
    page.wait_for_timeout(200)


def wait_ready(page):
    page.wait_for_function('window.__cardReady === true', timeout=20000)
    wait_fonts(page, FONTS_CARD)
    wait_images(page)


def render_letter_png(browser, base, path):
    """The invitation letter as a sharp PNG, exactly as on the page (metallic gold, paper light;
    no grain, no motion). Returns its pixel size and the page title."""
    ctx = browser.new_context(viewport={'width': DESKTOP_W, 'height': 1000}, device_scale_factor=PNG_SCALE,
                              reduced_motion='reduce')
    page = ctx.new_page()
    page.goto(base + '?print=letter', wait_until='networkidle')
    page.wait_for_function('window.__letterReady === true', timeout=20000)
    wait_fonts(page, FONTS_LETTER)
    page.wait_for_timeout(300)
    shot = page.locator('.print-sheet').screenshot(type='png', animations='disabled')
    box = page.evaluate("(() => { const r = document.querySelector('.print-sheet').getBoundingClientRect(); return [r.width, r.height]; })()")
    title = page.title()
    ctx.close()
    img = Image.open(io.BytesIO(shot)).convert('RGB')
    # the screenshot is rounded up to whole CSS px: keep only the letter (no line of page background)
    img = img.crop((0, 0, min(img.width, round(box[0] * PNG_SCALE)), min(img.height, round(box[1] * PNG_SCALE))))
    img = img.quantize(colors=PNG_COLOURS, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.FLOYDSTEINBERG)
    img.save(os.path.join(ROOT, path), 'PNG', optimize=True)
    return img.size, title


def png_to_pdf(png_path, pdf_path, title):
    """One PDF page of exactly the letter's size holding the PNG as it is: its compressed pixels
    go into the PDF unchanged, so the PDF looks exactly like the PNG and is about its size."""
    png = open(os.path.join(ROOT, png_path), 'rb').read()
    if png[:8] != b'\x89PNG\r\n\x1a\n':
        raise ValueError('%s is not a PNG' % png_path)
    pos, idat, plte = 8, [], b''
    while pos < len(png):
        n, kind = struct.unpack('>I4s', png[pos:pos + 8])
        data = png[pos + 8:pos + 8 + n]
        if kind == b'IHDR':
            w, h, depth, ctype, _, _, interlace = struct.unpack('>IIBBBBB', data)
        elif kind == b'PLTE':
            plte = data
        elif kind == b'IDAT':
            idat.append(data)
        pos += 12 + n
    if interlace or ctype not in (2, 3):
        raise ValueError('%s: only a non-interlaced RGB or palette PNG can go into the PDF' % png_path)
    colors = 3 if ctype == 2 else 1
    space = b'/DeviceRGB' if ctype == 2 else b'[/Indexed /DeviceRGB %d <%s>]' % (len(plte) // 3 - 1, plte.hex().encode())
    pixels = b''.join(idat)
    pw, ph = w / PNG_SCALE * 0.75, h / PNG_SCALE * 0.75          # CSS px -> pt: the letter's own size
    draw = b'q %.3f 0 0 %.3f 0 0 cm /Im0 Do Q' % (pw, ph)
    objs = [
        b'<< /Type /Catalog /Pages 2 0 R >>',
        b'<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
        b'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 %.3f %.3f] /Resources << /XObject << /Im0 4 0 R >> >> '
        b'/Contents 5 0 R >>' % (pw, ph),
        b'<< /Type /XObject /Subtype /Image /Width %d /Height %d /ColorSpace %s /BitsPerComponent %d '
        b'/Filter /FlateDecode /DecodeParms << /Predictor 15 /Colors %d /BitsPerComponent %d /Columns %d >> '
        b'/Length %d >>\nstream\n' % (w, h, space, depth, colors, depth, w, len(pixels)) + pixels + b'\nendstream',
        b'<< /Length %d >>\nstream\n' % len(draw) + draw + b'\nendstream',
        b'<< /Title <%s> /Producer (tools/render/render_assets.py) >>' % ('\ufeff' + title).encode('utf-16-be').hex().upper().encode(),
    ]
    out, offsets = bytearray(b'%PDF-1.4\n%\xe2\xe3\xcf\xd3\n'), []
    for k, body in enumerate(objs, 1):
        offsets.append(len(out))
        out += b'%d 0 obj\n' % k + body + b'\nendobj\n'
    xref = len(out)
    out += b'xref\n0 %d\n0000000000 65535 f \n' % (len(objs) + 1)
    out += b''.join(b'%010d 00000 n \n' % o for o in offsets)
    out += b'trailer\n<< /Size %d /Root 1 0 R /Info %d 0 R >>\nstartxref\n%d\n%%%%EOF\n' % (len(objs) + 1, len(objs), xref)
    open(os.path.join(ROOT, pdf_path), 'wb').write(out)
    return round(pw / 0.75), round(ph / 0.75)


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
            size, title = render_letter_png(browser, base, files['png'])
            print('✔ %s  %dx%d px' % (files['png'], size[0], size[1]))
            page = png_to_pdf(files['png'], files['pdf'], title)
            print('✔ %s  one page, %dx%d px (the same picture)' % (files['pdf'], page[0], page[1]))
            render_og(browser, base, files['og'])
            print('✔ %s  1200x630' % files['og'])
            render_icons(browser)
            print('✔ assets/icons/favicon-32.png, apple-touch-icon.png')
            browser.close()
    finally:
        httpd.shutdown()


if __name__ == '__main__':
    for stream in (sys.stdout, sys.stderr):   # the ✔/✖ marks, also in a Windows console
        if hasattr(stream, 'reconfigure'):
            stream.reconfigure(encoding='utf-8', errors='replace')
    try:
        main()
    except Exception as err:  # noqa: BLE001 — print a plain message for the site owner
        print('✖ rendering failed: %s' % err, file=sys.stderr)
        print('  Check the internet connection (fonts come from Google Fonts) and that Playwright Chromium is installed:'
              '\n  python -m playwright install chromium', file=sys.stderr)
        sys.exit(1)
