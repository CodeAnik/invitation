/* =============================================================================
   Wedding reception invitation — page behaviour.
   The site is in Bangla only. Every feature starts in isolation (safe()) so
   one failure can never block the invitation. The 3D card (assets/js/card.js)
   is mounted right after the texts are filled in; if it fails, the page shows
   the card open (app-failed).
   ============================================================================= */
(function () {
  'use strict';

  window.__INVITE_BOOTED__ = true;
  var doc = document;
  var root = doc.documentElement;
  var CORE = window.INVITE_CORE;
  var CFG = window.WEDDING_CONFIG || {};
  var DICT = window.INVITE_I18N || { bn: {}, en: {} };

  if (!CORE) { root.classList.add('app-failed'); return; }

  /* ---------- helpers ---------- */
  function $(sel, ctx) { return (ctx || doc).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || doc).querySelectorAll(sel)); }
  function safe(name, fn) {
    try { fn(); } catch (err) { if (window.console) console.error('[invitation] ' + name + ':', err); }
  }
  var motionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  function reducedMotion() { return !!(motionQuery && motionQuery.matches); }
  var hasIO = 'IntersectionObserver' in window;
  function focusQuiet(el) { if (el) { try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); } } }

  /* Renderer modes (tools/render/render_assets.py): ?print=og (link preview image),
     ?print=letter (the invitation letter, for the downloadable PDF) */
  var printMode = (/[?&]print=(og|letter)\b/.exec(location.search) || [])[1] || null;
  if (printMode) root.classList.add('is-print', 'is-print-' + printMode);

  /* A link to a section (…/#letter, #travel…) never opens the card by itself: the page
     starts at the closed card like any visit, and once the visitor has opened the card
     it moves on to that section. The #section is taken off the address at once, so the
     browser does not jump there either. */
  var linkedSection = '', sectionShown = false;
  if (!printMode && location.hash.length > 1) {
    try { linkedSection = decodeURIComponent(location.hash.slice(1)); } catch (e) { linkedSection = ''; }
    if (linkedSection === 'home' || linkedSection === 'main') linkedSection = '';
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* file:// */ }
  }

  var M = CORE.buildModel(CFG);
  if (M.warnings.length && window.console) M.warnings.forEach(function (w) { console.warn('[invitation config] ' + w); });

  var LANG = 'bn';
  var state = { lang: LANG, vars: null, flags: null };
  var card = null;
  function T(key, extra) {
    var v = state.vars || {};
    if (extra) { var o = {}; for (var k in v) o[k] = v[k]; for (var j in extra) o[j] = extra[j]; v = o; }
    return CORE.t(DICT, state.lang, key, v);
  }

  /* ---------- toast ---------- */
  var toastTimer;
  function toast(msg) {
    var el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('is-shown');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('is-shown'); }, 2600);
  }

  /* =======================================================================
     1. TEXTS (Bangla) + every config-driven link and download path
     ======================================================================= */
  function applyLinks() {
    var urls = CORE.mapUrls(M);
    var hrefs = {
      mapSearch: urls.search,
      mapDirections: urls.directions,
    };
    $$('[data-href]').forEach(function (a) {
      var u = hrefs[a.getAttribute('data-href')];
      if (u) a.href = u;
    });
    $$('[data-place]').forEach(function (a) {
      var u = CORE.placeUrl(CFG, a.getAttribute('data-place'));
      if (u) a.href = u;
    });
    $$('[data-dl]').forEach(function (n) {
      var url = CORE.downloadUrl(M, n.getAttribute('data-dl'));
      if (n.tagName === 'IMG') {
        if (n.getAttribute('src') !== url) n.setAttribute('src', url);
      } else {
        n.setAttribute('href', url);
        n.setAttribute('download', url.split('/').pop());
      }
    });
  }

  var onTextChange = [];
  function applyText() {
    var lang = LANG;
    state.vars = CORE.vars(M, lang, DICT);
    state.flags = CORE.flags(M, state.vars);
    var V = state.vars, F = state.flags;

    $$('[data-i18n]').forEach(function (el) {
      var n = el.getAttribute('data-n');
      var vars = V;
      if (n) { vars = {}; for (var k in V) vars[k] = V[k]; vars.n = CORE.digits(n, lang); }
      var text = CORE.t(DICT, lang, el.getAttribute('data-i18n'), vars);
      if (el.textContent !== text) el.textContent = text;
    });
    $$('[data-i18n-attr]').forEach(function (el) {
      el.getAttribute('data-i18n-attr').split(';').forEach(function (pair) {
        var i = pair.indexOf(':');
        if (i < 1) return;
        el.setAttribute(pair.slice(0, i).trim(), CORE.t(DICT, lang, pair.slice(i + 1).trim(), V));
      });
    });
    $$('[data-bind]').forEach(function (el) {
      var text = V[el.getAttribute('data-bind')] || '';
      if (el.textContent !== text) el.textContent = text;
    });
    $$('[data-requires]').forEach(function (el) {
      el.hidden = !CORE.requires(el.getAttribute('data-requires'), F);
    });
    doc.title = CORE.t(DICT, lang, root.classList.contains('is-over') ? 'thanks.docTitle' : 'meta.title', V);
    applyLinks();
    onTextChange.forEach(function (fn) { safe('text-hook', fn); });
  }

  /* =======================================================================
     2. THE 3D INVITATION CARD
     ======================================================================= */
  function initCard() {
    var el = $('#invite');
    if (!el || !window.InviteCard) { root.classList.add('app-failed'); return; }
    card = window.InviteCard.mount({
      el: el,
      stage: $('#home'),
      area: $('#cardArea'),
      toggle: $('#cardToggle'),            // invisible button over the card (a tap on the card opens it)
      closable: false,                     // the card stays open once opened
      focusAfter: $('.stage__more'),       // where keyboard focus goes once the card has opened
      hint: $('#cardHint'),
      status: $('#cardStatus'),
      t: function (k) { return T(k); },
      print: printMode,
      onState: function (s) {
        if (s === 'opening') setTimeout(function () { safe('confetti', confettiFromCard); }, 620);
        if (s === 'open') safe('linked-section', showLinkedSection);
        if (s === 'open') safe('music-start', function () {
          if (music.ready && !music.started && CFG.music && CFG.music.startOnOpen !== false) { music.started = true; music.play(); }
        });
      },
    });
  }

  /* A link to a section (#travel…): the page stays at the closed card until it is opened
     (the browser may still try to jump while the fonts load), unless the visitor scrolls. */
  function initDeepLink() {
    if (!linkedSection) return;
    var moved = false;
    var stop = function () { moved = true; };
    ['wheel', 'touchstart', 'keydown', 'mousedown'].forEach(function (ev) { window.addEventListener(ev, stop, { once: true, passive: true }); });
    var stay = function () { if (!moved && !sectionShown) window.scrollTo(0, 0); };
    stay();
    if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(function () { requestAnimationFrame(stay); });
    window.addEventListener('load', function () { setTimeout(stay, 80); });
  }

  /* …and once the card is open, the visitor is taken on to that section */
  function showLinkedSection() {
    var target = linkedSection ? doc.getElementById(linkedSection) : null;
    linkedSection = '';
    if (!target || sectionShown) return;
    sectionShown = true;
    setTimeout(function () {
      try { target.scrollIntoView({ block: 'start', behavior: reducedMotion() ? 'auto' : 'smooth' }); } catch (e) { target.scrollIntoView(); }
    }, reducedMotion() ? 0 : 450);
  }

  /* =======================================================================
     3. REVEAL ON SCROLL
     ======================================================================= */
  function initReveal() {
    var els = $$('.reveal, [data-route]');
    $$('[data-route]').forEach(function (route) {
      $$('.leg', route).forEach(function (el, i) { el.style.setProperty('--i', i); });
    });
    if (!hasIO) { els.forEach(function (el) { el.classList.add('is-in'); }); return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
      });
    }, { threshold: 0.1, rootMargin: '0px 0px -5% 0px' });
    els.forEach(function (el) { io.observe(el); });
  }

  /* =======================================================================
     4. COUNTDOWN — Bangladesh time (Asia/Dhaka), whatever the visitor's zone.
        All-day event (no config event.startTime) → counts to the START of the
        day (00:00 Dhaka) and says so. With a start time → counts to that time.
     ======================================================================= */
  var cd = { timer: null, last: {}, mode: null, visible: true };
  function cdTarget() { return M.hasTime ? M.start : M.dayStart; }
  function countdownState(now) {
    if (!M.hasYear) return { mode: 'save' };
    var target = cdTarget();
    if (now < target) return { mode: 'clock', ms: target - now };
    if (!M.hasTime) return now < M.dayEnd ? { mode: 'today' } : { mode: 'past' };
    var end = M.hasEnd ? M.end : M.dayEnd;
    return now < end ? { mode: 'started' } : { mode: 'past' };
  }
  function localTimeNote() {
    var el = $('#cdLocal');
    if (!el) return;
    var target = cdTarget();
    var show = false;
    if (target != null && window.Intl && Intl.DateTimeFormat) {
      var visitorOffset = -new Date(target).getTimezoneOffset();
      if (visitorOffset !== M.offMin) {
        try {
          var fmt = new Intl.DateTimeFormat('bn-BD', {
            weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
            hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
          });
          el.textContent = T('cd.local', { local: fmt.format(new Date(target)) });
          show = true;
        } catch (e) { show = false; }
      }
    }
    el.hidden = !(show && cd.mode === 'clock');
  }
  function renderCountdown(force) {
    var s = countdownState(Date.now());
    var title = $('#cdTitle'), clock = $('#cdClock'), line = $('#cdLine');
    if (!title || !clock || !line) return s;
    var lang = state.lang;

    if (force || s.mode !== cd.mode) {
      var titleKey = {
        save: 'cd.titleSave', clock: 'cd.titleCounting', today: 'cd.todayTitle',
        started: 'cd.startedTitle', past: 'cd.pastTitle',
      }[s.mode];
      title.setAttribute('data-i18n', titleKey);
      title.textContent = T(titleKey);
      title.hidden = s.mode === 'clock';          // the clock speaks for itself (its label says it)
      clock.hidden = s.mode !== 'clock';
      var noteKey = { today: 'cd.todayNote', started: 'cd.startedNote', past: 'cd.pastNote' }[s.mode];
      line.hidden = !noteKey;
      if (noteKey) line.textContent = T(noteKey);
      cd.mode = s.mode;
      cd.last = {};
      localTimeNote();
      if (s.mode === 'past') showThanks(true);     // the day has ended while the page was open
    }

    if (s.mode === 'clock') {
      var total = Math.floor(s.ms / 1000);
      var parts = {
        days: Math.floor(total / 86400),
        hours: Math.floor((total % 86400) / 3600),
        minutes: Math.floor((total % 3600) / 60),
        seconds: total % 60,
      };
      Object.keys(parts).forEach(function (k) {
        var text = CORE.digits(CORE.pad2(parts[k]), lang);
        if (cd.last[k] === text) return;
        var el = clock.querySelector('[data-cd="' + k + '"]');
        if (!el) return;
        var animate = cd.last[k] !== undefined && !reducedMotion() && el.animate && cd.visible;
        el.textContent = text;
        cd.last[k] = text;
        if (animate) {
          el.animate([
            { transform: 'translateY(-30%)', opacity: 0 },
            { transform: 'none', opacity: 1 },
          ], { duration: 480, easing: 'cubic-bezier(.2,.75,.2,1)' });
        }
      });
      clock.setAttribute('aria-label', T('cd.titleCounting') + ': ' +
        [['days', 'cd.days'], ['hours', 'cd.hours'], ['minutes', 'cd.minutes']].map(function (p) {
          return CORE.digits(parts[p[0]], lang) + ' ' + T(p[1]);
        }).join(', '));
    }
    return s;
  }
  function scheduleTick() {
    clearTimeout(cd.timer);
    var s = renderCountdown(false);
    var delay = s.mode === 'clock' ? 1000 - (Date.now() % 1000) + 15 : 30000;
    cd.timer = setTimeout(scheduleTick, delay);
  }
  function initCountdown() {
    var section = $('#countdown');
    if (section && hasIO) {
      new IntersectionObserver(function (es) { cd.visible = es[0].isIntersecting; }).observe(section);
    }
    renderCountdown(true);
    scheduleTick();
    doc.addEventListener('visibilitychange', function () { if (!doc.hidden) scheduleTick(); });
    onTextChange.push(function () { renderCountdown(true); });
  }

  /* =======================================================================
     5. EVENT: schedule, add to Google Calendar
     ======================================================================= */
  function initEvent() {
    var gcal = $('#gcalLink');
    function update() {
      var sched = $('#schedule');
      if (sched) sched.innerHTML = CORE.scheduleHTML(M, state.lang);
      if (gcal) {
        var c = CORE.calendarEvent(M, state.lang, DICT, state.vars);
        if (c) gcal.href = CORE.googleCalendarUrl(c);
      }
    }
    update();
    onTextChange.push(update);
  }

  /* =======================================================================
     6. VENUE: copy address
     ======================================================================= */
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise(function (resolve, reject) {
      var ta = doc.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none';
      doc.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = doc.execCommand('copy'); } catch (e) { ok = false; }
      ta.remove();
      if (ok) resolve(); else reject(new Error('copy failed'));
    });
  }
  function initVenue() {
    var copyBtn = $('#copyAddr');
    if (!copyBtn) return;
    copyBtn.hidden = false;
    copyBtn.addEventListener('click', function () {
      var V = state.vars;
      var text = [V.venue, V.address].filter(Boolean).join(', ');
      copyText(text).then(function () { toast(T('venue.copied')); }, function () { toast(T('venue.copyFail')); });
    });
  }

  /* =======================================================================
     7. TRAVEL GUIDE: train / bus tabs
     ======================================================================= */
  function initTabs() {
    var tabs = $$('.tabs [role="tab"]');
    if (!tabs.length) return;
    function panelOf(tab) { return doc.getElementById(tab.getAttribute('aria-controls')); }
    function select(tab, focus) {
      tabs.forEach(function (t) {
        var on = t === tab;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        var p = panelOf(t);
        if (p) p.hidden = !on;
      });
      if (focus) tab.focus();
    }
    tabs.forEach(function (tab, i) {
      tab.addEventListener('click', function () { select(tab, false); });
      tab.addEventListener('keydown', function (e) {
        var j = null;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') j = (i + 1) % tabs.length;
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') j = (i - 1 + tabs.length) % tabs.length;
        else if (e.key === 'Home') j = 0;
        else if (e.key === 'End') j = tabs.length - 1;
        if (j === null) return;
        e.preventDefault();
        select(tabs[j], true);
      });
    });
    select(tabs[0], false);
  }

  /* =======================================================================
     8. MUSIC (optional, owner-provided file only)
     ======================================================================= */
  var music = { ready: false, started: false, audio: null, wasPlaying: false, play: function () {} };
  function initMusic() {
    var btn = $('#musicToggle');
    if (!btn || !M.musicOn || printMode) return;
    var conf = CFG.music;
    var audio = new Audio();
    audio.src = conf.src;
    audio.loop = true;
    audio.preload = 'none';
    audio.volume = Math.max(0, Math.min(1, isFinite(conf.volume) ? conf.volume : 0.55));
    music.audio = audio;
    music.ready = true;
    btn.hidden = false;

    function sync() {
      var playing = !audio.paused;
      btn.classList.toggle('is-playing', playing);
      btn.setAttribute('aria-pressed', String(playing));
      btn.setAttribute('data-i18n-attr', 'aria-label:' + (playing ? 'music.pause' : 'music.play'));
      btn.setAttribute('aria-label', T(playing ? 'music.pause' : 'music.play'));
    }
    music.play = function () {
      var p = audio.play();
      if (p && p.catch) p.catch(function () { sync(); });
    };
    audio.addEventListener('play', sync);
    audio.addEventListener('pause', sync);
    audio.addEventListener('error', function () {
      if (window.console) console.warn('[invitation] music file could not be loaded: ' + conf.src);
      music.ready = false;
      btn.hidden = true;
    });
    btn.addEventListener('click', function () { music.started = true; if (audio.paused) music.play(); else audio.pause(); });
    doc.addEventListener('visibilitychange', function () {
      if (doc.hidden) { music.wasPlaying = !audio.paused; audio.pause(); } else if (music.wasPlaying) { music.play(); }
    });
    onTextChange.push(sync);
    sync();
  }

  /* =======================================================================
     BACK TO THE TOP: the floating "উপরে" button appears once the card has
     scrolled out of view, and brings the visitor back to it.
     ======================================================================= */
  function initToTop() {
    var btn = $('#toTop'), stage = $('#home');
    if (!btn || !stage) return;
    if (hasIO) {
      new IntersectionObserver(function (es) {
        root.classList.toggle('is-scrolled', !es[0].isIntersecting);
      }, { threshold: 0, rootMargin: '-60% 0px 0px 0px' }).observe(stage);
    } else {
      root.classList.add('is-scrolled');
    }
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      try { window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' }); } catch (err) { window.scrollTo(0, 0); }
      if (location.hash) { try { history.replaceState(null, '', location.pathname + location.search); } catch (err) { /* file:// */ } }
      focusQuiet($('#main'));
    });
  }

  /* =======================================================================
     CONFETTI: a short shower of gold, champagne and ivory paper as the doors
     open (from between them), and a gentle fall on the thank-you page.
     One canvas over the page, removed when the last piece has fallen.
     Never with reduced motion or in print; fewer pieces on small or slow devices.
     ======================================================================= */
  function confetti(o) {
    o = o || {};
    if (printMode || reducedMotion()) return;
    var cv = doc.createElement('canvas');
    if (!cv.getContext) return;
    var W = window.innerWidth, H = window.innerHeight;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.className = 'confetti';
    cv.setAttribute('aria-hidden', 'true');
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    doc.body.appendChild(cv);
    var g = cv.getContext('2d');
    g.scale(dpr, dpr);
    var COLORS = ['#D6B36A', '#EBD7A6', '#FFF9EF', '#A9843F', '#F3E3B8', '#C9A45C'];
    var n = Math.round((o.count || 120) * (root.classList.contains('is-lite') ? .4 : W < 700 ? .6 : 1));
    var ox = (o.x != null ? o.x : .5) * W, oy = (o.y != null ? o.y : .45) * H;
    var boost = Math.min(1.25, Math.max(.75, H / 820));
    var bits = [];
    for (var i = 0; i < n; i++) {
      var b = {
        w: 5 + Math.random() * 6, h: 3 + Math.random() * 3.5, round: Math.random() < .22,
        r: Math.random() * 6.28, vr: (Math.random() - .5) * .28,
        f: Math.random() * 6.28, vf: .07 + Math.random() * .13,
        c: COLORS[i % COLORS.length],
      };
      if (o.rain) {                                   // falling from above the screen
        b.x = Math.random() * W; b.y = -10 - Math.random() * H * .7;
        b.vx = (Math.random() - .5) * 1.4; b.vy = 1 + Math.random() * 2;
      } else {                                        // two fans, like the two doors
        var side = i % 2 ? 1 : -1;
        var a = (-90 + side * (14 + Math.random() * 56)) * Math.PI / 180;
        var v = (6.5 + Math.random() * 8.5) * boost;
        b.x = ox + side * Math.random() * 24; b.y = oy + (Math.random() - .5) * 40;
        b.vx = Math.cos(a) * v; b.vy = Math.sin(a) * v;
      }
      bits.push(b);
    }
    var t0 = 0, prev = 0, LIFE = o.rain ? 5200 : 4200;
    var frame = function (t) {
      if (!t0) { t0 = prev = t; }
      var k = Math.min(2.5, (t - prev) / 16.67), age = t - t0;
      prev = t;
      g.clearRect(0, 0, W, H);
      var fade = age > LIFE - 900 ? Math.max(0, (LIFE - age) / 900) : 1, alive = 0;
      for (var i = 0; i < bits.length; i++) {
        var b = bits[i];
        b.vx *= Math.pow(.982, k);
        b.vy = Math.min(b.vy * Math.pow(.982, k) + .2 * k, 3.4);      // gravity, then paper flutter
        b.x += (b.vx + Math.sin(b.f) * .7) * k; b.y += b.vy * k;
        b.r += b.vr * k; b.f += b.vf * k;
        if (b.y > H + 20) continue;
        alive++;
        if (b.y < -20) continue;
        g.save();
        g.globalAlpha = fade;
        g.translate(b.x, b.y); g.rotate(b.r); g.scale(1, Math.cos(b.f));
        g.fillStyle = b.c;
        if (b.round) { g.beginPath(); g.arc(0, 0, b.h * .62, 0, 6.283); g.fill(); }
        else g.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
        g.restore();
      }
      if (alive && fade > 0 && !doc.hidden) requestAnimationFrame(frame);
      else if (cv.parentNode) cv.parentNode.removeChild(cv);
    };
    requestAnimationFrame(frame);
  }
  function confettiFromCard() {
    var card = $('#invite');
    if (!card || doc.hidden) return;
    var r = card.getBoundingClientRect();
    if (r.bottom < 0 || r.top > window.innerHeight) return;
    confetti({ x: (r.left + r.width / 2) / window.innerWidth, y: (r.top + r.height * .5) / window.innerHeight });
  }

  /* =======================================================================
     BUNTING: the first screen's festive background, kept quiet. Strings of
     little pennants hang in swags from the top corners to the middle (a
     fainter, deeper string behind them), sway in a slow breeze that runs
     along each string, and a few flakes of confetti drift down. The strings
     are drawn on one canvas across the top (fitted to the screen, again when
     its width changes), paused off-screen and in a hidden tab; the confetti
     is a CSS loop. Still, without confetti, with reduced motion; not in
     print, so the link preview and the letter stay as they are.
     ======================================================================= */
  function initBunting() {
    var stage = $('#home'), bg = stage && $('.stage__bg', stage);
    if (!bg || printMode) return;
    var cv = doc.createElement('canvas');
    var g = cv.getContext && cv.getContext('2d');
    if (!g) return;
    var box = doc.createElement('div');
    box.className = 'bunting';
    box.setAttribute('aria-hidden', 'true');
    cv.className = 'bunting__strings';
    box.appendChild(cv);
    var still = $('.stage__light', bg);
    bg.insertBefore(box, still ? still.nextSibling : null);

    var calm = reducedMotion(), TAU = Math.PI * 2;
    // gold, ivory (dotted), rose gold, champagne (striped): [top, tip, pattern]
    var COLORS = [['#EACB86', '#B98F45', 'rgba(255,248,228,.55)'], ['#FFF9EC', '#E6D6B4', 'rgba(169,132,63,.5)'],
      ['#F4D3C1', '#CF9A82', 'rgba(255,246,236,.55)'], ['#EFDDAE', '#CBAE70', 'rgba(126,96,40,.35)']];
    var BITS = ['#E3C47E', '#FFF6DF', '#F1CDB8', '#EBD7A6', '#D6B36A'];
    function rnd(a, b) { return a + Math.random() * (b - a); }

    var W = 0, H = 0, dpr = 1, swags = [];
    // one pennant, drawn once at the screen's resolution and then only stamped
    function pennant(k, w, h) {
      var s = doc.createElement('canvas'), x, c = COLORS[k];
      s.width = Math.ceil(w * dpr); s.height = Math.ceil(h * dpr);
      x = s.getContext('2d');
      x.scale(dpr, dpr);
      x.beginPath(); x.moveTo(0, 0); x.lineTo(w, 0); x.lineTo(w / 2, h); x.closePath();
      var gr = x.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, c[0]); gr.addColorStop(1, c[1]);
      x.fillStyle = gr; x.fill();
      x.clip(); x.fillStyle = c[2];
      if (k === 1) {
        for (var yy = 3, row = 0; yy < h; yy += 5.5, row++) {
          for (var xx = row % 2 ? 5.5 : 2.75; xx < w; xx += 5.5) { x.beginPath(); x.arc(xx, yy, 1.2, 0, TAU); x.fill(); }
        }
      } else if (k === 3) {
        for (var sx = 3; sx < w; sx += 5) x.fillRect(sx, 0, 2, h);
      }
      return s;
    }
    // one string: a rope sagging by `dip` in the middle (a quadratic curve) and its pennants
    function swag(x0, x1, y, dip, fw, alpha, step, phase) {
      var fh = fw * 1.28, len = Math.abs(x1 - x0) * (1 + 2.6 * Math.pow(dip / Math.abs(x1 - x0), 2));
      var art = [0, 1, 2, 3].map(function (k) { return pennant(k, fw, fh); });
      return { x0: x0, x1: x1, y: y, dip: dip, fw: fw, fh: fh, alpha: alpha, step: step, phase: phase,
        n: Math.max(3, Math.floor(len / (fw * 1.6))), art: art };
    }
    function layout() {
      var w = stage.clientWidth;
      if (!w || w === W) return false;
      W = w; dpr = Math.min(window.devicePixelRatio || 1, 2);
      var fw = Math.max(13, Math.min(27, W * .019)), dip = Math.max(42, Math.min(108, W * .072));
      swags = [
        swag(-fw, W + fw, -2, dip * 1.9, fw * .74, .2, .42, 0),        // the faint string behind
        swag(-fw, W / 2, -3, dip, fw, .4, .55, 1.3),                     // left, to the middle
        swag(W + fw, W / 2, -3, dip, fw, .4, .55, 2.9),                  // right, to the middle
      ];
      H = Math.ceil(dip * 1.9 * 1.06 + fw * 1.28 * 1.15 + 10);
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      cv.style.width = W + 'px'; cv.style.height = H + 'px';
      return true;
    }
    function draw(t) {
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, W, H);
      for (var j = 0; j < swags.length; j++) {
        var s = swags[j];
        var d = s.dip * (1 + (calm ? 0 : .05 * Math.sin(TAU * t / 7.5 + s.phase)));   // the rope breathes
        var cx = (s.x0 + s.x1) / 2, cy = s.y + d * 2;
        g.globalAlpha = s.alpha;
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.beginPath(); g.moveTo(s.x0, s.y); g.quadraticCurveTo(cx, cy, s.x1, s.y);
        g.lineWidth = 1.2; g.strokeStyle = '#EBD7A6'; g.stroke();
        for (var i = 0; i < s.n; i++) {
          var u = (i + .5) / s.n, m = 1 - u;
          var x = m * m * s.x0 + 2 * m * u * cx + u * u * s.x1, y = s.y + 2 * m * u * (cy - s.y);
          var a = Math.atan2(2 * (m - u) * (cy - s.y), 2 * m * (cx - s.x0) + 2 * u * (s.x1 - cx));
          if (a > TAU / 4) a -= TAU / 2; else if (a < -TAU / 4) a += TAU / 2;   // the rope's slope, either way
          if (!calm) a += .1 * Math.sin(TAU * t / 3.2 - i * s.step + s.phase);  // a breeze running along it
          var cos = Math.cos(a) * dpr, sin = Math.sin(a) * dpr;
          g.setTransform(cos, sin, -sin, cos, x * dpr, y * dpr);
          g.drawImage(s.art[i % 4], -s.fw / 2, 0, s.fw, s.fh);
        }
      }
      g.globalAlpha = 1;
    }
    function confetti() {
      $$('.bunting__bit', box).forEach(function (el) { el.parentNode.removeChild(el); });
      if (calm) return;
      var n = W < 700 || root.classList.contains('is-lite') ? 8 : 15, bits = '';
      for (var i = 0; i < n; i++) {
        var kind = i % 3, sz = rnd(5, 7.5), t = rnd(15, 25);
        bits += '<i class="bunting__bit" style="left:' + rnd(2, 98).toFixed(1) + '%;width:' + (kind ? sz * 1.5 : sz).toFixed(1) +
          'px;height:' + (kind === 1 ? sz * .6 : sz).toFixed(1) + 'px;border-radius:' + (kind ? '1px' : '50%') +
          ';background:' + BITS[i % BITS.length] + ';--t:' + t.toFixed(1) + 's;--d:' + (-rnd(0, t)).toFixed(1) +
          's;--dx:' + (rnd(14, 38) * (i % 2 ? 1 : -1)).toFixed(0) + 'px;--r:' + (rnd(1, 2.6) * (i % 2 ? -1 : 1)).toFixed(2) + 'turn"></i>';
      }
      box.insertAdjacentHTML('beforeend', bits);       // numbers and fixed colours only
    }
    function fit() { if (layout()) { confetti(); draw(clock); } }

    var clock = 0, last = 0, raf = 0, running = false, seen = true, frameNo = 0;
    function frame(now) {
      raf = 0;
      if (!running) return;
      clock += last ? Math.min(.05, (now - last) / 1000) : 0;
      last = now;
      if (!(root.classList.contains('is-lite') && (frameNo++ & 1))) draw(clock);   // slow devices: every other frame
      raf = requestAnimationFrame(frame);
    }
    function sync() {
      var on = !calm && seen && !doc.hidden;
      if (on === running) return;
      running = on; last = 0;
      if (on && !raf) raf = requestAnimationFrame(frame);
    }
    fit();
    var timer = 0;
    window.addEventListener('resize', function () { clearTimeout(timer); timer = setTimeout(fit, 150); });
    doc.addEventListener('visibilitychange', sync);
    if (hasIO) new IntersectionObserver(function (es) { seen = es[0].isIntersecting; sync(); }).observe(stage);
    sync();
  }

  /* =======================================================================
     AFTER THE EVENT: from the day after (Bangladesh time; with a time set, after
     it ends) the invitation gives way to one screen of thanks. ?preview=thanks
     shows it any day.
     ======================================================================= */
  var previewThanks = /[?&]preview=thanks\b/.test(location.search);
  function eventOver() { return previewThanks || countdownState(Date.now()).mode === 'past'; }
  function showThanks(live) {
    var sec = $('#thanks');
    if (!sec || printMode || root.classList.contains('is-over')) return;
    root.classList.add('is-over');
    sec.hidden = false;
    doc.title = T('thanks.docTitle');
    if (music.audio) { try { music.audio.pause(); } catch (e) { /* ignore */ } }
    try { window.scrollTo(0, 0); } catch (e) { /* ignore */ }
    setTimeout(function () { safe('confetti', function () { confetti({ rain: true, count: 110 }); }); }, live ? 300 : 900);
  }

  /* =======================================================================
     AMBIENT LOOPS: the slow background motion pauses in a hidden tab
     (html.is-idle) and in each section while it is off-screen (.is-off).
     ======================================================================= */
  function initAmbient() {
    var sync = function () { root.classList.toggle('is-idle', !!doc.hidden); };
    doc.addEventListener('visibilitychange', sync);
    sync();
    if (!hasIO) return;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { e.target.classList.toggle('is-off', !e.isIntersecting); });
    }, { rootMargin: '120px 0px' });
    $$('[data-ambient]').forEach(function (el) { io.observe(el); });
  }

  /* =======================================================================
     THE LETTER: its parts appear one after another as they come into view
     (arch and Bismillah, title, message, date and venue, the names, the
     verse); with a mouse it lifts a little and a soft light follows the pointer.
     Nothing of this for print, reduced motion or without JavaScript.
     ======================================================================= */
  function initLetterMotion() {
    var letter = $('#letter');
    if (!letter || printMode) return;
    var parts = $$('[data-lr]', letter);
    if (parts.length && hasIO && !reducedMotion()) {
      letter.classList.add('lr-on');
      var next = 0;
      var show = function (el) {
        var now = performance.now(), at = Math.max(now, next);
        next = at + (el.classList.contains('letter__name') ? 320 : 170);
        setTimeout(function () { el.classList.add('is-in'); }, at - now);
      };
      var io = new IntersectionObserver(function (entries) {
        entries.filter(function (e) { return e.isIntersecting; })
          .map(function (e) { return e.target; })
          .sort(function (a, b) { return a.compareDocumentPosition(b) & 4 ? -1 : 1; })
          .forEach(function (el) { io.unobserve(el); show(el); });
      }, { threshold: 0.35, rootMargin: '0px 0px -4% 0px' });
      parts.forEach(function (el) { io.observe(el); });
    }
    initLetterHover(letter);
  }

  /* hover (desktop mouse only): the sheet lifts a little and a soft light follows the
     pointer beneath the text. No 3D rotation, so the text always stays perfectly crisp. */
  function initLetterHover(letter) {
    var fine = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)');
    if (!fine || !fine.matches) return;
    var glare = $('.letter__glare', letter);
    var raf = 0, gx = 0, gy = 0;
    var place = function () {
      raf = 0;
      if (glare) glare.style.transform = 'translate(' + Math.round(gx) + 'px,' + Math.round(gy) + 'px)';
    };
    letter.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse') return;
      var r = letter.getBoundingClientRect();
      gx = e.clientX - r.left; gy = e.clientY - r.top;
      letter.classList.add('is-hover');
      if (!raf) raf = requestAnimationFrame(place);
    });
    letter.addEventListener('pointerleave', function () { letter.classList.remove('is-hover'); });
  }

  /* =======================================================================
     PRINT SHEET (?print=letter): only the invitation letter, for the PDF
     that tools/render/render_assets.py makes for the Download button.
     ======================================================================= */
  function initLetterSheet() {
    var letter = $('#letter');
    if (!letter) return;
    var sheet = doc.createElement('div');
    sheet.className = 'print-sheet';
    sheet.appendChild(letter);
    doc.body.appendChild(sheet);
    letter.classList.add('is-in');
    window.__letterReady = true;
  }

  /* =======================================================================
     BOOT
     ======================================================================= */
  root.classList.add('app-ready');
  if (!printMode && eventOver()) {
    safe('texts', applyText);
    safe('thanks', function () { showThanks(false); });
    return;
  }
  safe('texts', applyText);
  if (printMode === 'letter') {
    safe('letter-sheet', initLetterSheet);
  } else {
    try {
      initCard();
    } catch (err) {
      if (window.console) console.error('[invitation] card:', err);
      root.classList.add('app-failed'); // CSS shows the card open
    }
  }
  safe('deep-link', initDeepLink);
  safe('reveal', initReveal);
  safe('ambient', initAmbient);
  safe('bunting', initBunting);
  safe('letter', initLetterMotion);
  safe('countdown', initCountdown);
  safe('event', initEvent);
  safe('venue', initVenue);
  safe('tabs', initTabs);
  safe('music', initMusic);
  safe('to-top', initToTop);

  // Read-only debug handle (no personal data beyond what the page shows).
  window.__invite = { model: M, card: function () { return card; } };
})();
