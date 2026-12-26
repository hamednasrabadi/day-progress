/**
 * Defensive shape-normalization for persisted + imported data.
 *
 * Two paths feed external / old data into the live store:
 *   1. Hydration — the persist `migrate` in store/useAppStore.ts reads an old
 *      MMKV blob, possibly written by a much older build.
 *   2. Restore — applyBackup() in lib/backup.ts writes a parsed backup file's
 *      slices straight into the store with setState.
 *
 * Neither used to guarantee that array fields are actually arrays. A habit
 * missing `history`/`frequency`, or a note missing `content`/`status`, would
 * sail in and then throw the first time a renderer called `.length` / `.split`
 * / `.includes` on it — blanking the entire Habits or Notes tab. (habitScore.ts
 * is a shared source of truth, so one bad habit also took down the Challenges
 * tab.) These pure helpers coerce every crash-prone field back to a safe
 * default so malformed data can never reach a renderer.
 *
 * They only repair KNOWN data keys and pass everything else through untouched,
 * so it's safe to run sanitizeStateSlice over a whole persisted blob. Kept
 * dependency-free (no store import) so the store and lib/backup.ts can both use
 * it without a circular import.
 */

import { isHexColor } from './color';

const isObject = (v: any): boolean => !!v && typeof v === 'object' && !Array.isArray(v);
const strArray = (v: any): string[] => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);

// Coerce one habit's crash-prone array fields. Every other field is preserved.
// (frequency/history/restDays/skippedDays are typed string[] but old or foreign
// data may omit them — see lib/habitScore.ts, which reads all four.)
export function sanitizeHabit(h: any): any {
  if (!isObject(h)) return h; // non-objects are dropped by the array pass below
  return {
    ...h,
    history: strArray(h.history),
    restDays: strArray(h.restDays),
    skippedDays: strArray(h.skippedDays),
    frequency: strArray(h.frequency),
  };
}

// Coerce one note's crash-prone / disappear-prone fields. A v1 note that lacks
// `status` matches no feed filter and silently vanishes; one that lacks
// `content` crashes the card preview's stripAllMarkdown(...).split('\n').
export function sanitizeNote(n: any): any {
  if (!isObject(n)) return n;
  const out: any = { ...n };
  if (typeof out.content !== 'string') out.content = '';
  if (out.status !== 'active' && out.status !== 'archived' && out.status !== 'trash') out.status = 'active';
  if (typeof out.order !== 'number') out.order = typeof out.createdAt === 'number' ? out.createdAt : 0;
  // A broken date picker once saved NaN here, which storage turns into null.
  if ('entryDate' in out && !Number.isFinite(out.entryDate)) delete out.entryDate;
  if ('stickers' in out) out.stickers = strArray(out.stickers);
  return out;
}

// Coerce one task's and one project's array fields: the card and the feed read them directly.
export const sanitizeTask = (t: any): any => ({ ...t, subTasks: Array.isArray(t.subTasks) ? t.subTasks.filter(isObject) : [] });
export const sanitizeProject = (p: any): any => ({
  ...p,
  ...('sections' in p ? { sections: Array.isArray(p.sections) ? p.sections.filter(isObject) : [] } : {}),
  ...('icon' in p && typeof p.icon !== 'string' ? { icon: undefined } : {}),
});

// One weekly review. The lists and ratings came later; a page reads them directly.
export const sanitizeReflection = (r: any): any => ({
  ...r,
  text: typeof r.text === 'string' ? r.text : '',
  ...('labels' in r ? { labels: strArray(r.labels) } : {}),
  ...('stickers' in r ? { stickers: strArray(r.stickers) } : {}),
  ...('ratings' in r ? { ratings: isObject(r.ratings) ? r.ratings : {} } : {}),
});

export const NAME_LENGTH = 40;
/** The person's own name and avatar color. What is empty or broken is left out. */
export function sanitizeProfile({ name, color, ...rest }: any): any {
  const words = typeof name === 'string' ? [...name.trim()].slice(0, NAME_LENGTH).join('') : '';
  return { ...rest, ...(words ? { name: words } : {}), ...(isHexColor(color) ? { color } : {}) };
}

const SANITIZERS: Record<string, (item: any) => any> = { habits: sanitizeHabit, notes: sanitizeNote, tasks: sanitizeTask, projects: sanitizeProject };

// Slices that MUST be arrays of plain objects in the live store. The root app
// shell selects tasks/challenges and immediately .filter()s them, so a non-array
// here would crash every tab — not just one feed.
const ARRAY_KEYS = ['tasks', 'projects', 'habits', 'challenges', 'achievements', 'deepWorkSessions', 'intents', 'notes'] as const;
// Slices that must be a (date-keyed) object map.
const OBJECT_KEYS = ['dayLog', 'weeklyReflections'] as const;

/**
 * Return a shape-normalized copy of a partial state object. Only touches keys
 * that are PRESENT (absent keys stay absent so store defaults apply). Drops
 * non-object entries from array slices, runs the per-item sanitizer for habits,
 * notes, tasks and projects, and coerces a wrong-typed slice to [] / {}.
 */
export function sanitizeStateSlice(partial: any): any {
  if (!isObject(partial)) return partial;
  const out: any = { ...partial };
  for (const key of ARRAY_KEYS) {
    if (!(key in out)) continue;
    const arr = Array.isArray(out[key]) ? out[key].filter(isObject) : [];
    out[key] = SANITIZERS[key] ? arr.map(SANITIZERS[key]) : arr;
  }
  if ('customColors' in out) out.customColors = Array.isArray(out.customColors) ? out.customColors.filter(isHexColor) : [];
  for (const key of OBJECT_KEYS) {
    if (!(key in out)) continue;
    if (!isObject(out[key])) out[key] = {};
  }
  if ('weeklyReflections' in out) {
    out.weeklyReflections = Object.fromEntries(Object.entries(out.weeklyReflections).filter(([, r]) => isObject(r)).map(([k, r]) => [k, sanitizeReflection(r)]));
  }
  if ('profile' in out) out.profile = isObject(out.profile) ? sanitizeProfile(out.profile) : undefined;
  if ('pactHistory' in out && !Array.isArray(out.pactHistory)) delete out.pactHistory;
  return out;
}
