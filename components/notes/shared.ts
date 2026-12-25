/**
 * Small things every part of the Notes tab uses: theme colours, moods, date and
 * duration labels.
 */
import type { CalendarSystem } from '../../store/useAppStore';
import { num, tr } from '../../lib/i18n';
import { GREGORIAN_MONTHS_SHORT, SHAMSI_MONTHS, dayMonth } from '../../lib/i18n/dates';
import { daysSince } from '../../lib/diaryDate';
import { g2j } from '../../lib/shamsi';

export const artAccent = '#8B5CF6';

export function hexToRgba(hex: string, alpha: number): string {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

// The weekly-review group is saved by the Habits tab under a fixed key; every
// other group name is the user's own text and is shown untouched.
export const groupLabel = (group: string) => (group === 'weekly review' ? tr(group) : group);

export type Theme = { bg: string; surface: string; border: string; textMain: string; textSub: string; danger: string; success: string; focusText: string; accent: string; };
export function getTheme(mode: 'light' | 'dark' | 'blue' | 'sovereign'): Theme {
  switch (mode) {
    case 'sovereign':
      return { bg: "#120A22", surface: "#1E1538", border: "#342856", textMain: "#EAE5F5", textSub: "#988BBC", danger: "#F43F5E", success: "#10B981", focusText: "#DED5F1", accent: "#A855F7" };
    case 'blue':
      return { bg: "#0B1A2B", surface: "#122A40", border: "#1E3A52", textMain: "#E8F0F8", textSub: "#7FA0BC", danger: "#F43F5E", success: "#10B981", focusText: "#D8E6F4", accent: "#8B5CF6" };
    case 'dark':
      return { bg: "#121214", surface: "#1C1C20", border: "#2C2C30", textMain: "#F4F4F5", textSub: "#8A8A92", danger: "#F43F5E", success: "#10B981", focusText: "#DDDDDD", accent: "#8B5CF6" };
    default:
      return { bg: "#F8F9FA", surface: "#FFFFFF", border: "#E5E5EA", textMain: "#111111", textSub: "#888888", danger: "#F43F5E", success: "#10B981", focusText: "#333333", accent: "#8B5CF6" };
  }
}

export const formatDisplayDate = (ms: number, cal: CalendarSystem, withYear = true) => {
  const d = new Date(ms);
  if (cal === "shamsi") {
    const [jy, jm, jd] = g2j(d.getFullYear(), d.getMonth() + 1, d.getDate());
    return dayMonth(jd, SHAMSI_MONTHS[jm - 1], withYear ? jy : undefined);
  }
  return dayMonth(d.getDate(), GREGORIAN_MONTHS_SHORT[d.getMonth()], withYear ? d.getFullYear() : undefined);
};

/** A day without its year, unless it is not this year's. */
export const shortDate = (ms: number, cal: CalendarSystem): string => {
  const yearOf = (d: Date) => (cal === 'shamsi' ? g2j(d.getFullYear(), d.getMonth() + 1, d.getDate())[0] : d.getFullYear());
  return formatDisplayDate(ms, cal, yearOf(new Date(ms)) !== yearOf(new Date()));
};

/** The day of a diary entry on its date button. */
export const dayLabel = (ms: number, cal: CalendarSystem): string => {
  const days = daysSince(ms);
  return days === 0 ? tr('Today') : days === 1 ? tr('Yesterday') : shortDate(ms, cal);
};

/** "1:05" for 65 seconds, in the digits of the UI language. */
export const formatSeconds = (seconds: number): string => num(storedDuration(seconds));

/** The same, as an AudioMemo keeps it (always 0-9). */
export const storedDuration = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

export type MoodOption = { id: string; label: string; icon: 'heart' | 'sun' | 'cloud' | 'cloud-rain' | 'moon'; color: string };

// Five vibes rather than a happy-to-sad scale: atmospheres you can scan past
// entries by. A note stores the id.
export const MOOD_OPTIONS: MoodOption[] = [
  { id: 'heart',       label: tr('Loved'),  icon: 'heart',          color: '#F472B6' },
  { id: 'sun',         label: tr('Bright'), icon: 'sun',            color: '#FACC15' },
  { id: 'cloud',       label: tr('Calm'),   icon: 'cloud',          color: '#60A5FA' },
  { id: 'cloud-rain',  label: tr('Rough'),  icon: 'cloud-rain',     color: '#94A3B8' },
  { id: 'moon',        label: tr('Heavy'),  icon: 'moon',           color: '#A78BFA' },
];
export const moodById = (id?: string | null): MoodOption | undefined => MOOD_OPTIONS.find((m) => m.id === id);

export type Paper = { bg: string; raised: string; ink: string; sub: string; faint: string; line: string; accent: string; onAccent: string };
/** The diary's own colors, whatever the theme of the app: cream by day, candle-lit by night. */
export const paperOf = (dark: boolean): Paper => (dark
  ? { bg: '#17130E', raised: '#221B13', ink: '#EAE1D2', sub: '#9A8E7B', faint: '#6E6453', line: '#2E2619', accent: '#D9913F', onAccent: '#17130E' }
  : { bg: '#F4EEE1', raised: '#FBF7EE', ink: '#2A2420', sub: '#6F6555', faint: '#A89D8B', line: '#E4DBC9', accent: '#A6552B', onAccent: '#FFFFFF' });
/** The same as a theme, for the parts the notes use too. */
export const paperTheme = (C: Paper) => ({ bg: C.bg, surface: C.raised, border: C.line, textMain: C.ink, textSub: C.sub });
