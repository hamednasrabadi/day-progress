# Note cards, refined

Prototype only, 26 Dec 2026. `components/notes/prototype/RefinedCard.tsx` draws the face of the card; the Notes
tab uses it when `globalThis.__card` is `'refined'` before the app loads, and today's card otherwise.

Same places as today: colour, date, tag and icons, title, text. What changes:

- **Card:** no outline. On the dark grounds the fill is 20% closer to the page.
- **Colour:** a straight 3 px line inside the card instead of a 4 px edge bent around the corners.
- **Title:** 18 px at 700 (was 900), one line.
- **Text:** 14 px at 400 (was 500), two lines in all (was three, each cut on its own). A note without a title shows its text a step darker.
- **Date and tag:** 11 px at 500 (was 10 px at 800), a fainter tag, no year for this year's notes.

Swipes, long press, search marks and pages go through the same code. Time capsules are untouched.
