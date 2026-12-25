# Diary: three calm styles (25 Dec 2026, second round)

Interactive mockups, not app code. Nothing here is imported by the app. The first round (`../diary`) was turned down.

- A, book page: the mood changes the color of the paper; finished tasks, habits and Deep Work are the footnotes of the page. Past days are sheets in their own color. Noto Naskh Arabic (OFL).
- B, line of the day: one drag in a tube sets mood and energy; the question and the mic sit on "now" of a timeline the app fills in. Dawn Sans.
- C, whisper: one question; the mood climbs the paper like dye. Past days are dyed cloth. Dawn Sans Light.

Build: `python build.py out.html` (one file, works offline; icons come from `../diary/src/icons.json`). Screens: `out.html?shot=1&p=a|b|c&s=open|read|past&m=<mood>&e=1..5&q=<question>&dark=1`.
`dye.py` draws the two textures (needs numpy, Pillow). Only their alpha is used, so in React Native they are images with a tintColor.

What the app has: `completedAt` on tasks, start and end of Deep Work, but only the date and the time block of a habit, so habits have no clock time on B's line.
What it does not have: an energy field (B) and Noto Naskh (A, needs a native build).
Sample days, words and photos are made up.
