# Notes list without cards: three styles to choose from

Prototype only, 26 Dec 2026. The rows are in `components/notes/prototype/ListStyles.tsx`; the Notes tab
draws them when `globalThis.__list` is `'A'`, `'B'` or `'C'` before the app loads, and the cards otherwise.

- **A, index:** a name and its day on one line.
- **B, reading stream:** a large name and one quiet line of the text.
- **C, journal:** the day once in the margin, up to three lines of the text, the folder with the note's colour.

Not wired yet: swipe and long press, search marks, capsules, the blue theme.
