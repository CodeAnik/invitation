# Md. Anik Khan & Mst. Israt Jahan Nila — Walima Invitation

An invitation website for the walima, the wedding reception (শুভ ওয়ালিমা), built around
an animated 3D Islamic gatefold card. The site is in **Bangla only**.


## The invitation card

The page opens on a closed card standing on a deep-emerald background. It has three layers:

1. **Two outer doors** of ivory paper, laser-cut in a floral lattice, under an ogee-arch
   silhouette. Their gold foil is revealed slowly, with a sheen of light.
2. **A middle layer** of champagne-gold vellum, with lace and dried flowers, on the inside
   of each door.
3. **The inner invitation**, which holds the Bismillah, the title, both names in a
   soft gold Cormorant Garamond italic, weight 600 (flat, with only a faint lift off the
   paper; no বর / কনে labels), joined by an upright "&" in a small gold double ring on a fading
   hairline, the date and the venue. The text is spread over the whole arch: the
   Bismillah sits just under its top, the venue and address just above the bottom
   ornament.

The doors meet at a wax seal with the couple's initials. Each door turns on its hinge in
real 3D perspective, with shading and a paper edge. The soft emerald shadow under the
card fades into the background, with no visible edge.

**First visit.** The card opens by itself after a short pause. The whole sequence takes
about 6 seconds.

**The text appears one item at a time** as the doors part: the Bismillah, the occasion
and the message, each rising a little and coming softly into focus. Then the groom's name
is written in from left to right behind a soft edge, then "&", then the bride's name on
its own, and finally the date and the venue. The beats are the `--rv` values in
`index.html` (one beat = `--rv-step` in `assets/css/card.css`). On phones the names are
set a little smaller.

**Return visits.** The card waits, closed, with the hint "খুলতে কার্ডটিতে চাপ দিন".
While it waits, soft gold ripples spread from the wax seal every 1.5 seconds and the seal
breathes gently, inviting a tap; the card gives a little under the finger when pressed.
**Tapping the card opens it.** There are no Open, Close or Skip buttons:
- a second tap while the doors are moving finishes the opening at once;
- **Esc** does the same;
- by keyboard, the whole card is one focusable button (gold focus ring): **Tab** to it,
  then **Enter** or **Space**;
- once open, the card stays open, and opening is announced to screen readers.

**Behind the card**, strings of little pennants (gold, ivory, rose gold, champagne) hang
in swags across the top of the screen and sway in a slow breeze, and a few flakes of
confetti drift down, all kept faint (still, without confetti, with reduced motion). Two
faint bouquets stand in the bottom corners, exact mirrors of each other; on computers
(1200 px and wider) they lean in towards the card, the bow tucked into the corner.

**As the doors open**, a short shower of gold confetti bursts from the card and falls
away (it is removed once it has fallen; fewer pieces on small or slow devices; none with
reduced motion). Once open, the card floats very gently and a soft light passes over the
names now and then.

**Once the card is open**, a single **Download PNG** button appears under it (bottom
right on desktop), which saves the invitation letter as an image (see [Downloads](#downloads)).

The guest is never held by the animation: the page scrolls normally at all times.

**Without the animation**, the card is shown already open:
- for guests whose device asks for reduced motion;
- for links to a section, such as `…/#travel`;
- if a script fails or JavaScript is off; the names and date are real text in the page.

**On slower phones** the animation is simpler and shorter. This applies when data-saver
mode is on, or the phone has little memory or few processor cores, or if the first frames
come in slowly.

The card size and door angle are worked out for each screen. On desktops and tablets the
doors open wide (up to 158°) and are never cut off. Phones are too narrow for that without
shrinking the card a lot, so there the doors still open wide (132°) and their outer edges
run off the sides of the screen. The middle panel and all its text stay fully in view,
about half of each door stays visible, and the page never scrolls sideways. The card grows
with the screen (there is no fixed maximum size). While closed it is shown 8% larger
(about three quarters of the screen height on computers); as the doors start to open it
settles smoothly back to the size the open doors need (`--zoom`, `zoomMax` in
`assets/js/card.js`).

---

## What the page does

1. **The card**, as described above.
2. **Countdown** to the day, in Bangladesh time for every visitor. As the event is all
   day, it counts to the start of 18 December (00:00 Bangladesh time). While it counts it
   shows just the numbers, with no heading and no all-day note; guests abroad also see
   that moment in their own time zone. There are separate messages for the day itself;
   after the day the whole page becomes the
   [thank-you page](#after-the-event-the-thank-you-page).
3. **আন্তরিক আমন্ত্রণ — the invitation letter.** An ivory sheet with a soft colour light
   that drifts very slowly, a fine paper grain, a faint lattice watermark and a thin
   metallic-gold frame. From top to bottom:
   - a thin gold arch line, drawn in from the centre;
   - the Bismillah in embossed gold, with its Bangla meaning;
   - the occasion (শুভ ওয়ালিমা), the title and the invitation text;
   - the date and venue set straight on the paper between two fading gold hairlines (no
     box, no icons), each under a small gold label: the date and weekday on one line
     (১৮ ডিসেম্বর ২০২৬, শুক্রবার) with the Bangla calendar date under it, and beside it
     (below it on narrow screens) the venue and address;
   - the couple's names in Cormorant Garamond, deep emerald, with a soft gold light that
     passes over them every few seconds;
   - Surah Ar-Rum 30:21 in a translucent panel with fine geometric gold corners
     (`features.quranVerse`).

   As the letter scrolls into view, its parts appear one after another. With a mouse,
   the sheet lifts 3 px and a soft light follows the pointer. There is no 3D tilt, so
   the text always stays perfectly crisp.

   This letter is also the downloadable PDF and PNG.
4. **Beside the letter** (below it on phones):
   - **এক নজরে**, the event at a glance: the occasion, the date (with the Bangla calendar
     date), the venue and the address;
   - **নিমন্ত্রণপত্রটি সংরক্ষণ করুন**, an emerald card with two buttons: the letter as a
     PDF, or as an image (PNG).

   This section sits on the same slowly drifting light and grain as the letter.
5. **The plan box**, below the letter, in three parts:
   - **Calendar:** add the day to Google Calendar as an all-day entry.
   - **Venue:** Open in Google Maps, Get Directions, and Copy Address.
   - **Travel:** a link to the travel guide.
6. **How to reach our home (যাতায়াত নির্দেশিকা).** Train (recommended) and bus tabs.
   Each tab shows the route at a glance, then each stage with a Google Maps link for
   every stop, and a checklist.
   - **Train:** Dhaka (Kamalapur) → Ishwardi or Ishwardi Bypass station → Ishwardi town
     → Dashuria → Marmi, in 4 stages.
   - **Bus:** Dhaka → **directly to Dashuria** (Super Sony or SB Super Deluxe), then a
     electric van or auto/CNG to Marmi and the home. Guests are reminded to tell the supervisor in
     advance that they are getting off at Dashuria.
7. **Footer.** A thank-you line, and a floating **উপরে** button that takes guests back
   to the top.

**Throughout:**
- Bangla digits and dates everywhere.
- Keyboard and screen-reader friendly; honours "reduce motion" (no confetti, no drifting
  light, no staged letter: everything is simply shown).
- The ambient motion (the drifting light, the dust and the swaying pennants behind the
  card, the light on the names, the floating card) pauses while its section is off screen
  or the tab is hidden.
- Works without JavaScript, from 320 px to 1920 px wide.
- **Nothing invented.** No family details, no clock time, no fares, durations,
  distances or phone numbers, no photographs or illustrations of the couple, and no
  slogans.

## After the event: the thank-you page

Once 18 December is over in Bangladesh (from 00:00 on 19 December, Bangladesh time), the
page no longer shows the invitation. Visitors see a single screen instead: "আলহামদুলিল্লাহ",
**আসার জন্য ধন্যবাদ**, a short line of thanks for coming and for the prayers, the couple's
names, and the date, with one gentle fall of gold confetti. The tab title
changes to match. If the page is open at midnight, it switches by itself.

- The texts are `thanks.*` in `assets/js/i18n.js`.
- To see it before the day, open the page with **`?preview=thanks`**
  (for example http://127.0.0.1:5174/?preview=thanks).

---

## Configuration

Everything about the event lives in `config/wedding.config.js`. After a change, follow
[After any change](#after-any-change).

### Still to set before publishing

| What | Where | Until it is set |
|---|---|---|
| **Public address** of the site | `site.url` | Link previews (WhatsApp, Facebook) may not show the image |
| **Music** (optional) | `music` | Off. Use only audio you have the right to use. |

`node tools/prerender.mjs --check` prints this list for the current config.

### Map

`venue.map` holds both the family's shared link and the coordinates of the same pin
(Marmi BotTola Jame Masjid, next to the home):

```js
googleMapsUrl: 'https://maps.app.goo.gl/PNemfxXD2HugKqrA8',
coordinates: { lat: 24.1158275, lng: 89.1530867 },
```

- **Open in Google Maps** opens the shared link.
- **Get Directions** routes to the coordinates.
- If both are emptied, the buttons search the area "Marmi, Dashuria, Ishwardi, Pabna",
  and the page notes that this is not the exact house.

### If a time is ever announced

The event is set as all day (`startTime: null`). If that changes:

```js
startTime: '16:00',   // 24-hour, Bangladesh time
endTime:   '21:00',   // optional
```

The card, the letter, the countdown and the calendar entry all pick the time up. Then
re-make the PNG and PDF (see [After any change](#after-any-change)).

### Show the names in Bangla script (optional)

The names are shown exactly as supplied, in Latin script. To use Bangla script, fill the
`bn` values under `couple.partners`, for example
`fullName: { en: 'Md. Anik Khan', bn: 'মোঃ অনিক খান' }`. Check the spellings with the
family first, then re-make the PNG and PDF.

### Change any text

All wording is in `assets/js/i18n.js`, grouped by section:
- `card.*`: the card and its tap hint;
- `cd.*`: the countdown;
- `inv.*`, `verse.*`: the invitation letter and the verse;
- `ev.*`, `plan.*`, `venue.*`: the details, the plan box and the venue;
- `travel.*`: the travel guide;
- `dl.*`: the download button and card;
- `thanks.*`: the thank-you page shown after the event.

Event facts such as names, venue, date, map and bus operators live in the config only.

### Travel guide

- The steps are texts in `assets/js/i18n.js` (`travel.*`).
- The places each step links to are `travel.places` in the config. Every place opens a
  Google Maps search.
- The bus operators shown are `travel.busOperators`.
- By design there are no departure times, fares, distances, durations, phone numbers or
  boarding points. Guests are asked to confirm those when they book.

### After any change

```powershell
node tools/prerender.mjs
python tools/render/render_assets.py
```

- **`prerender.mjs`** copies the config and texts into `index.html`. This is used for link
  previews, the page title, and visitors without JavaScript. The live page reads the
  config directly, so a browser refresh is enough while editing. Run it before publishing.
- **`render_assets.py`** re-makes, from the live page itself, the PDF, the PNG, the
  link-preview image and the icons. Run it whenever something in the letter or on the card changes:
  names, date, venue or wording. It needs Python with Playwright and Pillow, and an
  internet connection for Google Fonts. It starts its own local server.
- **No Python?** `node tools/render/render_assets.mjs` makes the same PDF, PNG and
  link-preview image with the Chrome or Edge already installed (not the icons).

```powershell
pip install playwright pillow
python -m playwright install chromium
```

### Card artwork

The card's artwork in `assets/card/` is drawn from geometry by a Python script. The doors,
their foil and inner faces, the inner panel, the seal and the background pattern are all
generated; nothing is traced or copied.

```powershell
python tools/card/build_card_art.py
```

The paper-grain filter is clipped to the shapes it textures, so no faint rectangle
shows around the doors.

The text on the card is ordinary HTML laid over the artwork, so it stays sharp, can be
selected, and is read by screen readers. The layout and colours of the card are in
`assets/css/card.css`; the palette tokens are at the top of `assets/css/main.css`.

---

## Downloads

There are two downloads of the "আন্তরিক আমন্ত্রণ" letter, both exactly as it looks on a
computer screen (675 px wide, with the gold lettering as on screen):
- **`assets/downloads/anik-nila-invitation.png`**: an image, 2025 × 2840 px (three times
  the on-screen size, sharp when zoomed), in 256 colours so it stays small: about 1.8 MB.
  Easy to forward in a chat. Linked from the **Download PNG** button under the card and
  from the "নিমন্ত্রণপত্রটি সংরক্ষণ করুন" card beside the letter.
- **`assets/downloads/anik-nila-invitation.pdf`**: one page of exactly the letter's size
  (675 × 947 px, about 17.9 × 25 cm) holding that same PNG, so it looks exactly like it.
  About 1.8 MB. Its text cannot be selected (it is a picture). Linked from the card
  beside the letter.

`render_assets.py` makes both by opening the page at a computer-screen width with
`?print=letter`, which shows the letter alone, and taking a screenshot of it at 3×,
without the paper grain. It first waits for the fonts each image needs (`FONTS_LETTER`
and `FONTS_CARD` at the top of the script): if you change a font, change that list too.
`render_assets.mjs` makes the same two files, without the 256-colour step (about 4.4 MB
each).

---

## Preview locally

```powershell
python -m http.server 5174 --bind 127.0.0.1
```

Then open http://127.0.0.1:5174.

To watch the first-visit animation again, clear the site's storage in the browser. The
page remembers that the card has been seen.

## Deploying

**It is live on GitHub Pages** at https://codeanik.github.io/invitation/, served from
the repository [CodeAnik/invitation](https://github.com/CodeAnik/invitation) (branch
`main`, folder `/ (root)`; Settings → Pages). `site.url` is already set to that address.

To update the live site: change the files here, run the two commands in
[After any change](#after-any-change), then upload the changed files to the same
folders on GitHub (on the repository, open the folder, then **Add file → Upload
files**, and commit to `main`). GitHub Pages republishes by itself within a minute or
two. The local screenshots in `tools/qa/shots/` and the `.claude/` folder are not part
of the repository.

To move it to another host instead:

1. Choose any static host: Netlify (drag and drop the folder), Cloudflare Pages,
   GitHub Pages, Vercel, or your own server.
2. Put the final `https://` address in `site.url`.
3. Run `node tools/prerender.mjs` and upload the whole folder. `tools/` and `README.md`
   are not needed online.
4. Check the preview by sending the link to yourself on WhatsApp, or with Facebook's
   Sharing Debugger. WhatsApp caches previews, so check before sharing widely.

This page includes a home address. If you'd rather it does not appear in search
results, set `site.allowIndexing: false`.

## Project structure

```
index.html                 page (texts pre-filled by tools/prerender.mjs)
config/wedding.config.js   ALL event details, map, music, site address
assets/js/i18n.js          every text (Bangla)
assets/js/core.js          shared logic (dates, countdown, map and calendar links)
assets/js/card.js          the 3D card: tap to open, fitting to the screen
assets/js/main.js          page behaviour (countdown, tabs, copy, letter motion, confetti,
                           thank-you page, PDF letter mode …)
assets/css/main.css        page styles (palette tokens at the top)
assets/css/card.css        the 3D card
assets/card/               card artwork (generated SVG)
assets/downloads/          the downloadable PDF and PNG
assets/images/og-image.jpg link-preview image
assets/images/grain.svg    the fine paper grain (an SVG noise filter, 449 bytes)
assets/icons/              favicon and home-screen icon
tools/prerender.mjs        copies config + texts into index.html; --check reports gaps
tools/card/                card artwork generator (Python)
tools/render/              renders the PDF, link-preview image and icons
tools/qa/                  automated layout and behaviour tests (Playwright)
```

---

## Testing done

Playwright (Chromium, headless). Both scripts start their own local server.

- **Behaviour.** `tools/qa/qa_functional.py`, 125 checks (three of them still expect the
  earlier "MST" spelling and the earlier `#travel` link behaviour):
  - **First visit:** the card opens by itself, the page stays scrollable, and the
    sequence takes 4–7.5 s (the text appears one item at a time). The names (groom
    first), Bismillah, date and venue are exact. Confetti falls as the doors open and is
    removed afterwards.
  - **Removed items stay removed:** no language switch, menu, WhatsApp, RSVP, Close,
    Replay, Skip or `.ics`; no English text.
  - **Letter, at a glance, save card and plan box:** titles, texts, the PNG and PDF
    links, the PNG (at least 2000 px wide, under 3 MB) and the PDF (one page, holding
    that PNG at full size).
  - **Letter motion:** its parts appear one after another on scroll; with a mouse it
    lifts 3 px with no 3D transform (crisp text) and settles back; ambient motion pauses
    off screen and in a hidden tab.
  - **Map and travel:** the map link, directions to the pin, copy address, every travel
    stop; train 4 stages, bus 2 stages.
  - **Return visit:** the card waits, closed; a tap opens it; a second tap during the
    swing finishes it.
  - **Keyboard:** Tab reaches the card, Enter opens it, focus moves on, Esc finishes the
    opening.
  - **Reduced motion, `#travel` links and slow devices:** each gets the right version.
  - **Countdown:** no heading or note while counting, a London visitor's local-time
    note, and a time injected for testing (the config is not changed).
  - **After the event:** the thank-you page alone (names, date, tab title, one fall of
    confetti, no console errors); the switch at midnight with the page open;
    `?preview=thanks` fits a 320 × 568 screen.
  - **Robustness:** `main.js` or `card.js` blocked, JavaScript off, and both renderer
    modes (`?print=letter`, `?print=og`).
- **Layout.** `tools/qa/qa_layout.py`, at 11 sizes: 320 × 568, 360, 375, 390, 414, 430,
  768 (tablet), 1024, 1280, 1440 and 1920.
  - The doors are measured on every frame while they open. From 768 px up they are
    never cut off; on phones the middle panel always stays fully on screen and at
    least 40% of each open door stays visible (46–54% in practice).
  - The open card's text fits inside its frame.
  - No horizontal overflow, no clipped text, no text under 10 px, no tap target under
    24 px, no console errors or failed requests.
- **By eye:** desktop and phone screenshots of the card (closed and open), the letter,
  the plan box, the travel guide, the footer, the PDF and the link-preview image; frame
  strips of the text reveal and of the light pass over the names.
- **Live site** (https://codeanik.github.io/invitation/), at 390 × 844 and 1440 × 900:
  the card opens, every asset loads, no console errors, the PDF, PNG and preview image
  are served, and `?preview=thanks` shows the thank-you page.

### Re-running the tests

```powershell
pip install playwright pillow
python -m playwright install chromium
python tools/qa/qa_layout.py
python tools/qa/qa_functional.py
```

- `python tools/qa/qa_layout.py 375,1440` also saves screenshots in `tools/qa/shots/`.
- `qa_functional.py` expects the default texts. After changing wording, the date or the
  names, update its expected values.

---

## Notes

- **Reference images.** The card is an original design, following the brief's
  description: an Islamic gatefold, ivory laser-cut doors, a champagne-gold vellum layer,
  and an emerald, ivory and gold palette.
- **Original file.** `wedding-invitation-pabna.html` (in Downloads) was an earlier
  inspiration and was not modified. Its February 2027 dates were not used; the confirmed
  date, **18 December 2026**, is used everywhere.

## Credits

- **Fonts:** all via Google Fonts, under the SIL Open Font License.
  - Anek Bangla, for the text.
  - Cormorant Garamond, for the names on the card, in the letter and on the thank-you
    page.
  - Amiri, for the Bismillah only.
  - (Cinzel is no longer used; one less font to load.)
- **Everything else** (the card artwork, patterns, seal, icons) is made for this
  project, in SVG and CSS.
