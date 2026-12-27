# Dawn performance follow-up

Baseline: `6be5113` ([first audit](performance-audit.md)). Four items: the `sync_news` migration, start and bundle, long lists, widget payloads. Screens, gestures, settings, stored data and visual tokens are unchanged, and no dependency was added or removed. Nothing here is a store release or a signed update.

## 1. Migration

`supabase/migrations/20261227000000_sync_news.sql` was applied to the Dawn project (`vfechzdkkhektcmammkh`) on 26 Dec 2026 through the documented route (`supabase db push`), unchanged (SHA-256 `d2e7897a…eecc5`). Before: the ledger had exactly the six earlier migrations, all 15 tables had `user_id`, `seq` and their `(user_id, seq)` index, and the file ran in a transaction that was rolled back. After: the ledger has it, nothing is pending, the function's text matches the file, it runs with the caller's rights, `authenticated` may call it and `anon` may not (a signed-out request over REST gets 42501).

An idle round is now one request instead of 15. That count comes from `scripts/verify-sync.mjs`; there were no accounts in the project, so it has not been watched with a signed-in phone. To take it back: `drop function public.sync_news();` and `supabase migration repair --status reverted 20261227000000`. The app then falls back to the 15 reads by itself.

## 2. Start and bundle

- **One icon set.** Dawn uses Feather only, but `@expo/vector-icons` was imported by its front door, which brings the glyph tables and font files of every set. All 87 files import `@expo/vector-icons/Feather`; ESLint refuses the other form.
- **Own files run when first used** (`metro.config.js`): sheets, editors, backup with jszip and the other tabs no longer run before Habits shows. React Native's own default; Expo leaves it off. Libraries keep Expo's behaviour, because `react-native-worklets` relies on the order of its imports (with them included, the web export failed).
- **What relied on running early** still does: `app/_layout.tsx` imports `lib/sync` without a name, so changes the app makes by itself are marked from the first moment. `scripts/verify-startup.mjs` guards this.
- **The Supabase client** is made one second after the start, together with the first look at the data. Whether a build has accounts is now a question to `lib/cloud.ts`, which does not load it.

| | Before | After |
|---|---:|---:|
| Android JavaScript, minified | 5,899 KB | 5,486 KB |
| … gzip | 1,525 KB | 1,389 KB |
| Android Hermes bytecode (as shipped) | 5,369 KB | 5,080 KB |
| iOS Hermes bytecode (as shipped) | 5,366 KB | 5,078 KB |
| Fonts, sounds and images in the bundle | 4,269 KB | 248 KB |
| Modules run up to the first screen, Android bundle | 2,039 | 1,367 |
| Their code | 4,484 KB | 2,566 KB |
| Loading them, V8 interpreter only, median of 11 | 447 ms | 311 ms |
| Web: start of the script to the first habit on screen, median of 9 | 558 ms | 512 ms |
| … with 4× CPU throttling | 2,756 ms | 2,504 ms |

KB are 1,000 bytes, except "their code" (1,024). The module rows load the real Android bundle in Node with stand-ins for the native modules, and count the files the first render asks for as well. They compare the two bundles; they are not a phone's start time.

**The 200 ms goal is not shown.** No phone was measured. In the browser the first habit is still at about half a second on this machine, mostly inside react-dom and react-native-web, which a phone does not have.

Left alone on purpose: the store stays one JSON text. Splitting the notes off would shorten reading it, but a build from before would then open without them. `react-native-iap` is unused scaffolding named in the README; it adds nothing to the JavaScript, and `react-native-mmkv` needs `react-native-nitro-modules`, which is not a direct dependency, so removing it wants a native build to prove it.

## 3. Long lists

The Tasks feed, Notes and the diary were already drawn by FlashList. What drew every row was behind them:

- **Storage of Tasks and Notes, and the folder sheet** use `components/SheetList.tsx`, a FlashList inside the same bottom sheet. An open archived folder is a flat run of rows (`lib/taskStorage.ts`). A folder with more than 40 tasks gets its two heights up front; one that measures its list has to draw all of it.
- **"Add to today" and Chain** draw 40 rows and add 40 more long before the end is reached.
- **Closed sheets** no longer filter and sort on every change.
- **The Tasks feed** groups folders and chains in one pass. Its result is byte for byte the same.
- **Notes** keeps separate cells for sealed capsules.
- Fixed on the way: a folder with 199 of 200 tasks done was offered for archiving in its sheet, because 99.5% rounds to 100.

300 items per list, web build:

| | Before | After |
|---|---:|---:|
| Components mounted, Tasks trash | 6,115 | 655 |
| Components mounted, Tasks archive | 6,006 | 558 |
| Components mounted, Notes storage | 7,632 | 689 |
| Longest freeze opening them, 4× throttling | 0.8 to 1.0 s | 0.2 to 0.3 s |
| Elements added by a folder of 300 | 1,600 | 250 |
| Elements added by an open archived folder of 300 | 901 | 185 |
| Rows in "Add to today" on opening, 500 to choose from | 500 | 40 |
| Building the Tasks feed, 1,500 tasks | 13.5 ms | 5.8 ms |

Screenshots of these sheets before and after are identical (Persian and English), and so are the four tabs and the diary in light and dark. Eighteen checks per language pass in the browser: restore, delete with its question, ticking, scrolling to the last of 300, the picker's last row.

## 4. Widgets (Android)

There is no iPhone widget in the app, so there is no iOS payload.

The lists travel apart from each other, and only when they changed (`merge`). Each text, item and row is written once, and a day names its rows (`lib/widgetParts.ts`). The phone keeps the parts apart and takes only today's rows apart to draw (`Day.kt`).

| Bytes over the bridge, four-month demo data | Before | After |
|---|---:|---:|
| First time | 30,921 | 15,210 |
| A habit ticked | 30,922 | 1,405 |
| A task ticked | 30,950 | 7,562 |
| An intent ticked | 29,286 | 5,001 |
| Another theme | 30,950 | 629 |

| Median time | Before | After |
|---|---:|---:|
| Reading it for one draw (desktop JVM) | 0.42 ms | 0.15 ms |
| Preparing it after a habit tick (V8, optimizers off) | 2.9 ms | 2.1 ms |
| Preparing it after a task tick (same) | 5.3 ms | 6.1 ms |

A task tick costs a little more JavaScript and saves three quarters of the bytes.

**Old and new together.** This code on a phone build without `merge` sends exactly the old text. A phone build with it still reads what an older app left, until the app is opened. Each hand-over names the version it builds on; when the phone has another, it refuses and gets everything. Data and waiting ticks change in one commit, as before, so ticks made offline and taking one back work as they did.

Gradle compiles the widget module in the generated Android project (`:dawn-widget:compileReleaseKotlin`, with Expo's and React Native's real code). Run on a desktop JVM: 330 days read from both forms are the same, waiting ticks included, and the store's steps (app update, refused change, only seen ticks dropped, back to an old app). `scripts/verify-widget.mjs` runs all its checks against both kinds of phone.

## Checks

`npm run verify` (14 scripts), `npx tsc --noEmit`, `npm run lint` (0 errors, the same 25 warnings), production exports for Android and iOS. In the browser, both languages: habit, task and challenge created, diary opened, no exceptions.

## Not measured, and what to try

- A phone: start time, frame rate, memory, what the launcher does with the widgets, Xiaomi and Samsung included.
- A whole APK of this state: this machine does not have the memory for the C++ part next to what else runs on it.
- iOS native: no Mac here. Only the JavaScript bundle was made.
- On an Android phone, with a new build over the old one: the widgets still show the old data before the first opening; then tick a habit, a task and an intent with the app closed, take one back, and open the app. Pull a long storage sheet down from its top, and drag a long folder sheet from 90% to full height. Sign in, wait a minute, and look for one `sync_news` request per minute.
