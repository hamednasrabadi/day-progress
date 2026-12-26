/**
 * The app's springs, in one place, so everything that slides moves the same way. All of it
 * runs on the UI thread: a busy JS thread can't hold it back. With the phone's "reduce
 * motion" on, Reanimated goes straight to the end by itself.
 */
/** Sheets: quick, and they settle without a bounce you would notice. */
export const SHEET = { damping: 30, stiffness: 300, mass: 1 };
/** A sheet or page on its way out, in ms. */
export const LEAVE = 220;
/** The pill behind the chosen tab or chip: it overshoots by a hair. */
export const PILL = { damping: 26, stiffness: 340, mass: 0.8 };
/** A card opening into its page. It covers the screen, so it must not go past it. */
export const PAGE = { damping: 34, stiffness: 300, mass: 1, overshootClamping: true };
