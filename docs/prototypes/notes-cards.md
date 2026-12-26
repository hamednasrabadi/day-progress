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

## The colour, softer (three to choose from)

The refined card with only its colour changed. `globalThis.__card`:

- **`'glow'` (A):** no line. The colour is light from the top corner where reading starts, 15% at the corner, gone before the far side. Small text is a step darker so it keeps 4.5:1 over the light.
- **`'pill'` (B):** a straight 4 x 18 capsule beside the title, 9 px or more from the edge, on the side the title starts from. Without a title it sits beside the first line, without words beside the date.
- **`'paper'` (C):** no line. The whole card in 5% of the colour. On white, pale colours take their full hue first: the default blue would otherwise be the page's own grey.
