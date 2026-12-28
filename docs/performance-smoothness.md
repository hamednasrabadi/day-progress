# Smoothness pass

Baseline: `f2b6c2a`. No screen, gesture, setting, text or stored field was changed on purpose, and no dependency was added.

## What was slow, and what was done

- **The first tap on a tab paid for making all of it.** The other tabs are now made ahead, one at a time and in small pieces, while nobody touches the screen, and rest until they are opened (`components/TabsAhead.tsx`, `lib/quiet.ts`).
- **Opening Challenges built every card again,** only to let the colours run in. They still do, on the UI thread, without new cards.
- **Typing in the challenge form drew the whole tab with every letter,** and a folder's name or a habit's note did the same to theirs. Each form keeps what is typed to itself.
- **A habit tick drew the whole list.** Rows that say the same stay the same objects (`lib/habitFeed.ts`, `lib/rowKeeper.ts`), so a tick draws its card and the head over it.
- **The diary drew each day's sky as ten or more shapes,** up to 365 at once. They are pictures now, made from the same numbers by `scripts/generate-skies.mjs`; `npm run verify` fails when the two differ. The year shows its first months at once and the others right after.
- **Themes were new objects on every call,** which kept memoized rows from resting. There is one object per theme now.
- **The root of the app was drawn again by every counter** that opens features. That lives in `components/UnlockWatcher.tsx`, which draws nothing.

## What leaked

- **Sound effects:** a player was let go only when its end was reported. A clip of 0.2 s can end before anyone listens, and a call can stop it halfway; such a player stayed for good. They are let go by the clock.
- **Voice memos:** leaving the page while a memo was still opening left it playing with nothing to stop it, and two quick taps opened two.

## Code

| Screen | Lines before | After |
|---|---:|---:|
| `app/(tabs)/challenges.tsx` | 2,402 | 488 |
| `app/(tabs)/notes.tsx` | 1,159 | 679 |
| `app/(tabs)/habits.tsx` | 1,011 | about 790 |

The parts are files of their own in `components/challenges`, `components/notes` and `components/habits`. Challenges had its own copy of the calendar; there is one now. Unused code went.

## Measured

Web build, Chrome with the CPU slowed 6 times, four months of demo data. "Blocked" is how long the app could not answer, in ms. A phone's numbers differ; the comparison is what counts.

| | Blocked before | After | Components drawn before | After |
|---|---:|---:|---:|---:|
| First opening of Tasks | 2,060 | 651 | 2,484 | 782 |
| First opening of Challenges | 1,111 | 365 | 920 | 298 |
| First opening of Notes | 1,465 | 422 | 1,652 | 650 |
| Opening Challenges again | 1,211 | 130 | 693 | 104 |
| Ten letters in the challenge form | 1,289 | 118 | 3,281 | 481 |
| Opening the diary's year | 2,014 | 836 | 4,118 | 5,138 |
| Four letters in the year's search | 1,533 | 64 | 7,719 | 2,022 |
| A habit tick | 371 | 262 | 372 | 265 |

The first openings count a tab that had a few quiet seconds to be made ahead.

## Checked

`npm run verify` (18 scripts), `npx tsc --noEmit`, `npm run lint` (0 errors), Android and iOS exports. 23 screens in Persian (light) and 23 in English (dark) against the baseline: the same but for the diary's skies, now pictures, and lists that stood 2 px further after scrolling. 15 flows run on both builds leave the same data: making, editing, winning, removing, restoring and purging a challenge, the Ledger, renaming, merging and removing a folder, a diary line, deleting an entry, a habit's note, retiring one.

Not checked: frame rate, memory and sound on a phone.
