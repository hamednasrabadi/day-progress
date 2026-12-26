/**
 * Theme + small color helpers shared across Timeline + Habits.
 *
 * Why a separate file: theme used to live inside the 4000-line index.tsx; both
 * Habits and the extracted Timeline components need access. Pulling it out
 * makes them sibling consumers of the same module instead of one importing
 * from the other.
 */

export type Theme = {
  bg: string;
  surface: string;
  border: string;
  textMain: string;
  textSub: string;
  danger: string;
  success: string;
  freeze: string;
  /** The active tab, "new" dots, quiet highlights. */
  accent: string;
  /** Strength below 50 and below 80; from 80 on it takes the "strong" color. */
  strength: [early: string, building: string];
  isDark: boolean;
};

// Three app themes: a calm light, a softened "graphite" dark (the old pure-black
// #000 read as too harsh), and a VSCode-ish deep-navy "blue". blue counts as a
// dark theme (isDark: true) so status bars and every isDark branch behave.
export type ThemeMode = 'light' | 'dark' | 'blue' | 'sovereign';

export function getTheme(mode: ThemeMode | boolean): Theme {
  // Tolerate the legacy boolean (true→dark, false→light) so any caller that
  // hasn't moved to themeMode yet keeps working during the migration.
  const m: ThemeMode = mode === true ? 'dark' : mode === false ? 'light' : mode;
  switch (m) {
    case 'sovereign':
      // Hidden easter-egg theme: obsidian, with amethyst kept for what is active. The ground is
      // almost black and the status colors are a shade softer, so nothing outshines the accent.
      // Only awakened by going far beyond the Challenges unlock conditions; not selectable in
      // Settings until then.
      return { bg: '#0E0B15', surface: '#191424', border: '#2E2740', textMain: '#F1EDF8', textSub: '#A398B8', danger: '#F2708A', success: '#3CC99A', freeze: '#E2B15C', accent: '#B18CF5', strength: ['#8F86E0', '#C3A6F7'], isDark: true };
    case 'blue':
      return { bg: '#0B1A2B', surface: '#122A40', border: '#1E3A52', textMain: '#E8F0F8', textSub: '#7FA0BC', danger: '#F43F5E', success: '#10B981', freeze: '#F59E0B', accent: '#82AAFF', strength: ['#818CF8', '#22D3EE'], isDark: true };
    case 'dark':
      return { bg: '#121214', surface: '#1C1C20', border: '#2C2C30', textMain: '#F4F4F5', textSub: '#8A8A92', danger: '#F43F5E', success: '#10B981', freeze: '#F59E0B', accent: '#3B82F6', strength: ['#818CF8', '#22D3EE'], isDark: true };
    default:
      return { bg: '#F8F9FA', surface: '#FFFFFF', border: '#E5E5EA', textMain: '#111111', textSub: '#888888', danger: '#F43F5E', success: '#10B981', freeze: '#F59E0B', accent: '#3B82F6', strength: ['#4F46E5', '#0E7490'], isDark: false };
  }
}

/**
 * Convert a hex string (`#RRGGBB`) plus alpha 0..1 to an `rgba()` string.
 * Used everywhere we need translucent versions of theme/accent colors.
 */
export function hexToRgba(hex: string, a: number): string {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${a})`;
}

/**
 * Darken a hex color by `amount` (0..1). Used for the active-block progress
 * fill — same family as the slab color, stronger weight.
 */
export function darken(hex: string, amount: number): string {
  const h = hex.replace('#', '');
  const r = Math.max(0, Math.floor(parseInt(h.slice(0, 2), 16) * (1 - amount)));
  const g = Math.max(0, Math.floor(parseInt(h.slice(2, 4), 16) * (1 - amount)));
  const b = Math.max(0, Math.floor(parseInt(h.slice(4, 6), 16) * (1 - amount)));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

// Cool-ascent strength scale: indigo (early) → cyan (building) → the "strong" color at
// 80+. The accents belong to the theme: brighter on dark backgrounds, deepened on light so
// the small score text stays legible. `strong` is whatever the caller wants on top: the
// habit's own color on per-habit views, the success green on aggregate scores.
export function strengthColor(score: number, theme: Pick<Theme, 'strength'>, strong: string): string {
  return score >= 80 ? strong : theme.strength[score >= 50 ? 1 : 0];
}
