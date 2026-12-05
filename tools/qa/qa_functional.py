"""Functional QA for the 3D gatefold invitation (Bangla only).

    python tools/qa/qa_functional.py

Covers: the card (auto-open on the first visit; closed on return visits until the
card is tapped; a second tap finishes the opening; keyboard via the invisible Open
button; Escape; announcements; reduced motion; deep links; lite mode), names and
wording, an all-day event (no time anywhere), the invitation letter, "at a glance",
the calendar · venue · travel box, the PNG and PDF downloads, maps, the travel guide (train /
bus), the floating "উপরে" button, countdown modes (Asia/Dhaka), the renderer modes
(?print=letter, ?print=og), and resilience (no JavaScript, blocked scripts).
Also checks that removed parts stay removed: language switch, menu, WhatsApp RSVP,
.ics file, Close / Replay / Skip buttons.

The script serves the site itself on a temporary local port. A test configuration
(an event time) is injected through the browser only (page.route);
config/wedding.config.js is never modified.
Needs: pip install playwright && python -m playwright install chromium
"""
import datetime
import functools
import http.server
import json
import os
import re
import threading

from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
CFG_SRC = open(os.path.join(ROOT, 'config', 'wedding.config.js'), encoding='utf-8').read()
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'shots')
os.makedirs(OUT, exist_ok=True)

GROOM, BRIDE = 'Md. Anik Khan', 'Mst. Israt Jahan Nila'
PDF = 'assets/downloads/anik-nila-invitation.pdf'
PNG = 'assets/downloads/anik-nila-invitation.png'
MAP_URL = 'https://maps.app.goo.gl/PNemfxXD2HugKqrA8'
DIRECTIONS = 'https://www.google.com/maps/dir/?api=1&destination=24.1158275%2C89.1530867'
SEEN = "try { localStorage.setItem('invite-card-seen', '1'); } catch (e) {}"
# Latin words allowed in the visible page: the names, the bus services, "PDF", "CNG"
LATIN_OK = {'Md', 'Anik', 'Khan', 'MST', 'Israt', 'Jahan', 'Nila', 'Super', 'Sony', 'SB', 'Deluxe', 'PDF', 'PNG', 'CNG'}
BN = str.maketrans('০১২৩৪৫৬৭৮৯', '0123456789')
results = []


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


httpd = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=ROOT))
threading.Thread(target=httpd.serve_forever, daemon=True).start()
BASE = 'http://127.0.0.1:%d/' % httpd.server_address[1]


def check(name, cond, detail=''):
    results.append(('PASS' if cond else 'FAIL', name, detail))


def dhaka(y, m, d, hh=0, mm=0, ss=0):
    return datetime.datetime(y, m, d, hh, mm, ss, tzinfo=datetime.timezone(datetime.timedelta(hours=6)))


def new_page(browser, cfg_patch=None, when=None, block=None, viewport=(390, 844), init=None, **kw):
    ctx = browser.new_context(viewport={'width': viewport[0], 'height': viewport[1]}, **kw)
    page = ctx.new_page()
    errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    if cfg_patch is not None:
        body = CFG_SRC + '\n' + cfg_patch + '\n'
        page.route('**/config/wedding.config.js', lambda r: r.fulfill(status=200, content_type='application/javascript', body=body))
    if block:
        page.route(block, lambda r: r.abort())
    if init:
        page.add_init_script(init)
    if when is not None:
        page.clock.install(time=when)
    return ctx, page, errs


def shown(page, sel):
    """Visible to a reader: rendered, not inside a hidden ancestor, not transparent."""
    return page.evaluate("""(sel) => { const e = document.querySelector(sel); if (!e) return false;
        if (e.closest('[hidden]')) return false; const r = e.getBoundingClientRect(); if (!(r.width > 0 && r.height > 0)) return false;
        for (let n = e; n; n = n.parentElement) { const s = getComputedStyle(n); if (s.visibility === 'hidden' || +s.opacity < 0.05) return false; }
        return true; }""", sel)


def state(page):
    return page.evaluate("document.getElementById('invite').getAttribute('data-state')")


def wait_state(page, want, timeout=9000):
    try:
        page.wait_for_function("(w) => document.getElementById('invite').getAttribute('data-state') === w", arg=want, timeout=timeout)
        return True
    except Exception:  # noqa: BLE001 — reported as a failed check instead of stopping the run
        check(f'card reaches "{want}" within {timeout} ms', False, state(page))
        return False


def doors_open(page):
    """True when both doors are rotated away from the closed position."""
    return page.evaluate("""() => [...document.querySelectorAll('.door')].every(d => {
        const m = new DOMMatrix(getComputedStyle(d).transform); return Math.abs(m.m11) < 0.5 || m.m11 < 0; })""")


def cd_values(page):
    vals = page.eval_on_selector_all('[data-cd]', 'els => els.map(e => e.textContent)')
    d, h, m_, s_ = (int(v.translate(BN)) for v in vals)
    return vals, d * 86400 + h * 3600 + m_ * 60 + s_


def visible_stage_buttons(page):
    return page.evaluate("""() => [...document.querySelectorAll('.stage__ui a, .stage__ui button')].filter(e => {
        if (e.closest('[hidden]')) return false; const r = e.getBoundingClientRect(); if (!r.width) return false;
        for (let n = e; n; n = n.parentElement) { const s = getComputedStyle(n); if (s.visibility === 'hidden' || +s.opacity < 0.05) return false; }
        return true; }).map(e => e.textContent.trim())""")


def scroll_to(page, sel, wait=900):
    page.evaluate("(s) => document.querySelector(s).scrollIntoView({behavior: 'instant', block: 'start'})", sel)
    page.wait_for_timeout(wait)


with sync_playwright() as p:
    b = p.chromium.launch()

    # ---------- 1. First visit: the card opens by itself ----------
    ctx, page, errs = new_page(b, permissions=['clipboard-read', 'clipboard-write'])
    page.add_init_script("""(() => { window.__t = {};
        new MutationObserver(() => { const i = document.getElementById('invite'); if (!i) return;
          if (i.classList.contains('is-shown') && !__t.shown) __t.shown = performance.now();
          if (i.getAttribute('data-state') === 'open' && !__t.open) __t.open = performance.now(); })
        .observe(document, { attributes: true, subtree: true, attributeFilter: ['class', 'data-state'] }); })();""")
    page.goto(BASE, wait_until='domcontentloaded')
    page.wait_for_timeout(300)
    check('first visit: card starts closed', state(page) == 'closed')
    check('first visit: page is scrollable (never trapped)', page.evaluate("getComputedStyle(document.body).overflowY") != 'hidden')
    wait_state(page, 'opening', 6000)
    check('opening: no Skip / Close / Replay buttons on the stage', not visible_stage_buttons(page), visible_stage_buttons(page))
    wait_state(page, 'open', 9000)
    t = page.evaluate('window.__t')
    total = (t['open'] - t['shown']) / 1000 if t.get('open') and t.get('shown') else -1
    # the text appears one item at a time and the names are written in one by one, so the
    # whole sequence (intro, pause, doors, text) takes about 7 s; the page scrolls meanwhile
    check('opening sequence lasts 4–7.5 s', 4.0 <= total <= 7.5, round(total, 2))
    check('doors rotated open', doors_open(page))
    page.wait_for_timeout(1200)   # the Download button fades in after the card settles
    names = page.eval_on_selector_all('.invite__name', 'els => els.map(e => e.textContent.trim())')
    check('card: groom first, bride second (exact names)', names == [GROOM, BRIDE], names)
    roles = page.eval_on_selector_all('.invite__role', 'els => els.map(e => e.textContent.trim())')
    check('card: roles বর / কনে', roles == ['বর', 'কনে'], roles)
    check('names are real text in the heading', GROOM in page.text_content('#cardTitle') and BRIDE in page.text_content('#cardTitle'))
    check('card names: solid gold 3D (no gradient)', page.evaluate("""() => [...document.querySelectorAll('.invite__name')].every(e => {
        const s = getComputedStyle(e); return s.backgroundImage === 'none' && s.textShadow !== 'none' && s.webkitTextFillColor !== 'transparent'; })"""))
    check('card: bismillah', 'بِسْمِ' in page.text_content('.invite__bismillah'))
    check('card: date', page.text_content('.invite__date').strip() == '১৮ ডিসেম্বর ২০২৬, শুক্রবার')
    check('card: no time line (all-day event)', not shown(page, '.invite__time'))
    check('card: venue and address', 'নিজ গ্রামের বাড়ি' in page.text_content('.invite__venue') and 'মারমি, দাশুড়িয়া, ঈশ্বরদী, পাবনা, বাংলাদেশ' in page.text_content('.invite__venue'))
    check('announced: opened', page.text_content('#cardStatus').strip() == 'নিমন্ত্রণপত্রটি খোলা হয়েছে')
    check('open: the Open button is gone, the card stays open', not shown(page, '#cardToggle') and page.is_hidden('#cardToggle'))
    check('open: only the Download (PNG) link on the stage', visible_stage_buttons(page) == ['ডাউনলোড PNG'], visible_stage_buttons(page))
    check('removed: language switch, menu, WhatsApp, RSVP, .ics, download menu', page.evaluate(
        """() => !document.querySelector('[data-lang-btn], #menuBtn, #menu, #rsvp, #fabRsvp, a[href*="wa.me"], #icsBtn, .dl-pop, #cardSkip, #cardReplay, .topbar')"""))
    check('html lang is bn', page.evaluate('document.documentElement.lang') == 'bn')
    check('page title', page.title() == 'Anik ও Nila | বিবাহোত্তর সংবর্ধনার নিমন্ত্রণ · ১৮ ডিসেম্বর ২০২৬', page.title())

    # nothing invented, no time, Bangla only
    main_text = page.evaluate("""() => { const c = document.getElementById('main').cloneNode(true);
        c.querySelectorAll('[hidden], script, svg, .visually-hidden').forEach(n => n.remove()); return c.innerText; }""")
    times = re.findall(r'\b\d{1,2}[:.]\d{2}\b|[০-৯]{1,2}:[০-৯]{2}|\b[AP]M\b', main_text)
    check('no clock time anywhere on the page', not times, times)
    check('no "to be announced" wording', not re.search('ঘোষণা করা হবে|শীঘ্রই জানানো|To Be Announced', page.evaluate('document.body.innerText')))
    latin = sorted(set(re.findall(r'[A-Za-z]{2,}', page.evaluate('document.body.innerText'))) - LATIN_OK)
    check('Bangla only: no English text besides names, bus services, PDF, CNG', not latin, latin)
    page.goto(BASE + '?lang=en', wait_until='domcontentloaded'); page.wait_for_timeout(400)
    check('?lang=en is ignored (still Bangla)', page.evaluate('document.documentElement.lang') == 'bn')

    # the invitation letter
    scroll_to(page, '#letter')
    check('letter: title আন্তরিক আমন্ত্রণ', page.text_content('#invTitle').strip() == 'আন্তরিক আমন্ত্রণ')
    check('letter: Arabic bismillah + Bangla meaning', 'بِسْمِ' in page.text_content('.letter__arabic') and page.text_content('.letter__bism').strip() == 'পরম করুণাময় ও অসীম দয়ালু আল্লাহর নামে')
    check('letter: names', page.eval_on_selector_all('.letter__name', 'els => els.map(e => e.textContent.trim())') == [GROOM, BRIDE])
    check('letter: occasion above the title', page.text_content('.letter__kicker').strip() == 'শুভ বিবাহোত্তর সংবর্ধনা')
    ev = ' '.join(page.text_content('.letter__event').split())
    check('letter: date and venue card', all(s in ev for s in ('১৮ ডিসেম্বর ২০২৬, শুক্রবার', '৩ পৌষ ১৪৩৩', 'নিজ গ্রামের বাড়ি', 'মারমি, দাশুড়িয়া')), ev)
    page.evaluate("document.querySelector('.verse').scrollIntoView({block: 'center', behavior: 'instant'})"); page.wait_for_timeout(2600)
    check('letter: Qur\'an verse with reference (appears when scrolled to)', shown(page, '.verse') and 'আর-রূম' in page.text_content('.verse__ref'))
    # at a glance + the 3-part box
    check('at a glance: event, date, venue, address', page.eval_on_selector_all('.facts__row:not([hidden]) dt', 'els => els.map(e => e.textContent.trim())') == ['অনুষ্ঠান', 'তারিখ', 'স্থান', 'ঠিকানা'])
    check('at a glance: no buttons inside', page.evaluate("!document.querySelector('.facts a, .facts button')"))
    scroll_to(page, '.keep')
    check('save card: PDF and PNG links beside the letter', shown(page, '.keep a[data-dl="pdf"]') and shown(page, '.keep a[data-dl="png"]'))
    check('save card: link name "ডাউনলোড PNG"', page.get_by_role('link', name='ডাউনলোড PNG', exact=True).count() == 1)
    check('save card: link name "ডাউনলোড PDF"', page.get_by_role('link', name='ডাউনলোড PDF', exact=True).count() >= 1)
    scroll_to(page, '.plan')
    items = page.eval_on_selector_all('.plan__item:not([hidden]) .plan__h', 'els => els.map(e => e.textContent.trim())')
    check('box below: calendar · venue · travel', items == ['ক্যালেন্ডারে তারিখটি যোগ করুন', 'অনুষ্ঠানস্থল', 'ঢাকা থেকে কীভাবে আসবেন'], items)
    check('box below: Google Calendar, map, directions, copy, travel link', page.evaluate(
        """() => ['#gcalLink', '#mapLink', '#dirLink', '#copyAddr', '.plan a[href="#travel"]'].every(s => document.querySelector('.plan ' + s) || document.querySelector(s).closest('.plan'))"""))

    # downloads: the letter as a PNG (stage + save card) and as a PDF (save card)
    dl = page.evaluate("""() => [...document.querySelectorAll('[data-dl]')].map(a => [a.getAttribute('href'), a.getAttribute('download'), a.getAttribute('data-dl')])""")
    check('download links: the letter as PNG (stage + save card) and PDF (save card)',
          sorted(k for _, _, k in dl) == ['pdf', 'png', 'png'] and all(h == (PDF if k == 'pdf' else PNG) and d == h.split('/')[-1] for h, d, k in dl), dl)
    r = page.request.get(BASE + PNG)
    png = r.body()
    pw, ph = int.from_bytes(png[16:20], 'big'), int.from_bytes(png[20:24], 'big')
    check('download file: a high-resolution PNG of the letter (as on a computer screen, 3×)', r.status == 200 and png[:8] == b'\x89PNG\r\n\x1a\n'
          and pw >= 2000 and ph > pw and len(png) < 3_000_000, (r.status, pw, ph, len(png)))
    r = page.request.get(BASE + PDF)
    body = r.body()
    pages = len(re.findall(rb'/Type\s*/Page[^s]', body))
    check('download file: a one-page PDF', r.status == 200 and body[:5] == b'%PDF-' and pages == 1 and len(body) > 50_000, (r.status, len(body), pages))
    check('download file: the PDF holds the PNG at full size (looks the same)',
          re.search(rb'/Width %d\s*/Height %d' % (pw, ph), body) is not None)

    # calendar, maps, copy
    g = page.get_attribute('#gcalLink', 'href')
    check('google calendar: all-day 18 Dec', 'dates=20261218/20261219' in g, g[:160])
    check('map link: the family\'s Google Maps link', page.get_attribute('#mapLink', 'href') == MAP_URL)
    check('directions: to the shared pin', page.get_attribute('#dirLink', 'href') == DIRECTIONS)
    check('"not the exact house" note hidden', not shown(page, '[data-requires="unverifiedPin"]'))
    page.click('#copyAddr'); page.wait_for_timeout(300)
    clip = page.evaluate('navigator.clipboard.readText()')
    check('copy address', clip == 'নিজ গ্রামের বাড়ি, মারমি, দাশুড়িয়া, ঈশ্বরদী, পাবনা, বাংলাদেশ', clip)

    # travel guide
    check('train tab selected first', page.get_attribute('#tab-train', 'aria-selected') == 'true' and shown(page, '#panel-train') and not shown(page, '#panel-bus'))
    train = page.eval_on_selector_all('#panel-train .glance__name', 'els => els.map(e => e.textContent.trim())')
    check('train route at a glance', train == ['ঢাকা', 'ঈশ্বরদী', 'দাশুড়িয়া', 'মারমি', 'বাড়ি'], train)
    check('train route: 4 steps', page.eval_on_selector_all('#panel-train .leg', 'e => e.length') == 4)
    page.click('#tab-bus')
    check('bus tab shows bus panel', shown(page, '#panel-bus') and not shown(page, '#panel-train'))
    bus = page.eval_on_selector_all('#panel-bus .glance__name', 'els => els.map(e => e.textContent.trim())')
    check('bus route: straight to Dashuria', bus == ['ঢাকা', 'দাশুড়িয়া', 'মারমি', 'বাড়ি'], bus)
    legs = page.eval_on_selector_all('#panel-bus .leg__title', 'els => els.map(e => e.textContent.trim())')
    check('bus route: 2 steps (Dhaka → Dashuria → home)', legs == ['ঢাকা থেকে সরাসরি দাশুড়িয়া', 'দাশুড়িয়া থেকে বাড়ি'], legs)
    ops = page.eval_on_selector_all('.bus-op', 'els => els.map(e => e.textContent.trim())')
    check('bus operators listed', ops == ['Super Sony', 'SB Super Deluxe'], ops)
    page.focus('#tab-bus'); page.keyboard.press('ArrowLeft')
    check('arrow key moves to train tab', page.get_attribute('#tab-train', 'aria-selected') == 'true')
    route_text = page.text_content('#travel')
    check('travel: no invented fares/durations', not re.search(r'টাকা|৳|Tk\b|ঘণ্টা|মিনিট|কিমি|km\b', route_text))
    check('travel: directions to the shared pin', all(h == DIRECTIONS for h in page.eval_on_selector_all('.arrive__btn', 'els => els.map(e => e.getAttribute("href"))')))

    # floating "উপরে"
    check('উপরে: shown once the card is scrolled away', page.evaluate("getComputedStyle(document.getElementById('toTop')).visibility") == 'visible')
    page.click('#toTop'); page.wait_for_timeout(1500)
    check('উপরে: back to the card', page.evaluate('scrollY') < 40, page.evaluate('scrollY'))
    page.wait_for_timeout(600)
    check('উপরে: hidden at the card', page.evaluate("getComputedStyle(document.getElementById('toTop')).visibility") == 'hidden')
    check('footer: only the thank-you line', page.eval_on_selector_all('.site-footer p', 'els => els.length') == 1)
    check('no console errors (first visit)', not errs, errs)
    ctx.close()

    # ---------- 2. Return visit: closed until tapped ----------
    ctx, page, errs = new_page(b, init=SEEN)
    page.goto(BASE, wait_until='domcontentloaded'); page.wait_for_timeout(3200)   # (no #hash: that would be a deep link)
    check('return visit: card waits closed', state(page) == 'closed' and not doors_open(page))
    check('return visit: no buttons on the stage', not visible_stage_buttons(page), visible_stage_buttons(page))
    check('return visit: hint "খুলতে কার্ডটিতে চাপ দিন"', shown(page, '#cardHint') and page.text_content('#cardHint').strip() == 'খুলতে কার্ডটিতে চাপ দিন')
    check('invisible Open button over the card (keyboard / screen readers)', page.evaluate(
        """() => { const t = document.getElementById('cardToggle'), c = document.getElementById('invite').getBoundingClientRect(), r = t.getBoundingClientRect();
           return !t.hidden && t.textContent.trim() === 'নিমন্ত্রণপত্র খুলুন' && Math.abs(r.width - c.width) < 2 && getComputedStyle(t).pointerEvents === 'none'; }"""))
    page.click('#invite')
    check('tap on the card opens it', state(page) == 'opening')
    # a quick double tap does not wait for the card to settle (force: no stability wait,
    # which on a busy machine could push this tap past the 0.7 s guard)
    page.click('#invite', force=True)
    check('a quick second tap does not cut the opening short', state(page) == 'opening')
    page.wait_for_timeout(900)
    page.click('#invite'); page.wait_for_timeout(150)
    check('a later tap finishes the opening at once', state(page) == 'open' and doors_open(page))
    check('no console errors (return visit)', not errs, errs)
    ctx.close()

    ctx, page, errs = new_page(b, init=SEEN, viewport=(1280, 800))
    page.goto(BASE, wait_until='domcontentloaded'); page.wait_for_timeout(3200)
    for _ in range(8):
        page.keyboard.press('Tab')
        if page.evaluate('document.activeElement.id') == 'cardToggle':
            break
    check('keyboard: Tab reaches the Open button', page.evaluate('document.activeElement.id') == 'cardToggle')
    check('keyboard: focus ring around the card', page.evaluate("getComputedStyle(document.activeElement).outlineStyle") != 'none')
    page.keyboard.press('Enter'); page.wait_for_timeout(150)
    check('keyboard: Enter opens', state(page) == 'opening')
    check('keyboard: focus moves on to "বিস্তারিত দেখুন"', page.evaluate("document.activeElement.classList.contains('stage__more')"))
    page.keyboard.press('Escape'); page.wait_for_timeout(150)
    check('Escape during the animation finishes it', state(page) == 'open' and doors_open(page))
    check('announced: opened (keyboard)', page.text_content('#cardStatus').strip() == 'নিমন্ত্রণপত্রটি খোলা হয়েছে')
    check('open: "ডাউনলোড PNG" under the card and in the save card, "ডাউনলোড PDF" in the save card only',
          page.get_by_role('link', name='ডাউনলোড PNG', exact=True).count() == 2 and page.get_by_role('link', name='ডাউনলোড PDF', exact=True).count() == 1)
    check('desktop: Download (PNG) in the bottom-right corner', page.evaluate(
        """() => { const r = document.querySelector('.stage__actions a').getBoundingClientRect(); return r.right > innerWidth - 80 && r.bottom > innerHeight - 90; }"""))
    ctx.close()

    # ---------- 3. Reduced motion, deep link, lite mode ----------
    ctx, page, errs = new_page(b, reduced_motion='reduce', init=SEEN)
    page.goto(BASE, wait_until='domcontentloaded'); page.wait_for_timeout(250)
    check('reduced motion: card open immediately (even on a return visit)', state(page) == 'open' and doors_open(page))
    check('reduced motion: no Open button', page.is_hidden('#cardToggle'))
    check('reduced motion: letter shown whole (no staged entrance), no confetti', page.evaluate(
        "!document.querySelector('#letter').classList.contains('lr-on') && !document.querySelector('canvas.confetti')"))
    ctx.close()

    # ---------- letter entrance, pointer tilt, confetti, pausing (desktop) ----------
    ctx, page, errs = new_page(b, init=SEEN, viewport=(1440, 900))
    page.goto(BASE, wait_until='load'); page.wait_for_timeout(3000)
    check('letter: its parts wait to be scrolled in', page.evaluate(
        "document.querySelector('#letter').classList.contains('lr-on') && document.querySelectorAll('#letter [data-lr]:not(.is-in)').length > 5"))
    box = page.locator('#invite').bounding_box()
    page.mouse.click(box['x'] + box['width'] / 2, box['y'] + box['height'] * .56)
    page.wait_for_timeout(1300)
    check('confetti: a shower as the doors open', page.evaluate("document.querySelectorAll('canvas.confetti').length") == 1)
    page.wait_for_timeout(5200)
    check('confetti: gone once it has fallen', page.evaluate("document.querySelectorAll('canvas.confetti').length") == 0)
    top = page.evaluate("document.querySelector('#letter').getBoundingClientRect().top + scrollY")
    for k in range(7):
        page.evaluate("y => scrollTo({top: y, behavior: 'instant'})", top - 100 + k * 220); page.wait_for_timeout(500)
    page.wait_for_timeout(2500)
    check('letter: every part has appeared once scrolled through', page.evaluate("document.querySelectorAll('#letter [data-lr]:not(.is-in)').length") == 0)
    check('off-screen hero: its loops are paused', page.evaluate("document.getElementById('home').classList.contains('is-off')"))
    page.evaluate("document.querySelector('#letter').scrollIntoView({block: 'center', behavior: 'instant'})"); page.wait_for_timeout(1500)
    lb = page.locator('#letter').bounding_box()
    for f in (.5, .6, .7, .8):
        page.mouse.move(lb['x'] + lb['width'] * f, lb['y'] + lb['height'] * .25); page.wait_for_timeout(120)
    page.wait_for_timeout(900)
    hov = page.evaluate("""() => { const l = document.getElementById('letter'), cs = getComputedStyle(l);
        return [l.classList.contains('is-hover'), cs.translate, cs.transform, document.querySelector('.letter__glare').style.transform]; }""")
    check('letter hover: lifts 3 px, light follows the mouse, no 3D (crisp text)',
          hov[0] and hov[1] == '0px -3px' and hov[2] == 'none' and hov[3].startswith('translate('), hov)
    page.mouse.move(5, 5); page.wait_for_timeout(900)
    check('letter hover: settles back when the mouse leaves', page.evaluate(
        "!document.getElementById('letter').classList.contains('is-hover') && getComputedStyle(document.getElementById('letter')).translate !== '0px -3px'"))
    page.evaluate("Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange'))")
    check('hidden tab: slow loops paused', page.evaluate(
        "document.documentElement.classList.contains('is-idle') && getComputedStyle(document.querySelector('.mesh > i')).animationPlayState === 'paused'"))
    page.evaluate("Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange'))")
    check('visible again: loops resume', not page.evaluate("document.documentElement.classList.contains('is-idle')"))
    check('no console errors (letter, confetti)', not errs, errs)
    ctx.close()

    ctx, page, errs = new_page(b)
    page.goto(BASE + '#travel', wait_until='domcontentloaded'); page.wait_for_timeout(300)
    check('deep link #travel: card already open, no animation', state(page) == 'open')
    page.wait_for_load_state('load'); page.wait_for_timeout(1500)
    check('deep link #travel: lands on the travel guide', abs(page.evaluate("document.getElementById('travel').getBoundingClientRect().top")) < 120)
    ctx.close()

    ctx, page, errs = new_page(b, init="Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 2 });")
    page.goto(BASE, wait_until='domcontentloaded')
    wait_state(page, 'open', 8000)
    check('low-powered device: lite mode, still opens', page.evaluate("document.documentElement.classList.contains('is-lite')") and doors_open(page))
    check('no console errors (lite)', not errs, errs)
    ctx.close()

    # ---------- 4. Countdown modes (all-day event) ----------
    ctx, page, errs = new_page(b, when=dhaka(2026, 12, 3, 10, 0, 0), reduced_motion='reduce')
    page.goto(BASE, wait_until='load')
    vals, secs = cd_values(page)
    check('3 Dec 10:00 → 14 days 14 hours to 18 Dec 00:00 Dhaka', abs(secs - (14 * 86400 + 14 * 3600)) <= 2, vals)
    page.clock.run_for(3000)
    vals2, secs2 = cd_values(page)
    check('countdown ticks', 2 <= secs - secs2 <= 4, [vals, vals2])
    check('counting: no heading over the clock (its label says it)', not shown(page, '#cdTitle') and page.get_attribute('#cdClock', 'aria-label').startswith('শুভদিনের আর বাকি'))
    check('counting: no note under the clock', page.query_selector('#cdNote') is None and 'সারাদিনব্যাপী' not in page.text_content('#countdown'))
    check('no local-time note in Dhaka', not shown(page, '#cdLocal'))
    ctx.close()
    for label, when, title in [
        ('event day', dhaka(2026, 12, 18, 9, 0), 'আনন্দের দিনটি এসে গেছে'),
        ('event day, late evening', dhaka(2026, 12, 18, 23, 30), 'আনন্দের দিনটি এসে গেছে'),
    ]:
        ctx, page, errs = new_page(b, when=when, reduced_motion='reduce')
        page.goto(BASE, wait_until='load')
        t = page.text_content('#cdTitle').strip()
        check(f'{label}: title', t == title, t)
        check(f'{label}: clock hidden, message shown', not shown(page, '#cdClock') and shown(page, '#cdLine'))
        ctx.close()
    # after the event day: one screen of thanks instead of the invitation
    ctx, page, errs = new_page(b, when=dhaka(2026, 12, 19, 8, 0))
    page.goto(BASE, wait_until='load'); page.wait_for_timeout(600)
    check('after the event: the thank-you page', shown(page, '#thanks') and page.text_content('#thanksTitle').strip() == 'আসার জন্য ধন্যবাদ')
    check('after the event: nothing else of the page', page.evaluate("getComputedStyle(document.querySelector('main')).display === 'none' && document.documentElement.scrollHeight <= innerHeight + 1"))
    check('after the event: names, date, tab title', GROOM in page.text_content('#thanks') and '১৮ ডিসেম্বর ২০২৬' in page.text_content('#thanks') and 'ধন্যবাদ' in page.title())
    page.wait_for_timeout(700)
    check('after the event: confetti falls once', page.evaluate("document.querySelectorAll('canvas.confetti').length") == 1)
    check('no console errors (thank-you page)', not errs, errs)
    ctx.close()
    ctx, page, errs = new_page(b, when=dhaka(2026, 12, 18, 23, 59, 30))
    page.goto(BASE, wait_until='load')
    before = shown(page, '#thanks')
    page.clock.run_for(65_000); page.wait_for_timeout(300)
    check('midnight with the page open: switches to the thank-you page', not before and shown(page, '#thanks'))
    ctx.close()
    ctx, page, errs = new_page(b, viewport=(320, 568))
    page.goto(BASE + '?preview=thanks', wait_until='load'); page.wait_for_timeout(1800)
    check('?preview=thanks: the card fits one 320×568 screen', page.evaluate(
        "(() => { const r = document.querySelector('.thanks__card').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; })()"))
    ctx.close()
    ctx, page, errs = new_page(b, when=dhaka(2026, 12, 3, 10), timezone_id='Europe/London', locale='en-GB', reduced_motion='reduce')
    page.goto(BASE, wait_until='load')
    loc = page.text_content('#cdLocal') if shown(page, '#cdLocal') else ''
    check('London visitor: local-time note (17 Dec)', loc.startswith('আপনার স্থানীয় সময়ে:') and '১৭' in loc, loc)
    ctx.close()

    # ---------- 5. If a time is ever set (injected, config untouched) ----------
    patch_t = "WEDDING_CONFIG.event.startTime = '16:00'; WEDDING_CONFIG.event.endTime = '21:00';"
    ctx, page, errs = new_page(b, patch_t, when=dhaka(2026, 12, 18, 9, 0), reduced_motion='reduce')
    page.goto(BASE, wait_until='load')
    vals, secs = cd_values(page)
    check('with time: counts to 16:00 Dhaka', abs(secs - 7 * 3600) <= 2, vals)
    check('with time: card and "at a glance" show it', shown(page, '.invite__time') and page.evaluate("!document.querySelector('.facts [data-bind=\"timeRange\"]').closest('[hidden]')"))
    g = page.get_attribute('#gcalLink', 'href')
    check('with time: google calendar in UTC', 'dates=20261218T100000Z/20261218T150000Z' in g, g[:200])
    check('no console errors (timed)', not errs, errs)
    ctx.close()

    # ---------- 6. Resilience ----------
    for blocked in ('**/assets/js/main.js', '**/assets/js/card.js'):
        ctx, page, errs = new_page(b, block=blocked)
        page.goto(BASE, wait_until='load'); page.wait_for_timeout(2200)
        name = blocked.split('/')[-1]
        check(f'{name} blocked → card shown open', page.evaluate("getComputedStyle(document.getElementById('invite')).opacity") == '1' and doors_open(page))
        check(f'{name} blocked → names readable', GROOM in page.text_content('#cardTitle'))
        ctx.close()
    ctx, page, errs = new_page(b, java_script_enabled=False)
    page.goto(BASE, wait_until='load'); page.wait_for_timeout(400)
    check('no-JS → card open with names and date', doors_open(page) and GROOM in page.text_content('#cardTitle') and '১৮ ডিসেম্বর ২০২৬' in page.text_content('.invite__date'))
    check('no-JS → PNG download link prerendered', page.get_attribute('.stage__actions a[data-dl]', 'href') == PNG)
    check('no-JS → both travel routes readable', page.is_visible('#panel-train .legs') and page.is_visible('#panel-bus .legs'))
    check('no-JS → letter readable', page.is_visible('#letter') and 'আন্তরিক আমন্ত্রণ' in page.text_content('#invTitle'))
    page.screenshot(path=os.path.join(OUT, 'nojs-390.png'))
    ctx.close()

    # ---------- 7. Renderer modes ----------
    ctx, page, errs = new_page(b, viewport=(600, 900))
    page.goto(BASE + '?print=letter', wait_until='load'); page.wait_for_function('window.__letterReady === true')
    check('?print=letter: only the letter', shown(page, '.print-sheet .letter') and not shown(page, '#home') and not shown(page, '#toTop') and not shown(page, '.skip-link'))
    check('?print=letter: no console errors', not errs, errs)
    ctx.close()
    ctx, page, errs = new_page(b, viewport=(1200, 630))
    page.goto(BASE + '?print=og', wait_until='load'); page.wait_for_function('window.__cardReady === true')
    check('?print=og: open card, no controls', state(page) == 'open' and not shown(page, '.stage__ui') and not shown(page, '.stage__more'))
    ctx.close()
    b.close()

httpd.shutdown()
fails = [r for r in results if r[0] == 'FAIL']
for r in results:
    print(r[0], '-', r[1], ('| ' + json.dumps(r[2], ensure_ascii=False)[:300]) if r[0] == 'FAIL' and r[2] != '' else '')
print(f'\n{len(results) - len(fails)}/{len(results)} passed')
raise SystemExit(1 if fails else 0)
