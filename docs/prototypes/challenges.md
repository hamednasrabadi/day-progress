# Challenges tab, redesigned (prototype)

Today's tab and the redesign live side by side. `globalThis.__challenges = 'next'`, set before the
app loads, shows the redesign (`NEXT` in `app/(tabs)/challenges.tsx`). Nothing changes without it.

| | Today | Redesign |
|---|---|---|
| Tap on a card | logs one | opens the challenge |
| Logging | tap, or hold and then the button | the + on the card, or the bar of the page |
| Won, graveyard | two windows behind icons | two lists beside "Running", same card, same page |
| Deadline passed | tall card, review sheet, full-screen confirmation | the page itself: a new date or the graveyard, with Undo |
| Edit, habits, trash | Edit, then scroll to the end | "..." on the page, or hold the card |
| History and notes | two cards | one list by day; quiet days fold (`lib/challengeTimeline.ts`) |

Files: `components/challenges/` (`ChallengeLists`, `ChallengeCard`, `ChallengePage`, `ChallengeDays`,
`ChallengeActions`, `useLogTaps`, `text`). Stored data is unchanged: no new fields, no migration.

To ship: drop the switch, then `RosterCard`, `ActivityRingCard`, `DeadCardOverlay`, `ChallengeDetailView`,
`ReviewModal`, `GraveyardScreen`, `GraveyardBuryOverlay`, `AchievedModal`, the custom amount window and
the strings only they use. The editor, habit links, Ledger, achievements, presets and trash are as before.
