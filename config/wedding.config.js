/* =============================================================================
   WEDDING CONFIGURATION — Md. Anik Khan & Mst. Israt Jahan Nila
   -----------------------------------------------------------------------------
   This is the ONLY file you need to edit for event details.

   RULES
   • `null` or '' means "not set". Details that are not set are never
     invented: the page simply leaves them out.
   • Dates/times are Bangladesh local time (Asia/Dhaka, UTC+06:00).
     Times use 24-hour "HH:MM" strings, e.g. '12:30' or '19:00'.
   • The site is in Bangla only: the `bn` values are shown. Where a `bn`
     value is empty, the `en` value is used instead — that is how the names
     appear exactly as supplied (in Latin script).

   AFTER EDITING
   • The live page reads this file directly — just refresh the browser.
   • Before publishing, run:   node tools/prerender.mjs
     It copies these values into index.html (no-JavaScript fallback, page
     title, WhatsApp/Facebook link previews).
   • If you change a detail printed on the card (names, date, time, venue),
     also re-make the downloadable card and share image:
                               python tools/render/render_assets.py
   ============================================================================= */

window.WEDDING_CONFIG = {

  /* ---------------------------------------------------------------------------
     COUPLE — groom first, bride second (the order used on the site).
     Names are shown exactly as supplied. To show them in Bangla script, fill
     the `bn` values (for example 'মোঃ অনিক খান', 'অনিক', 'অ'). Empty `bn`
     values fall back to the Latin spelling in `en`.
     --------------------------------------------------------------------------- */
  couple: {
    rolesConfirmed: true,
    partners: [
      {
        role: 'groom',
        fullName:  { en: 'Md. Anik Khan', bn: '' },
        shortName: { en: 'Anik',          bn: '' },
        initial:   { en: 'A',             bn: '' },
      },
      {
        role: 'bride',
        fullName:  { en: 'Mst. Israt Jahan Nila', bn: '' },
        shortName: { en: 'Nila',                  bn: '' },
        initial:   { en: 'N',                     bn: '' },
      },
    ],
  },

  /* ---------------------------------------------------------------------------
     EVENT
     startTime: null → an all-day event: no time is shown anywhere, the countdown
       runs to the START of the day (00:00 on 18 December, Bangladesh time) and
       Google Calendar gets an all-day (date-only) entry.
     startTime: 'HH:MM' → the time is shown everywhere, the countdown runs to
       that time and the calendar entry gets the exact time.
     endTime is optional.
     --------------------------------------------------------------------------- */
  event: {
    title: { en: 'Wedding Reception', bn: 'বিবাহোত্তর সংবর্ধনা' },
    date: {
      day: 18,
      month: 12,      // December
      year: 2026,
    },
    startTime: null,  // e.g. '12:30' — not decided yet
    endTime: null,    // e.g. '17:00' — optional
    timeZone: 'Asia/Dhaka',
    utcOffset: '+06:00',

    /* Optional programme for the day. Leave empty to hide it.
       Example item:
       { time: '13:00', title: { en: 'Lunch is served', bn: 'মধ্যাহ্নভোজ' } } */
    schedule: [],
  },

  /* ---------------------------------------------------------------------------
     VENUE
     The map buttons use a Google Maps *search* for `map.query` (it omits
     "My Village Home" because Google would look for a business of that name),
     and the page says the pin is an area search, not the house itself.
     For the exact spot, fill ONE of these (coordinates are best, because
     they also give exact turn-by-turn directions):
       • coordinates: { lat: 24.1234, lng: 89.1234 } — long-press the house on
         Google Maps and copy the two numbers it shows
       • googleMapsUrl: a link copied from Google Maps → Share,
         e.g. 'https://maps.app.goo.gl/…' ("Open in Google Maps" opens it;
         without coordinates, "Get Directions" still searches the address)
     With both, the map button opens the shared link and directions use the coordinates.
       • placeId: a Google Maps place ID
     Once one is filled, the "not the exact house" note disappears.
     --------------------------------------------------------------------------- */
  venue: {
    name: { en: 'My Village Home', bn: 'নিজ গ্রামের বাড়ি' },
    address: {
      village:  { en: 'Marmi',      bn: 'মারমি' },
      area:     { en: 'Dashuria',   bn: 'দাশুড়িয়া' },
      upazila:  { en: 'Ishwardi',   bn: 'ঈশ্বরদী' },
      district: { en: 'Pabna',      bn: 'পাবনা' },
      country:  { en: 'Bangladesh', bn: 'বাংলাদেশ' },
    },
    map: {
      query: 'Marmi, Dashuria, Ishwardi, Pabna, Bangladesh',
      // the family's own Google Maps link (pin: Marmi BotTola Jame Masjid, next to the home)
      googleMapsUrl: 'https://maps.app.goo.gl/PNemfxXD2HugKqrA8',
      coordinates: { lat: 24.1158275, lng: 89.1530867 },   // the same pin, for exact directions
      placeId: null,
    },
  },

  /* ---------------------------------------------------------------------------
     TRAVEL GUIDE — Google Maps searches for the places named in the guide,
     and the suggested bus services. Texts are in assets/js/i18n.js (travel.*).
     No times, fares, distances or phone numbers are shown on purpose.
     --------------------------------------------------------------------------- */
  travel: {
    places: {
      kamalapur:      'Kamalapur Railway Station, Dhaka',
      ishwardiStation:'Ishwardi Railway Station, Ishwardi, Pabna',
      ishwardiBypass: 'Ishwardi Bypass Railway Station, Pabna',
      ishwardiTown:   'Ishwardi, Pabna',
      dashuria:       'Dashuria, Ishwardi, Pabna',
      marmi:          'Marmi, Dashuria, Ishwardi, Pabna',
    },
    busOperators: ['Super Sony', 'SB Super Deluxe'],
  },

  /* ---------------------------------------------------------------------------
     BACKGROUND MUSIC (optional — disabled)
     Use only music you have the right to use. Put the file in assets/audio/
     and set src, e.g. 'assets/audio/instrumental.mp3'. It never plays before
     the guest taps "Open Invitation" (browsers block sound without a tap);
     a floating button lets guests pause it.
     --------------------------------------------------------------------------- */
  music: {
    enabled: false,
    src: '',
    volume: 0.55,
    startOnOpen: true,
  },

  /* ---------------------------------------------------------------------------
     OPTIONAL TOUCHES
     --------------------------------------------------------------------------- */
  features: {
    quranVerse: true,     // Surah Ar-Rum 30:21 under the invitation message
    banglaCalendar: true, // Bangla calendar date (৩ পৌষ ১৪৩৩ বঙ্গাব্দ)
  },

  /* ---------------------------------------------------------------------------
     SITE / SHARING
     url: the public address once deployed, e.g. 'https://your-site.example'.
     Needed for reliable WhatsApp/Facebook link previews. Leave '' until known,
     then run `node tools/prerender.mjs`.
     allowIndexing: set false to ask search engines not to list the page.
     --------------------------------------------------------------------------- */
  site: {
    url: 'https://codeanik.github.io/invitation',
    allowIndexing: true,
    ogImage: 'assets/images/og-image.jpg',
  },

};
