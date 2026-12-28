# Dawn

> A cross-platform mobile productivity app that brings habits, tasks, notes, and milestone challenges into a single integrated workflow - built with React Native, Expo, and TypeScript. Named for the hook at its core: every day is a fresh start. *(Formerly "Day-Progress" - the repo name and internal storage keys keep the old slug.)*

> **Status:** Beta - actively developing.
>
> **Offline-first.** Everything is stored on your phone and works without a connection. An account is optional: with one, everything you write and tick syncs between phones through Supabase (`lib/sync`, `supabase/migrations`). Sign-in is with Google ([setup](docs/google-sign-in.md)) or with a code by email ([setup](docs/email-sign-in.md)). Photos, voice memos, videos and old versions of notes stay on the phone. A name and an avatar color (set in the profile sheet) sync too, and work without an account. Synced data is not end-to-end encrypted. A web companion is on the roadmap.

## Try it (Android)

Download the latest APK from [Releases](../../releases). Install and run, no dev setup needed.

You'll need to allow installation from unknown sources on your device the first time. An iOS build is not yet available.

## What This App Is

Most productivity apps focus on one thing. A habit tracker. A todo list. A note-taker. A goal-setter. Switching between them costs friction, and they never share context - your tasks don't know about your habits, your habits don't know about your goals.

Dawn puts them under one roof, with a shared data layer so they actually talk to each other. Your challenges advance when you complete the habits linked to them. Your tasks carry a commitment ritual ("Promise") that leaves a permanent mark when broken. Your end-of-week reflection lands in your notes. **Habits is the home screen** - the calm anchor the app opens to - and everything else grows out from there.

The app also **reveals itself over time.** Rather than dropping every feature on a brand-new user, surfaces unlock as you actually use it (see [Progressive Unlock](#progressive-unlock)).

It's built for **English and Persian (Farsi)** with full RTL handling, and ships in **three themes** - Light, a softened graphite Dark, and a deep-navy Blue. Both Gregorian and Shamsi (Persian) calendar systems are supported throughout.

## The Four Tabs

The app opens on **Habits**, and the bar runs **Habits → Tasks → Challenges → Notes**.

### 🔁 Habits (home)
The anchor of the app, built around a **Strength Score** - a single 0-100 number per habit that's the source of truth for the whole tab:

| Event | Effect |
|---|---|
| Completion | **+5** for a daily habit, scaled up for sparser schedules: `min(12, round(35 / scheduled days per week))`. **×1.5** comeback rate only for a habit that has reached 50 and slipped back under |
| Miss or deliberate skip | **−6**, but the first one each week is free (one shared allowance) |
| Rest days in a row | 0 → −2 → −4 → **−6** (caps at a miss's cost; the rest-streak resets weekly, so the first rest of every week is free) |

The overall score is an average weighted by maturity: a new habit joins gradually, a kept retired habit can raise the total but never lower it, and archived habits are left out. A habit kept up **at 100** still counts: each completion gives a quarter of its usual points to an extra (0-25) that makes the habit weigh up to twice as much in the overall score. Its own score stays at 100, and misses take the extra back at the same quarter rate. The strength sheet explains all of it and names what helps right now.

Plus:
- **Daily target** - quantitative or duration-based completion threshold per habit.
- **Streak** counter alongside Strength Score (consecutive completion days).
- **Time blocks** (morning / afternoon / evening / anytime).
- **Schedule types** - specific weekdays *or* interval-based ("every 3 days").
- **Rest days**, **skipped days**, and **per-day completion notes**.
- **"Day Conquered" celebration** - distinct full-screen "Eclipse" treatments, randomly selected so the reward never goes stale.
- **A completion you can feel** - vibration, a small shake and a spark in the habit's color when the day's target is reached; "reduce motion" keeps the vibration alone.
- **Day strip** - scrolls from 30 days back to 365 ahead, with a calendar jump and "Back to today". The day you chose stays when you visit another tab. Habits can be changed today and up to 3 days back; other days are look-only.
- **Circles** - the other half of the tab, behind the *Personal / Circles* switch: a daily challenge kept with up to 20 friends. Each card shows the day, who has done their part today, the total, and one button. Inside: the invite code and link, a log of who checked in, and short messages. Needs an account. Ticks and messages work offline and are sent later (`lib/circles`); starting, joining and leaving need a connection. Only members can read a circle, enforced by the database. The Tasks tab has the same switch with circles of its own: **+** starts one or joins with a code, and each has its own people, invite code and folders, without a daily challenge. The folders open in place like personal ones, a task is given to someone by its name pill in one tap, moves between the circle's folders, and all of it works offline.
- **Your own order** - drag habits within a time block, and the day's intents, in a sheet opened from the section header.
- **Chains** - link habits that go one after another. Finishing one lights up the next one due that day; nothing is locked, and a chain can run across time blocks.
- **Ready-made habits** - 24 of them in four groups (morning, focus, health, evening), added with one tap or opened in the editor first.
- **The Pact** - a commitment ritual for habits, analogous to the Promise system in Tasks but less punishing. When it could still have been kept after the deadline (every missing day is blank and within its last three), it asks before calling it expired. One sheet holds all of it: progress day by day, the choices when it is over, picking a habit, and the history, which now outlives a dissolved Pact.
- **Intent** - a "what is today for?" prompt above the day, so it starts with a direction. What is left open comes to today as a copy when the day changes, and its own day keeps the record; ticking yesterday's takes the copy back.
- **Day rating** - an end-of-day "how did today go?" check-in that closes the day out.
- **Weekly Review** - at the end of your week a "close the week" prompt surfaces in-content for a 30-hour window (from 6pm on your chosen end-of-week day until the next day ends). The reflection you write is saved into the Notes tab. It opens on how the week felt, then labels, small ratings, stickers and a question that follows the mood, all optional. Past weeks can be read from the same page.
- **Profile and settings live here**, in one sheet behind the person icon (the app's only settings surface): name, signing in (Google or a code by email, without leaving the sheet), then appearance (**Light / Dark / Navy**), language and end of week, notifications and sound, notes and tasks, and one-tap full backup / restore.
- **Reminders** via `@notifee/react-native`, as a notification or, on Android, as an alarm.
- **Home screen widgets** (Android, `modules/dawn-widget`) - the plan of the day (4x1, 2x2), today's tasks (4x2), habits with their streaks (4x2) and a ring with the day's count. Ticks work without opening the app: the widget shows them at once and the app's code saves them in the background. "Names on widgets" in the settings hides the titles.

### ✅ Tasks
A project + task system, not a flat to-do list:
- **Today** holds what you put there and what has reached its start or due day, and keeps it until it is done or taken out. Swipe a task right to add or remove it.
- **Projects** group related tasks with their own color, line icon and a progress line, with named separators inside. Finished tasks fold away under one line.
- **Your order** - drag Today, the Inbox and each project into order; until then they sort by urgency. **Chains** link tasks that go one after another (1/4, 2/4).
- **Sub-tasks**, **priority** (Low / Medium / High), and per-task **description**.
- **Start-time and deadline pickers** - distinct from each other, supporting time-blocked work, not just due dates.
- **Urgency levels** that escalate as the deadline approaches (`none` → `low` → `medium` → `high` → `critical` → `overdue`), and a badge that says how late an overdue task is.
- **Recurrence** - daily, weekly, monthly, or custom day-of-month / day-of-week patterns.
- **Quick add** for low-friction task entry.
- **Deep Work sessions** toward a task, habit or goal, timed or open. A session goes on over every tab as a strip on the tab bar, with pause and +10 minutes, and is only timestamps, so it survives the app being closed.
- **Sweep** archives finished Inbox tasks, with undo; it can also run by itself each new day.
- **Reminders** with custom offset days. What the OS has scheduled is brought in line with the tasks after every change, so none is missed or left behind.
- **ADHD mode** - a low-distraction view that strips visual noise and surfaces one thing at a time.
- **Overgrowth** *(under construction)* - a secret for now.
- **The Promise system** - an opt-in commitment ritual. Promising a task makes it carry a colored accent stripe and counts toward a monthly Kept/Broken tally. **If a promised task hits its deadline uncompleted, the "scar" is permanent** - completing or archiving it afterward never clears the broken-promise marker. The pain is intentional and the data model enforces it.

### 🏆 Challenges
Multi-stage goal tracking with progression mechanics:
- **Cadence** - each challenge is *daily* (a chain that can break), *cumulative* (a total reached at any rate), or *one-shot* (do the thing once).
- **Habit links** - link habits to a challenge so completing them auto-advances its progress.
- **Ledger + chain** - a timestamped log of every increment, and a streak "chain" for daily challenges.
- **Milestones** within each challenge, and **achievements** unlocked across the system.
- **Urgency styles** - challenges visually transform as their deadline closes in. Two thresholds:
  - **STATIC** (≤7 days) - ambient amber imperfection.
  - **HAEMORRHAGE** (≤3 days) - red alarm state.
- **Narrator tones** - different voices for the same challenge based on user preference.
- **Dead states** - graceful handling of failed challenges (the app doesn't pretend it didn't happen).
- **Preset library** of pre-built challenges to start from.
- **Finishing-line message** - a custom message attached to each challenge, revealed at completion.
- **Unlock gate** - the Challenges tab is hidden for brand-new users and revealed by the progressive-unlock system after the first couple of days (a locked teaser appears first), so the gamification reward isn't handed over before there's a baseline to build on.

### 📝 Notes
A note-taking surface that goes well past plain text:
- **Markdown that formats while you type** - headings, bold, highlights, quotes and bullets look like themselves in the editor, and checklists have real checkboxes. No preview to switch to.
- **Read and write on one page** - a note opens to be read; a tap on a word puts the cursor there and the same page is the editor, without another screen. Commit goes back to reading.
- **Pages inside a note** - a note can hold pages, shown as tabs. They follow their note into the lock, the archive and the trash.
- **Video notes** - record a round clip of up to a minute inside the app with the front or the rear camera, and turn it around while recording (Android), or add a video from the gallery in its own shape. Backups and exports take up to 80 MB of video and say what they left out.
- **Audio memos** - record voice notes inline with text and images.
- **Image attachments** with a zoomable viewer.
- **Biometric locks** - gate individual notes behind Face ID / fingerprint. *(Honest scope: this is an in-app visibility gate - note content is not yet encrypted at rest. On-device encryption is on the roadmap.)*
- **Sealed notes (time capsules)** - write something today that unlocks at a future date you set. Exports hold still-sealed capsules back until their date, so the zip isn't a side door.
- **Snapshot history** - every note keeps a timeline of past versions.
- **Templates** for repeatable note structures.
- **Tags** for cross-note organization and filtering.
- **Search** across all notes.
- **Markdown export** - share notes as `.md` files.
- **Capsule notifications** - sealed-note unlock reminders.
- **Diary** - a book of days under a calendar of moods, a week or a whole month. A tap on any day goes to its page, and an empty day has a blank one: a mood takes one tap, words can follow. Entries can move to another day later.
- **Weekly reviews** written on the Habits tab land here as notes.
- Full RTL / Persian support with proper text-direction detection per line.

## Progressive Unlock

Dawn doesn't hand a new user everything at once. Features reveal themselves as you use the app - a quiet "whisper" toast announces each unlock, a small dot marks what's new, and tabs like Challenges only appear once you've put in a few days. A first-launch intro sets the frame. Around day 30 a "depth map" lays out everything the app contains.

Under the hood it's a small data-driven engine (`lib/unlocks.ts` + `lib/unlockTriggers.ts`): unlock conditions are evaluated against primitive counters in the store via narrow Zustand selectors, so the root layout only re-renders when a counter actually crosses a threshold - gating lives in data, not hardcoded per screen.

## Engineering Highlights

A few things worth pointing out for anyone reviewing the code:

- **Versioned schema migrations.** The Zustand store carries a `migrate` function (currently **v9**) that reshapes persisted MMKV data across releases: renaming unlock keys, backfilling new challenge fields (cadence / links / ledger), stripping cut slices (Timeline, standalone reminders), and converting the old `isDarkMode` boolean into the 3-way `themeMode`. `npm run verify` guards it - plain-Node checks for the migration transform and the task-recurrence date math (month rollover, day-31 clamp, year wrap), the strength score, the Habits rules (days, Pact, intents, order, run against the real store in three time zones), the Notes rules, Tasks and Deep Work, Challenges (the unlock bar, the history, notification routes, custom colors), sync and Circles, plus the translation check.
- **One theme system, three palettes.** `lib/timelineTheme.ts`'s `getTheme(themeMode)` is the single palette source; the React Navigation theme, the native window background, and every tab read from it, so a theme switch is coherent everywhere - and tab switches never flash the default white background.
- **Single-source-of-truth scoring.** `lib/habitScore.ts` exists because the Challenges tab needs habit strength without importing the Habits tab - pulled out specifically to keep heavy UI imports off other tabs.
- **Data-driven progressive unlock.** Feature gating is computed from store counters (`lib/unlocks.ts`), not branched per-screen, so adding a gate is a config change.
- **Comments document non-obvious choices.** Why `KeyboardAvoidingView` from `react-native-keyboard-controller` instead of the built-in? There's a comment explaining the double-lift bug that decision avoids.
- **English and Persian UI, switchable in Settings.** `lib/i18n` is a small dependency-free module: the English text is the key (`tr('Close the week')`), Persian lives in `lib/i18n/fa.ts`, and `npm run verify` fails on a missing or unused string. Switching language flips the native layout direction and restarts the JS bundle, so every screen mirrors; a running Deep Work timer carries on. Digits, dates and progress bars follow the language.
- **Persian has its own font.** `lib/typography.tsx` draws the Persian UI in Dawn Sans (Rubik letters, Estedad digits, seven weights, `assets/fonts`), embedded natively by the `expo-font` plugin. English keeps the system font. Import `Text` and `TextInput` from there; lint fails otherwise.
- **Persian / RTL is first-class**, not bolted on. `lib/rtl.ts` provides direction detection and styling helpers used across every tab. Lines auto-detect their direction so mixed-language notes work correctly.
- **Calendar abstraction** - the entire app stores dates as ISO strings but UI accepts both Gregorian and Shamsi (Persian) calendar systems via a `CalendarSystem` type used throughout the store.

## Tech Stack

- **React Native 0.81** + **Expo SDK 54** with file-based routing (`expo-router`)
- **TypeScript** (strict)
- **Zustand** with `persist` middleware - central state in `store/useAppStore.ts`
- **react-native-mmkv** - fast, synchronous key-value storage
- **@notifee/react-native** + **expo-notifications** - local + scheduled notifications
- **modules/dawn-alarm** - a small local Expo module (Kotlin, Android): alarms that ring over the lock screen until dismissed or snoozed, without the app's JavaScript running
- **@gorhom/bottom-sheet** - sheets for quick-add / settings UI
- **@shopify/flash-list** - virtualized lists for performance
- **react-native-reanimated** + **react-native-gesture-handler** - animation, gestures, and the custom animated tab bar
- **react-native-keyboard-controller** - cross-platform keyboard handling
- **expo-system-ui** - native root background color, kept in sync with the active theme
- **expo-local-authentication** - biometric note locks
- **expo-av** + **expo-image-picker** - audio memos and image attachments
- **react-native-iap** - in-app purchase scaffolding (future monetization)
- **jszip** - packaged backup exports

## Project Structure

```
day-progress/
├── app/                          # expo-router screens
│   ├── _layout.tsx               # root: nav theme, alarms, notifications, watchers
│   └── (tabs)/                   # four-tab bottom navigator (custom AnimatedTabBar)
│       ├── _layout.tsx           # tab bar + screen options
│       ├── index.tsx             # redirect → habits (the anchor route)
│       ├── habits.tsx            # Habits - the home screen
│       ├── todo.tsx              # Tasks
│       ├── challenges.tsx        # Challenges
│       └── notes.tsx             # Notes
├── components/
│   ├── AnimatedTabBar.tsx            # custom animated footer
│   ├── ProfileSheet.tsx             # profile and settings, one sheet
│   ├── Account.tsx                  # its account part: Google, a code by email, sync, sign out
│   ├── Settings.tsx                 # its settings part, in five groups
│   ├── SettingRows.tsx              # the cards and rows of both
│   ├── IntentPanel.tsx              # "what is today for?" (Habits)
│   ├── DayRatingCheckIn.tsx         # end-of-day rating (Habits)
│   ├── GrowthIntro.tsx              # first-launch progressive-unlock intro
│   ├── DepthMap.tsx                 # day-30 "depth map" of features
│   ├── Whisper.tsx                  # ambient unlock-announcement bar
│   ├── TabsAhead.tsx                # makes the other tabs while nothing is touched, and lets them rest
│   ├── UnlockWatcher.tsx            # opens features from the counters, without drawing the root
│   ├── DayConqueredVariations.tsx   # "Eclipse" celebration variants
│   ├── CalendarPicker.tsx           # Gregorian + Shamsi date picker
│   ├── ColorPicker.tsx, ColorMixer.tsx  # ready-made colors, and mixing your own
│   ├── EmptyState.tsx               # empty places, each with its own drawing
│   ├── habits/                      # Habits UI: card, header, rows, editor, one file per sheet
│   ├── challenges/                  # Challenges UI: lists, card, page, editor, ledger, narrator, the lock in front
│   ├── tasks/                       # Tasks UI: card, feed rows, editor, one file per sheet
│   ├── deepwork/                    # Deep Work: session, host, strip, timer, picker, reflection
│   └── notes/                       # Notes UI (NoteEditor, LiveInput, PageTabs, DiaryView, SkyTile, VideoNoteRecorder)
├── lib/
│   ├── habitScore.ts                # single-source-of-truth habit scoring
│   ├── habitFeed.ts                 # the rows of the Habits tab (pure)
│   ├── rowKeeper.ts                 # rows that say the same stay the same objects (pure)
│   ├── intentRollover.ts            # a new day: open intents come to today (rules: intentRules.ts)
│   ├── recurrence.ts                # task next-occurrence engine (Node-checked)
│   ├── taskRules.ts                 # Today, urgency, order, chains, sweep, finishing a task (pure)
│   ├── taskFeed.ts                  # the rows of the Tasks tab (pure)
│   ├── taskActions.ts               # every change to a task or project
│   ├── taskNotifications.ts         # keeps OS reminders in line with the tasks
│   ├── deepWork.ts                  # the Deep Work clock (pure)
│   ├── challengeLog.ts              # a challenge's history, slips left out (pure)
│   ├── notificationTaps.ts          # opens what a tapped notification is about
│   ├── capsule.ts                   # sealed-note unlock math (shared by UI + export)
│   ├── unlocks.ts                   # progressive-unlock engine (features, thresholds)
│   ├── unlockTriggers.ts            # evaluates unlock conditions from store counters
│   ├── weeklyReview.ts              # end-of-week review window logic
│   ├── challengeChain.ts            # challenge chain / streak logic
│   ├── challengeNotifications.ts    # challenge reminders
│   ├── challengePresets.ts          # built-in challenge templates
│   ├── backup.ts                    # full export / import
│   ├── notesExport.ts               # markdown export
│   ├── notesRichText.ts             # markdown stripping, line-direction
│   ├── i18n/                        # tr(), Persian strings, dates, language switch
│   ├── rtl.ts                       # RTL detection + style helpers
│   ├── typography.tsx               # Text / TextInput and the Persian font (Dawn Sans)
│   ├── sanitize.ts                  # input sanitation
│   ├── notifChannels.ts             # Android notification channel IDs
│   └── timelineTheme.ts             # 3-mode color system (getTheme)
├── store/
│   └── useAppStore.ts            # Zustand store - all persisted state + migrations
├── scripts/                      # verify-persist-migration, verify-recurrence, find-unused-deps, etc.
├── assets/                       # fonts, images, icons
└── wake-plugin.js                # custom Expo config plugin
```

## Running Locally

```bash
npm install
npx expo start
```

Because the app uses native modules (notifee, MMKV, biometric auth, etc.), **Expo Go is not sufficient** - you'll need a development build:

```bash
npx expo run:android   # or run:ios
```

## Screenshots

| Habits (home) | Tasks | Challenges | Diary |
|---|---|---|---|
| ![Habits — the calm daily anchor](docs/screenshots/dawn-habits.png) | ![Tasks — projects, promises, deep work](docs/screenshots/dawn-tasks.png) | ![Challenges — multi-stage goals](docs/screenshots/dawn-challenges.png) | ![Diary — your days, gathered](docs/screenshots/dawn-diary.png) |

## Author

Hamed Nasrabadi - Statistics student at the University of Tehran.
