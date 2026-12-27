/**
 * Small things every part of the Notes tab uses: theme colours, moods, date and
 * duration labels.
 */
import type { CalendarSystem } from '../../store/useAppStore';
import { num, tr } from '../../lib/i18n';
import { GREGORIAN_MONTHS_SHORT, SHAMSI_MONTHS, dayMonth } from '../../lib/i18n/dates';
import { daysSince } from '../../lib/diaryDate';
import { g2j } from '../../lib/shamsi';
import { MOOD_ACCENT } from './skyTile';
import { getTheme as baseTheme, type Theme as BaseTheme, type ThemeMode } from '../../lib/timelineTheme';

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

export type Theme = BaseTheme & { focusText: string };
const FOCUS_TEXT: Record<ThemeMode, string> = { light: '#333333', dark: '#DDDDDD', blue: '#D8E6F4', sovereign: '#E2DBEE' };
/** The app's theme with the violet the Notes tab uses for its accent. */
export const getTheme = (mode: ThemeMode): Theme => {
  const base = baseTheme(mode);
  return { ...base, accent: mode === 'sovereign' ? base.accent : artAccent, focusText: FOCUS_TEXT[mode] };
};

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
// entries by. A note stores the id. Heavy to loved: the last one in a row is the loved one.
// The day shows as a SkyTile; `color` is the accent for lines and washes.
export const MOOD_OPTIONS: MoodOption[] = [
  { id: 'moon',        label: tr('Heavy'),  icon: 'moon',           color: MOOD_ACCENT.moon },
  { id: 'cloud-rain',  label: tr('Rough'),  icon: 'cloud-rain',     color: MOOD_ACCENT['cloud-rain'] },
  { id: 'cloud',       label: tr('Calm'),   icon: 'cloud',          color: MOOD_ACCENT.cloud },
  { id: 'sun',         label: tr('Bright'), icon: 'sun',            color: MOOD_ACCENT.sun },
  { id: 'heart',       label: tr('Loved'),  icon: 'heart',          color: MOOD_ACCENT.heart },
];
export const moodById = (id?: string | null): MoodOption | undefined => MOOD_OPTIONS.find((m) => m.id === id);

export type Paper = { bg: string; raised: string; soft: string; ink: string; sub: string; faint: string; line: string; accent: string; onAccent: string };
/** The diary's colors, the same as Dawn's: white and blue-grey by day, navy by night. The sky of each day is the colour. */
export const paperOf = (dark: boolean): Paper => (dark
  ? { bg: '#0B1A2B', raised: '#122A40', soft: '#0F2338', ink: '#E8F0F8', sub: '#8FAAC4', faint: '#7F9BB7', line: '#1E3A52', accent: '#82AAFF', onAccent: '#0B1A2B' }
  : { bg: '#F8F9FA', raised: '#FFFFFF', soft: '#EEF1F5', ink: '#101418', sub: '#5F6B7A', faint: '#646F7F', line: '#E5E7EB', accent: '#2863D0', onAccent: '#FFFFFF' });
/** The same as a theme, for the parts the notes use too. */
export const paperTheme = (C: Paper) => ({ bg: C.bg, surface: C.raised, border: C.line, textMain: C.ink, textSub: C.sub });
