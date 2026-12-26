# Dawn performance audit

Baseline: `fd907b2`. Scope: Dawn only. This change keeps the app's screens, gestures, settings and visual tokens. No data format or storage key was changed, and no dependencies were added.

## What changed

- **Habits:** the editor, storage sheet and detail page no longer rebuild inside the list's render. Typing stays in the editor, and the detail page reads the current habit when it changes. Reminder verification follows reminder edits and app focus rather than every tick.
- **Tasks:** FlashList rows keep their identities when their display values haven't changed, including across minute ticks. The open card receives just the project name it displays, not a freshly allocated project list. Updated chains, urgency and lateness still render.
- **Circles:** unchanged feed responses preserve the list and skip saving it; a background refresh no longer toggles an unused loading state or flashes away the last error. Existing Realtime refresh and the polling fallback stay in place. Closing the watch removes its channels and pending refresh timer.
- **Widgets and persistence:** the widget builds the plan once per day and can reuse its task rows across a habit tick. Store writes keep the original JSON format, reusing serialization for unchanged slices; no-op actions skip writes. Reminder reconciliation skips unchanged schedules when no alarm is held, but still reconciles on foreground and preserves snooze handling.
- **Notes and diary:** Notes subscribes only to its own store fields, defers search results behind typing and caches normalized text by note version. The editor no longer sorts all notes to check whether one has pages. The diary separates calendar movement from page rendering. Time-sensitive labels use a shared minute clock instead of a timer per surface.
- **Settings and animation:** typing a profile name no longer rebuilds the settings rows. The Challenges hero's animated loops stop on blur/background and restart when visible. The minimized Deep Work session no longer runs an additional clock for the hidden full-screen timer. Recycled habit cards clear long-press timers.
- **Correctness:** exact Shamsi challenge deadlines use the shared calendar conversion. The old private conversion chose the wrong Gregorian date for 1,829 dates in the tested Shamsi 1400–1420 range. The patch doesn't rewrite previously saved deadlines. Date-only captions and the diary picker update after midnight without restarting the app. Date-locked capsules still check the real unlock time before opening.

## Supabase

`supabase/migrations/20261227000000_sync_news.sql` adds a read-only, invoker-rights RPC that reports each table's latest sequence for the caller. An idle round goes from 15 table requests to one RPC **after the migration is applied**; a round with changes fetches only the affected tables, with the existing habit/log ordering rule. Older servers keep the previous pull path after one missing-function response per app launch. The migration is separate from shipping the mobile app.

The existing `(user_id, seq)` index served the sampled delta read and the new max-sequence lookup in the rolled-back database test (30,500 synthetic tasks). The RPC returned the expected sequence under the signed-in test role and was unavailable to the anonymous role. Its table reads are scoped by an explicit caller predicate as well as RLS. This is a checked query-plan sample, not a blanket assertion that every workload or future query avoids a scan.

## Matched profiling results

Chromium release-mode web bundle, Persian, 412 × 892, four-month synthetic demo data. Before and after used the same scripted interactions. The typing, scrolling and tap scenarios used 6× CPU throttling. Counts are committed React component renders (not unique component names), except the last row, which is JavaScript `requestAnimationFrame` requests.

| Scenario | Before | After |
|---|---:|---:|
| Tick a task | 822 | 533 |
| Add a task with Enter | 530 | 204 |
| Minute boundary on Tasks | 251 | 23 |
| Type in the habit editor | 7,272 | 5,496 |
| Type a Notes search | 2,824 | 196 |
| Scroll the diary | 6,296 | 2,404 |
| Type a profile name | 716 | 532 |
| Two idle seconds on Habits after leaving Challenges | 242 | 0 |

In that run, JSON stringify time after a quick add was 11.6 → 4.1 ms on the throttled browser. The rendered theme itself still has to update all its colors, and opening Settings rendered the same number of components. The Challenge editor's render count was unchanged. Individual input timings were mixed (for example the habit tick's worst recorded input event increased); these runs are diagnostics, not device latency or frame-rate guarantees.

A separate Node run with optimization tiers disabled (three sets of 25 samples, median of the run medians) measured 14-day widget preparation at 8.24 → 1.89 ms after a habit tick and 7.35 → 4.85 ms after a task tick. A flushed store save took 1.20 → 0.51 ms. These use stand-ins for native storage and the widget, so they measure JS preparation rather than the Android bridge or launcher.

## Verification and follow-ups

Run `npm run verify`, `npx tsc --noEmit` and `npm run lint`. Added regressions cover persisted JSON equivalence, unchanged task row identity, idle sync request count, changes arriving between a sync probe and pull, unchanged Circles feeds and unchanged reminder plans. Existing widget, recurrence, notes, habit, task, challenge, notification and translation checks still run. All 13 verification scripts and the TypeScript check passed; lint had 0 errors and 25 warnings. The bilingual web smoke test created a habit, added a task, created a challenge, and opened the diary in both languages without application exceptions. Expo exported the Android and iOS JavaScript bundles and Gradle built the Android release APK.

On a physical phone, try ticking habits rapidly and holding/swiping a card, opening a personal/shared folder and editing a task, taking a widget tick back while the app is closed, and typing in Profile/Settings. Check on both refresh rates on a build with the same device settings, and use Android FrameTimeline or Instruments for a frame-time distribution. A simulator or browser run cannot establish locked 60/120 fps or zero drops across devices.

Known issue left unchanged: Challenges trash advertises 30-day auto-purge but no automatic deletion path was found. No destructive retention change was made as part of this pass.
