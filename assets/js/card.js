/* =============================================================================
   InviteCard — the 3D gatefold invitation (reusable component)
   -----------------------------------------------------------------------------
   InviteCard.mount({ el, stage, area, toggle, replay, skip, hint, status, t,
                      closable, focusAfter, ... })
   returns { open(), close(), replay(), skip(), refit(), state() }.
   • toggle: Open button (and Close too, unless closable: false — then the
     button is shown only while the card is shut, and the card stays open).
     It may be an invisible button laid over the card.
   • replay, skip: optional buttons. Skip is shown only while the doors move.
   • focusAfter: where keyboard focus goes when the focused control disappears.
   • A tap on the card opens it; a second tap while the doors move finishes the opening.
     While it waits, gold ripples spread from the seal; a touch presses the card in softly.
   • Closed, the card is shown a little larger (--zoom); it settles back to its
     fitted size as the doors open, so the open doors still fit the screen.

   States: closed → opening → open → closing → closed (data-state on el + stage).
   • First visit: the card fades in, the gold is lit, then the doors open by themselves.
   • Return visits: the card waits, closed, until it is tapped (or opened with the keyboard).
   • prefers-reduced-motion, deep links (#travel…) and Skip: the open card, at once.
   • Low-powered devices get shorter, simpler motion (class is-lite on <html>).
   The card and door angle are sized from the space available, so the swinging
   doors are never clipped on any screen (fit()).
   ============================================================================= */
(function (w, doc) {
  'use strict';

  var root = doc.documentElement;
  var RAD = Math.PI / 180;
  var SEEN_KEY = 'invite-card-seen';
  var CLOSE_MS = 1950;          // matches the closing transitions in card.css
  var AUTO_OPEN_AFTER = 1400;   // ms after the card appears (gold lights up first)

  function media(q) {
    return w.matchMedia ? w.matchMedia(q) : { matches: false };
  }
  var reduceMQ = media('(prefers-reduced-motion: reduce)');
  var fineMQ = media('(hover: hover) and (pointer: fine)');

  function storage() {
    try { var s = w.localStorage, k = '__c'; s.setItem(k, k); s.removeItem(k); return s; } catch (e) { return null; }
  }
  function seconds(v, d) {
    v = String(v || '').trim();
    var n = parseFloat(v);
    if (!isFinite(n)) return d;
    return /ms$/.test(v) ? n / 1000 : n;
  }
  function within(promise, ms) {
    return Promise.race([promise, new Promise(function (r) { setTimeout(r, ms); })]);
  }
  function reflow(el) { return el.offsetWidth; }

  /* ---------------------------------------------------------------- geometry
     The card is 1 wide and 1.4 tall, centred on the perspective origin; the
     perspective distance is k card widths. A door hinged at x = -0.5 swung by
     `deg` has its free edge at x = -0.5 + 0.5·cos, z = 0.5·sin (towards the
     viewer). The body is tilted by rotateX(tilt). Returns the projected
     half-extents in card widths (the right door mirrors the left). */
  function extentAt(deg, k, tilt) {
    var c = Math.cos(deg * RAD), s = Math.sin(deg * RAD);
    var ca = Math.cos(tilt * RAD), sa = Math.sin(tilt * RAD);
    var pts = [[-0.5, 0], [-0.5 + 0.5 * c, 0.5 * s]];
    var mx = 0.5, my = 0;
    for (var i = 0; i < pts.length; i++) {
      for (var j = -1; j <= 1; j += 2) {
        var x = pts[i][0], y = 0.7 * j, z = pts[i][1];
        var y2 = y * ca - z * sa, z2 = y * sa + z * ca;
        var f = k / (k - z2);
        mx = Math.max(mx, Math.abs(x) * f);
        my = Math.max(my, Math.abs(y2) * f);
      }
    }
    return { x: mx, y: my };
  }
  function sweepExtent(deg, k, tilt) {
    var e = { x: 0, y: 0 };
    for (var d = 0; d <= deg + 2.9; d += 3) {
      var r = extentAt(Math.min(d, deg), k, tilt);
      if (r.x > e.x) e.x = r.x;
      if (r.y > e.y) e.y = r.y;
    }
    return e;
  }

  /* Largest card that keeps the opening doors inside W×H, preferring a wide
     opening angle when that costs little size (desktop ≈158°).
     Phones are too narrow for that: there the doors still open wide (132°), and their
     outer edges may run off the sides of the screen (the stage clips them), so the
     middle panel stays large. About half of each open door stays on screen (`show`). */
  function computeFit(W, H, opt) {
    opt = opt || {};
    var phone = W < 560 && !opt.finalOnly;
    var k = opt.k || (phone ? 3.4 : 3);
    var margin = opt.margin || 1.05;
    var maxCw = opt.maxCw || 640;
    var minCw = opt.minCw || 228;
    var tiltClosed = 5, tiltOpen = 1.5;
    var show = phone ? 0.42 : 1, marginX = phone ? 1.02 : margin;
    // doors may brush the margins mid-swing, but never beyond the room above the card (opt.room)
    var slack = opt.finalOnly ? 0 : Math.min(44, H * 0.08, opt.room != null ? opt.room : 44);
    var list = [];
    for (var deg = phone ? 132 : 158; deg >= 90; deg -= 2) {
      var fin = extentAt(deg, k, tiltOpen);
      var sw = opt.finalOnly ? fin : sweepExtent(deg, k, tiltClosed);
      var ex = 0.5 + (Math.max(sw.x, fin.x) - 0.5) * show;   // the share of the doors that must be seen
      var cwW = W / (2 * ex * marginX);
      var cwH = Math.min((H + 2 * slack) / (2 * sw.y * margin), H / (2 * fin.y * margin));
      list.push({ deg: deg, k: k, fin: fin, cw: Math.min(cwW, cwH, maxCw) });
    }
    var best = 0;
    list.forEach(function (c) { if (c.cw > best) best = c.cw; });
    var keep = opt.keep || (phone ? 0.01 : 0.86);   // phones: always the wide angle
    var pick = list[list.length - 1];
    for (var i = 0; i < list.length; i++) {
      if (list[i].cw >= best * keep) { pick = list[i]; break; }
    }
    pick.cw = Math.max(minCw, pick.cw);
    // closed, the card may be shown larger (up to zoomMax) as long as the closed card fits
    var shut = extentAt(0, k, tiltClosed);
    var zoomMax = opt.zoomMax != null ? opt.zoomMax : 1.08;
    pick.zoom = Math.max(1, Math.min(zoomMax,
      W / (2 * shut.x * pick.cw * margin), H / (2 * shut.y * pick.cw * margin)));
    return pick;
  }

  /* ---------------------------------------------------------------- performance */
  function lowEndDevice() {
    var n = navigator, c = n.connection || {};
    if (c.saveData) return true;
    if (n.deviceMemory && n.deviceMemory <= 2) return true;
    if (n.hardwareConcurrency && n.hardwareConcurrency <= 2) return true;
    return false;
  }
  /* Median frame time over ~0.7 s of the intro; calls back with true when the
     device is struggling (< ~40 fps). Ignored if the tab is hidden meanwhile. */
  function probeFrames(cb) {
    if (!w.requestAnimationFrame) return;
    var last = 0, n = 0, deltas = [], startedHidden = doc.hidden;
    function frame(t) {
      if (doc.hidden || startedHidden) return;
      if (last && ++n > 6) deltas.push(t - last);   // skip the first frames after load
      last = t;
      if (deltas.length < 40) { requestAnimationFrame(frame); return; }
      deltas.sort(function (a, b) { return a - b; });
      cb(deltas[deltas.length >> 1] > 28);
    }
    requestAnimationFrame(frame);
  }

  /* ---------------------------------------------------------------- component */
  function mount(o) {
    var el = o.el;
    if (!el) throw new Error('InviteCard: missing element');
    var stage = o.stage || el.parentNode;
    var area = o.area || el.parentNode;
    var toggle = o.toggle, replayBtn = o.replay, skipBtn = o.skip, hint = o.hint, statusEl = o.status;
    var closable = o.closable !== false;
    var t = o.t || function (k) { return k; };
    var print = o.print || null;
    var store = storage();
    var state = 'closed';
    var timers = [], introTimers = [];
    var shown = false;
    var openedAt = 0;
    var current = null;

    function reduced() { return !!reduceMQ.matches; }
    function later(list, fn, ms) { list.push(setTimeout(fn, ms)); }
    function clear(list) { while (list.length) clearTimeout(list.pop()); }
    function cssSeconds(name, d) { return seconds(getComputedStyle(el).getPropertyValue(name), d); }
    function openMs() {
      var dc = cssSeconds('--d-content', 1.2), step = cssSeconds('--rv-step', 0.28);
      var dd = cssSeconds('--d-door', 0.5), td = cssSeconds('--t-door', 2.3);
      var last = 0;   // the last beat of the text reveal (each item's --rv)
      [].forEach.call(el.querySelectorAll('.rv'), function (r) {
        last = Math.max(last, parseFloat(r.style.getPropertyValue('--rv')) || 0);
      });
      return Math.round(1000 * Math.max(dc + last * step + 1.2, dd + td + 0.1));
    }

    /* jump to a state with every transition switched off for one frame */
    function instant(fn) {
      el.classList.add('is-instant');
      fn();
      reflow(el);
      requestAnimationFrame(function () { el.classList.remove('is-instant'); });
    }
    function lightStage(on) { if (stage) stage.classList.toggle('is-lit', on); }

    /* ---------- fit ---------- */
    function apply(res) {
      var s = el.style;
      s.setProperty('--cw', res.cw.toFixed(1) + 'px');
      s.setProperty('--zoom', (res.zoom || 1).toFixed(3));
      s.setProperty('--persp', (res.cw * res.k).toFixed(1) + 'px');
      s.setProperty('--open', res.deg + 'deg');
      s.setProperty('--in-shade', (0.05 + 0.25 * (1 - Math.cos((180 - res.deg) * RAD))).toFixed(3));
      s.setProperty('--hinge', Math.max(0.2, Math.min(0.6, 0.2 + 0.4 * (1 - (res.deg - 90) / 90))).toFixed(3));
      s.setProperty('--spread', Math.max(1.05, res.fin.x * 1.85).toFixed(3));
      current = res;
    }
    function refit() {
      var r = area.getBoundingClientRect();
      if (!r.width || !r.height) return;
      apply(computeFit(r.width, r.height, print === 'og'
        ? { finalOnly: true, maxCw: 2000, margin: 1.12, keep: 1, k: 3.2, zoomMax: 1 }
        : { room: Math.max(0, area.offsetTop - 4) }));   // space between the stage top and the card area
      /* the empty space between the card and the bottom of its area, closed (shown
         larger by --zoom) and open (on phones the hint and the Download button are
         lifted by this much, to sit just under the card) */
      if (stage) {
        var ch = current.cw * 1.4;
        stage.style.setProperty('--card-gap', Math.max(0, (r.height - ch * (current.zoom || 1)) / 2).toFixed(1) + 'px');
        stage.style.setProperty('--card-gap-open', Math.max(0, (r.height - ch) / 2).toFixed(1) + 'px');
      }
    }
    var fitQueued = false;
    function queueFit() {
      if (fitQueued) return;
      fitQueued = true;
      requestAnimationFrame(function () { fitQueued = false; refit(); });
    }

    /* ---------- controls ---------- */
    function setToggle(kind) {
      if (!toggle) return;
      var use = toggle.querySelector('use');
      var label = toggle.querySelector('[data-i18n]');
      var key = kind === 'open' ? 'card.open' : 'card.close';
      if (use) use.setAttribute('href', kind === 'open' ? '#i-open' : '#i-shut');
      if (label && label.getAttribute('data-i18n') !== key) {
        label.setAttribute('data-i18n', key);
        label.textContent = t(key);
      }
      if (toggle.classList.contains('ctl')) toggle.classList.toggle('ctl--main', kind === 'open');
    }
    function syncControls() {
      var animating = state === 'opening' || state === 'closing';
      var focused = doc.activeElement;
      if (toggle) {
        setToggle(closable && (state === 'open' || state === 'opening') ? 'close' : 'open');
        toggle.hidden = !closable && state !== 'closed';
      }
      if (replayBtn) replayBtn.hidden = state !== 'open' || reduced();
      if (skipBtn) skipBtn.hidden = !animating;
      // the focused control just disappeared: keep keyboard users on a visible one
      if (focused && focused.hidden && (focused === toggle || focused === skipBtn || focused === replayBtn)) {
        var next = [skipBtn, toggle, o.focusAfter].filter(function (b) { return b && !b.hidden; })[0];
        if (next) { try { next.focus({ preventScroll: true }); } catch (e) { /* old browsers */ } }
      }
    }
    function setState(s, announce) {
      state = s;
      el.setAttribute('data-state', s);
      if (stage) stage.setAttribute('data-state', s);
      syncControls();
      if (announce && statusEl) statusEl.textContent = t(s === 'open' ? 'card.opened' : 'card.closed');
      if (o.onState) { try { o.onState(s); } catch (e) { /* never break the card */ } }
    }

    /* ---------- intro: the card appears and its gold catches the light ---------- */
    function show(now) {
      if (shown) return;
      shown = true;
      clear(introTimers);
      if (now || reduced()) {
        instant(function () { el.classList.add('is-shown', 'is-lit'); });
        lightStage(true);
        return;
      }
      el.classList.add('is-shown', 'is-intro');
      later(introTimers, function () { el.classList.add('is-lit'); lightStage(true); }, 260);
      later(introTimers, function () { el.classList.remove('is-intro'); }, 2900);
      if (!root.classList.contains('is-lite')) {
        probeFrames(function (slow) { if (slow) root.classList.add('is-lite'); });
      }
    }

    /* ---------- open / close ---------- */
    function markSeen() { if (store && !print) { try { store.setItem(SEEN_KEY, '1'); } catch (e) { /* private mode */ } } }

    function finishOpen(silent) {
      clear(timers); clear(introTimers);
      instant(function () {
        el.classList.add('is-shown', 'is-lit', 'is-open');
        el.classList.remove('is-opening', 'is-intro', 'is-leaving');
      });
      shown = true;
      lightStage(true);
      setState('open', !silent);
    }
    function finishClose() {
      clear(timers);
      instant(function () { el.classList.remove('is-open', 'is-opening', 'is-leaving'); });
      setState('closed', true);
    }
    function open(opt) {
      opt = opt || {};
      markSeen();
      if (opt.instant || reduced()) { finishOpen(opt.silent); return; }
      if (state === 'open' || state === 'opening') return;
      clear(timers);
      openedAt = Date.now();
      if (!shown) show(false);
      el.classList.remove('is-opening');
      reflow(el);
      el.classList.add('is-lit', 'is-open', 'is-opening');
      lightStage(true);
      setState('opening');
      later(timers, function () {
        el.classList.remove('is-opening', 'is-intro');
        setState('open', true);
      }, openMs());
    }
    function close(opt) {
      opt = opt || {};
      if (opt.instant || reduced()) { finishClose(); return; }
      if (state === 'closed' || state === 'closing') return;
      clear(timers);
      el.classList.remove('is-open', 'is-opening');
      setState('closing');
      later(timers, function () { setState('closed', true); }, CLOSE_MS);
    }
    function skip() {
      if (state === 'opening') finishOpen();
      else if (state === 'closing') finishClose();
    }
    /* Replay: the card steps back, closes out of sight, and the whole opening runs again. */
    function replay() {
      if (reduced()) { finishOpen(); return; }
      clear(timers); clear(introTimers);
      el.classList.add('is-leaving');
      setState('closing');
      later(timers, function () {
        instant(function () { el.classList.remove('is-open', 'is-opening', 'is-shown', 'is-lit', 'is-intro', 'is-leaving'); });
        lightStage(false);
        shown = false;
        requestAnimationFrame(function () { begin(true); });
      }, 380);
    }
    function begin(autoOpen) {
      show(false);
      setState('closed');
      if (autoOpen) later(timers, function () { open(); }, AUTO_OPEN_AFTER);
    }

    /* ---------- wiring ---------- */
    if (toggle) toggle.addEventListener('click', function () {
      if (closable && (state === 'open' || state === 'opening')) close(); else open();
    });
    if (replayBtn) replayBtn.addEventListener('click', replay);
    if (skipBtn) skipBtn.addEventListener('click', skip);
    el.addEventListener('click', function (e) {
      if (toggle && toggle.contains(e.target)) return;          // the toggle handles its own clicks
      if (state === 'closed' && shown) open();
      else if (state === 'opening' && Date.now() - openedAt > 700) skip();   // not on a double tap
    });
    doc.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && (state === 'opening' || state === 'closing')) skip();
    });
    /* a soft press while a finger or the mouse is down on the closed card */
    var unpress = function () { el.classList.remove('is-pressed'); };
    el.addEventListener('pointerdown', function (e) {
      if (state === 'closed' && shown && (e.button === 0 || e.pointerType !== 'mouse')) el.classList.add('is-pressed');
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (n) { el.addEventListener(n, unpress); });
    if (hint) {
      hint.hidden = false;
      /* on phones the hint is a pill under the card: a tap on it opens the card too */
      hint.addEventListener('click', function () { if (state === 'closed' && shown) open(); });
    }

    if ('ResizeObserver' in w) new ResizeObserver(queueFit).observe(area);
    else w.addEventListener('resize', queueFit);

    /* gentle parallax with the mouse (desktop only, never on low-powered devices) */
    if (stage && fineMQ.matches && !print) {
      var px = 0, py = 0, raf = 0;
      var push = function () {
        raf = 0;
        el.style.setProperty('--px', px + 'deg');
        el.style.setProperty('--py', py + 'deg');
      };
      stage.addEventListener('pointermove', function (e) {
        if (e.pointerType !== 'mouse' || reduced() || root.classList.contains('is-lite')) return;
        var r = stage.getBoundingClientRect();
        var nx = (e.clientX - r.left) / r.width * 2 - 1;
        var ny = (e.clientY - r.top) / r.height * 2 - 1;
        px = +(ny * -2.5).toFixed(2);
        py = +(nx * 3).toFixed(2);
        if (!raf) raf = requestAnimationFrame(push);
      });
      stage.addEventListener('pointerleave', function () { px = 0; py = 0; if (!raf) raf = requestAnimationFrame(push); });
    }

    if (lowEndDevice()) root.classList.add('is-lite');
    refit();

    /* wait (briefly) for the artwork and fonts so the first frame is complete */
    function assetsReady() {
      var imgs = Array.prototype.slice.call(el.querySelectorAll('.door__art, .door__foil, .invite__art'));
      var jobs = imgs.map(function (img) {
        return img.decode ? img.decode().catch(function () { /* still show the card */ }) : Promise.resolve();
      });
      if (doc.fonts && doc.fonts.ready) jobs.push(within(doc.fonts.ready, 1800));
      return within(Promise.all(jobs), print ? 8000 : 2600);
    }

    var firstVisit = !(store && store.getItem(SEEN_KEY));
    var startOpen = print || o.instant || reduced();
    if (startOpen) { finishOpen(true); }
    else { setState('closed'); }

    var go = function () {
      if (print) {
        refit();
        requestAnimationFrame(function () { requestAnimationFrame(function () { w.__cardReady = true; }); });
        return;
      }
      if (startOpen) return;
      begin(firstVisit && o.autoOpen !== false);
    };
    if (w.Promise) assetsReady().then(go, go); else go();

    return {
      open: open,
      close: close,
      replay: replay,
      skip: skip,
      refit: refit,
      state: function () { return state; },
      fit: function () { return current; },
      sync: syncControls,
    };
  }

  w.InviteCard = { mount: mount, computeFit: computeFit, extentAt: extentAt };
})(window, document);
