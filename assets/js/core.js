/* =============================================================================
   CORE — pure helpers shared by the browser (main.js) and tools/prerender.mjs.
   No DOM access here. Everything is derived from WEDDING_CONFIG.
   ============================================================================= */
(function (global) {
  'use strict';

  var BN_DIGITS = '০১২৩৪৫৬৭৮৯';
  var MONTHS = {
    bn: ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'],
    en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  };
  var WEEKDAYS = {
    bn: ['রবিবার', 'সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার', 'শুক্রবার', 'শনিবার'],
    en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  };
  var WEEKDAYS_MIN = {
    bn: ['র', 'সো', 'ম', 'বু', 'বৃ', 'শু', 'শ'],
    en: ['S', 'M', 'T', 'W', 'T', 'F', 'S'],
  };
  /* Bangla calendar (Bangladesh revised calendar, 2019) */
  var BANGLA_MONTHS = {
    bn: ['বৈশাখ', 'জ্যৈষ্ঠ', 'আষাঢ়', 'শ্রাবণ', 'ভাদ্র', 'আশ্বিন', 'কার্তিক', 'অগ্রহায়ণ', 'পৌষ', 'মাঘ', 'ফাল্গুন', 'চৈত্র'],
    en: ['Boishakh', 'Joishtho', 'Asharh', 'Shrabon', 'Bhadro', 'Ashwin', 'Kartik', 'Ogrohayon', 'Poush', 'Magh', 'Falgun', 'Choitro'],
  };
  var DAY = 86400000;

  /* ---------- small utilities ---------- */
  function digits(value, lang) {
    var s = String(value);
    return lang === 'bn' ? s.replace(/[0-9]/g, function (d) { return BN_DIGITS[+d]; }) : s;
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function pick(obj, lang) {
    if (obj == null) return '';
    if (typeof obj === 'string' || typeof obj === 'number') return String(obj);
    if (obj[lang] != null && obj[lang] !== '') return String(obj[lang]);
    return String(obj.bn || obj.en || '');
  }
  function isInt(n) { return typeof n === 'number' && isFinite(n) && Math.floor(n) === n; }
  function isTime(s) { return typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s); }
  function isLeap(y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }
  function daysInMonth(y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); }
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function fill(str, vars) {
    return String(str).replace(/\{(\w+)\}/g, function (m, k) {
      return vars && vars[k] != null ? vars[k] : '';
    });
  }
  function t(dict, lang, key, vars) {
    var table = (dict && dict[lang]) || {};
    var str = table[key];
    if (str == null) str = ((dict && dict.bn) || {})[key];
    if (str == null) str = ((dict && dict.en) || {})[key];
    if (str == null) return '';
    return fill(str, vars);
  }
  function parseOffset(o) {
    var m = /^([+-])(\d{2}):(\d{2})$/.exec(o || '');
    if (!m) return 360; // Asia/Dhaka, UTC+06:00 (no DST)
    var mins = (+m[2]) * 60 + (+m[3]);
    return m[1] === '-' ? -mins : mins;
  }

  /* ---------- model: everything derived from the config ---------- */
  function buildModel(cfg) {
    cfg = cfg || {};
    var ev = cfg.event || {};
    var d = ev.date || {};
    var day = d.day == null ? NaN : Number(d.day);
    var month = d.month == null ? NaN : Number(d.month);
    var year = d.year == null || d.year === '' ? null : Number(d.year);
    var warnings = [];

    var hasDayMonth = isInt(day) && isInt(month) && month >= 1 && month <= 12 &&
      day >= 1 && day <= daysInMonth(2000, month); // 2000 is a leap year → allows 29 Feb
    if (!hasDayMonth) warnings.push('event.date day/month is missing or invalid');

    var hasYear = hasDayMonth && isInt(year) && year >= 2000 && year <= 2100 && day <= daysInMonth(year, month);
    if (year != null && !hasYear) warnings.push('event.date.year is invalid — treated as unconfirmed');

    var offMin = parseOffset(ev.utcOffset);
    function at(hhmm) {
      var p = hhmm.split(':');
      return Date.UTC(year, month - 1, day, +p[0], +p[1]) - offMin * 60000;
    }

    var hasTime = hasYear && isTime(ev.startTime);
    if (ev.startTime != null && ev.startTime !== '' && !isTime(ev.startTime)) warnings.push('event.startTime must be "HH:MM"');
    var start = hasTime ? at(ev.startTime) : null;
    var hasEnd = hasTime && isTime(ev.endTime);
    var end = hasEnd ? at(ev.endTime) : null;
    if (hasEnd && end <= start) end += DAY; // finishes after midnight
    var dayStart = hasYear ? at('00:00') : null;

    var couple = cfg.couple || {};
    var partners = (couple.partners || []).slice(0, 2);
    while (partners.length < 2) partners.push({});
    var roleOk = function (r) { return r === 'bride' || r === 'groom'; };
    var rolesConfirmed = couple.rolesConfirmed === true && roleOk(partners[0].role) && roleOk(partners[1].role);

    var map = ((cfg.venue || {}).map) || {};
    var coords = map.coordinates;
    var hasCoords = !!(coords && typeof coords.lat === 'number' && typeof coords.lng === 'number' &&
      isFinite(coords.lat) && isFinite(coords.lng) && Math.abs(coords.lat) <= 90 && Math.abs(coords.lng) <= 180 &&
      !(coords.lat === 0 && coords.lng === 0));
    if (coords && !hasCoords) warnings.push('venue.map.coordinates must be { lat: number, lng: number } — ignored');
    var gmUrl = String(map.googleMapsUrl || '').trim();
    var hasMapUrl = /^https:\/\/(www\.google\.[a-z.]+\/maps|maps\.google\.[a-z.]+|maps\.app\.goo\.gl|goo\.gl\/maps)\//.test(gmUrl);
    if (gmUrl && !hasMapUrl) warnings.push('venue.map.googleMapsUrl is not a Google Maps link — ignored');

    var music = cfg.music || {};
    var musicOn = music.enabled === true && typeof music.src === 'string' && music.src.length > 0;

    return {
      cfg: cfg, day: day, month: month, year: hasYear ? year : null,
      hasDayMonth: hasDayMonth, hasYear: hasYear, hasTime: hasTime, hasEnd: hasEnd,
      start: start, end: end, dayStart: dayStart, dayEnd: hasYear ? dayStart + DAY : null,
      offMin: offMin,
      weekday: hasYear ? new Date(Date.UTC(year, month - 1, day)).getUTCDay() : null,
      partners: partners, rolesConfirmed: rolesConfirmed,
      hasCoords: hasCoords, hasMapUrl: hasMapUrl, mapUrl: hasMapUrl ? gmUrl : '',
      mapExact: hasCoords || hasMapUrl || !!map.placeId,
      musicOn: musicOn,
      features: cfg.features || {},
      warnings: warnings,
    };
  }

  /* ---------- formatting ---------- */
  function fmtTime(hhmm, lang) {
    if (!isTime(hhmm)) return '';
    var h = +hhmm.slice(0, 2), mi = +hhmm.slice(3), h12 = h % 12 || 12;
    if (lang === 'bn') {
      var part = h < 4 ? 'রাত' : h < 6 ? 'ভোর' : h < 12 ? 'সকাল' : h < 15 ? 'দুপুর' : h < 18 ? 'বিকেল' : h < 20 ? 'সন্ধ্যা' : 'রাত';
      return part + ' ' + digits(h12, 'bn') + (mi ? ':' + digits(pad2(mi), 'bn') : 'টা');
    }
    return h12 + ':' + pad2(mi) + ' ' + (h < 12 ? 'AM' : 'PM');
  }

  /* Bangla calendar date for the event (revised Bangladesh calendar). Without a
     year, only dates whose Bangla equivalent does not depend on leap years
     (14 Apr – 13 Feb) are returned. */
  function banglaDate(m) {
    if (!m.hasDayMonth) return null;
    var mmdd = m.month * 100 + m.day;
    if (!m.hasYear && mmdd >= 214 && mmdd <= 413) return null;
    var ref = m.hasYear ? m.year : 2001;
    var t0 = Date.UTC(ref, m.month - 1, m.day);
    var startYear = t0 < Date.UTC(ref, 3, 14) ? ref - 1 : ref;
    var days = Math.round((t0 - Date.UTC(startYear, 3, 14)) / DAY);
    var lens = [31, 31, 31, 31, 31, 31, 30, 30, 30, 30, isLeap(startYear + 1) ? 30 : 29, 30];
    var i = 0;
    while (i < 11 && days >= lens[i]) { days -= lens[i]; i++; }
    return { day: days + 1, month: i, year: m.hasYear ? startYear - 593 : null };
  }

  function fmtBanglaDate(m, lang) {
    var b = banglaDate(m);
    if (!b) return '';
    if (lang === 'bn') return digits(b.day, 'bn') + ' ' + BANGLA_MONTHS.bn[b.month] + (b.year ? ' ' + digits(b.year, 'bn') + ' বঙ্গাব্দ' : '');
    return b.day + ' ' + BANGLA_MONTHS.en[b.month] + (b.year ? ' ' + b.year : '') + ' (Bengali calendar)';
  }

  function fmtDayMonthYear(d, lang) {
    if (!d || !isInt(+d.day) || !isInt(+d.month) || d.month < 1 || d.month > 12) return '';
    var s = digits(+d.day, lang) + ' ' + MONTHS[lang][d.month - 1];
    if (isInt(+d.year) && d.year) s += ' ' + digits(+d.year, lang);
    return s;
  }

  /* All template variables for one language. */
  function vars(m, lang, dict) {
    var cfg = m.cfg, ev = cfg.event || {}, venue = cfg.venue || {}, a = venue.address || {};
    var p1 = m.partners[0], p2 = m.partners[1];
    var v = {};
    v.name1 = pick(p1.shortName, lang); v.name2 = pick(p2.shortName, lang);
    v.full1 = pick(p1.fullName, lang) || v.name1; v.full2 = pick(p2.fullName, lang) || v.name2;
    v.init1 = pick(p1.initial, lang) || v.name1.charAt(0); v.init2 = pick(p2.initial, lang) || v.name2.charAt(0);
    v.role1 = m.rolesConfirmed ? t(dict, lang, 'role.' + p1.role) : '';
    v.role2 = m.rolesConfirmed ? t(dict, lang, 'role.' + p2.role) : '';
    v.title = pick(ev.title, lang);

    v.day = m.hasDayMonth ? digits(m.day, lang) : '';
    v.monthName = m.hasDayMonth ? MONTHS[lang][m.month - 1] : '';
    v.year = m.hasYear ? digits(m.year, lang) : '';
    v.weekday = m.hasYear ? WEEKDAYS[lang][m.weekday] : '';
    v.dateShort = m.hasDayMonth ? v.day + ' ' + v.monthName : '';
    v.dateLong = v.dateShort + (v.year ? ' ' + v.year : '');
    v.dateFull = v.weekday ? (lang === 'bn' ? v.dateLong + ', ' + v.weekday : v.weekday + ', ' + v.dateLong) : v.dateLong;
    v.time = m.hasTime ? fmtTime(ev.startTime, lang) : '';
    v.timeRange = v.time ? v.time + (m.hasEnd ? ' – ' + fmtTime(ev.endTime, lang) : '') : '';
    v.bnDate = m.features.banglaCalendar === false ? '' : fmtBanglaDate(m, lang);

    var sep = ', ';
    var parts = function (keys) {
      return keys.map(function (k) { return pick(a[k], lang); }).filter(Boolean).join(sep);
    };
    v.venue = pick(venue.name, lang);
    v.village = pick(a.village, lang);
    v.place = parts(['village', 'upazila', 'district']);
    v.addrLine1 = parts(['village', 'area']);
    v.addrLine2 = parts(['upazila', 'district']);
    v.country = pick(a.country, lang);
    v.address = parts(['village', 'area', 'upazila', 'district', 'country']);
    return v;
  }

  /* Boolean switches used by data-requires="…" in the HTML. */
  function flags(m, v) {
    return {
      year: m.hasYear, time: m.hasTime, roles: m.rolesConfirmed,
      verse: m.features.quranVerse !== false,
      bnDate: !!(v && v.bnDate),
      music: m.musicOn,
      schedule: m.hasDayMonth && ((m.cfg.event || {}).schedule || []).length > 0,
      unverifiedPin: !m.mapExact,
      bus: (((m.cfg.travel || {}).busOperators) || []).length > 0,
    };
  }
  function requires(expr, F) {
    return String(expr).split(',').every(function (k) {
      k = k.trim();
      var neg = k.charAt(0) === '!';
      var val = !!F[neg ? k.slice(1) : k];
      return neg ? !val : val;
    });
  }

  /* ---------- maps ---------- */
  /* Venue links. Map: the shared Google Maps link → exact coordinates → address
     search (+ optional place ID). Directions: coordinates → address search.
     Uses the documented Maps URLs API. */
  function mapUrls(m) {
    var map = ((m.cfg.venue || {}).map) || {};
    var q = m.hasCoords ? map.coordinates.lat + ',' + map.coordinates.lng : (map.query || '');
    var pid = map.placeId ? String(map.placeId) : '';
    var search = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q) +
      (pid ? '&query_place_id=' + encodeURIComponent(pid) : '');
    return {
      search: m.hasMapUrl ? m.mapUrl : search,
      directions: 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(q) +
        (pid ? '&destination_place_id=' + encodeURIComponent(pid) : ''),
    };
  }
  /* Map search for a place named in the travel guide (config travel.places). */
  function placeUrl(cfg, key) {
    var q = (((cfg.travel || {}).places) || {})[key];
    return q ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q) : '';
  }

  /* ---------- downloadable card ---------- */
  /* File names of the pre-rendered card (tools/render/render_assets.py writes them). */
  function slug(m) {
    var n1 = pick(m.partners[0].shortName, 'en'), n2 = pick(m.partners[1].shortName, 'en');
    return (n1 + '-' + n2).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '') || 'wedding';
  }
  function downloadUrl(m, kind) {
    return 'assets/downloads/' + slug(m) + '-invitation.' + (kind === 'pdf' ? 'pdf' : kind === 'jpg' ? 'jpg' : 'png');
  }

  /* ---------- calendar ---------- */
  function stampUTC(ms) { return new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''); }
  function ymd(ms) { var d = new Date(ms); return d.getUTCFullYear() + pad2(d.getUTCMonth() + 1) + pad2(d.getUTCDate()); }

  function calendarEvent(m, lang, dict, v) {
    if (!m.hasYear) return null;
    var site = ((m.cfg.site || {}).url || '').trim();
    var dateUTC = Date.UTC(m.year, m.month - 1, m.day);
    return {
      allDay: !m.hasTime,
      start: m.hasTime ? m.start : dateUTC,
      end: m.hasTime ? (m.hasEnd ? m.end : null) : dateUTC + DAY,
      title: v.title + ' — ' + v.name1 + (lang === 'bn' ? ' ও ' : ' & ') + v.name2,
      details: t(dict, lang, 'ev.calDetails', v) +
        (site ? '\n' + site : ''),
      location: [v.venue, v.address].filter(Boolean).join(', '),
      url: site,
      uid: 'reception-' + m.year + pad2(m.month) + pad2(m.day) + '@' + (site.replace(/^https?:\/\//, '').replace(/[\/?#].*$/, '') || 'wedding-invitation.local'),
    };
  }

  function googleCalendarUrl(c) {
    if (!c) return '';
    var dates = c.allDay ? ymd(c.start) + '/' + ymd(c.end) : stampUTC(c.start) + '/' + stampUTC(c.end || c.start);
    return 'https://calendar.google.com/calendar/render?action=TEMPLATE' +
      '&text=' + encodeURIComponent(c.title) +
      '&dates=' + dates +
      '&details=' + encodeURIComponent(c.details) +
      '&location=' + encodeURIComponent(c.location) +
      '&ctz=' + encodeURIComponent('Asia/Dhaka');
  }

  /* ---------- markup builders ---------- */
  function busHTML(cfg) {
    var ops = ((cfg.travel || {}).busOperators) || [];
    return ops.filter(Boolean).map(function (o) {
      return '<li class="bus-op"><svg class="icon" aria-hidden="true" focusable="false"><use href="#i-bus"/></svg><span lang="en">' + esc(o) + '</span></li>';
    }).join('');
  }

  function scheduleHTML(m, lang) {
    var items = ((m.cfg.event || {}).schedule) || [];
    return items.filter(function (s) { return s && isTime(s.time) && pick(s.title, lang); }).map(function (s) {
      return '<li class="schedule__item"><span class="schedule__time">' + esc(fmtTime(s.time, lang)) +
        '</span><span class="schedule__title">' + esc(pick(s.title, lang)) + '</span></li>';
    }).join('');
  }

  function monthGridHTML(m, lang) {
    if (!m.hasYear) return '';
    var first = new Date(Date.UTC(m.year, m.month - 1, 1)).getUTCDay();
    var n = daysInMonth(m.year, m.month);
    var cells = WEEKDAYS_MIN[lang].map(function (w) { return '<span class="month-cal__wd" aria-hidden="true">' + w + '</span>'; }).join('');
    for (var b = 0; b < first; b++) cells += '<span class="month-cal__blank" aria-hidden="true"></span>';
    for (var d = 1; d <= n; d++) {
      cells += d === m.day
        ? '<span class="month-cal__day is-event" aria-current="date">' + digits(d, lang) + '</span>'
        : '<span class="month-cal__day" aria-hidden="true">' + digits(d, lang) + '</span>';
    }
    return cells;
  }

  global.INVITE_CORE = {
    DAY: DAY, MONTHS: MONTHS, WEEKDAYS: WEEKDAYS,
    digits: digits, pad2: pad2, pick: pick, esc: esc, fill: fill, t: t,
    isTime: isTime, buildModel: buildModel, vars: vars, flags: flags, requires: requires,
    fmtTime: fmtTime, banglaDate: banglaDate, fmtBanglaDate: fmtBanglaDate,
    mapUrls: mapUrls, placeUrl: placeUrl,
    calendarEvent: calendarEvent, googleCalendarUrl: googleCalendarUrl,
    busHTML: busHTML, scheduleHTML: scheduleHTML, monthGridHTML: monthGridHTML,
    downloadUrl: downloadUrl, slug: slug,
  };
})(typeof window !== 'undefined' ? window : globalThis);
