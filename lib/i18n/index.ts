/**
 * i18n: English + Persian, dependency-free.
 *
 *   tr('Close the week')                     static text
 *   tr('{n} days left', { n: 3 })            placeholders
 *   tr('rating|Off')                         same English, different meaning:
 *                                            the part before "|" is a context
 *                                            tag, English shows only "Off"
 *
 * The English text IS the key, so screens stay readable and English can never
 * drift from the source. Persian lives in ./fa.ts; anything missing there falls
 * back to English. `npm run verify` fails on a missing or orphaned entry.
 *
 * THE LANGUAGE IS CONSTANT FOR THE LIFE OF THE JS RUNTIME. React Native fixes
 * layout direction when a surface starts, so switching en <-> fa has to reload
 * the bundle anyway (setLanguage does). That is why tr() is a plain function and
 * not a hook: it is safe at module scope, in notification bodies and inside
 * memoized rows, with nothing to subscribe to.
 *
 * Stored data never goes through tr() on the way IN when code compares it
 * (weekday keys, priorities, statuses): keep the English key in the store and
 * translate at render.
 */
import { I18nManager, Platform } from 'react-native';
import { reloadAppAsync } from 'expo';
import { createMMKV } from 'react-native-mmkv';
import { fa } from './fa';

export type Language = 'en' | 'fa';

// Its own MMKV instance: read synchronously before the zustand store exists,
// and deliberately not part of backups (a language is a device preference).
const localeStorage = createMMKV({ id: 'dawn-locale' });
const LANGUAGE_KEY = 'language';
const DIRECTION_ATTEMPT_KEY = 'directionAttempt';

function readLanguage(): Language {
  // The static web export evaluates modules in Node, where storage throws.
  try {
    return localeStorage.getString(LANGUAGE_KEY) === 'fa' ? 'fa' : 'en';
  } catch {
    return 'en';
  }
}

export const LANG: Language = readLanguage();
export const IS_FA = LANG === 'fa';

// What the layout engine is ACTUALLY doing, which is what style helpers must
// follow. It only differs from IS_FA if the platform refused the direction.
export const IS_RTL: boolean = Platform.OS === 'web' ? IS_FA : I18nManager.isRTL;

// ─── TEXT ───
export type TrParams = Record<string, string | number | null | undefined>;

export function tr(key: string, params?: TrParams): string {
  const text = IS_FA ? fa[key] : undefined;
  const template = text ?? key.slice(key.indexOf('|') + 1);
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name) => {
    const value = params[name];
    if (value === undefined || value === null) return name in params ? '' : match;
    return typeof value === 'number' ? num(value) : value;
  });
}

/**
 * A caught error as a sentence. System messages are always English, so Persian
 * leads with its own sentence and keeps the original after it for bug reports.
 */
export function errorText(error: any, fallback: string): string {
  const detail: string = error?.message || '';
  if (!IS_FA) return detail || fallback;
  return detail ? `${fallback} (\u2066${detail}\u2069)` : fallback;
}

// ─── NUMBERS ───
const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

/** Digits in the UI language. Also takes ready-made strings ("08:30", "2026-12-24"). */
export function num(value: number | string | null | undefined): string {
  'worklet';
  const s = value === null || value === undefined ? '' : String(value);
  return IS_FA ? s.replace(/[0-9]/g, (d) => FA_DIGITS[Number(d)]) : s;
}

export function percentText(value: number | string): string {
  'worklet';
  return IS_FA ? `${num(value)}٪` : `${value}%`;
}

/** One decimal at most: "1.6" / "۱٫۶", "2" / "۲". */
export function decimal(value: number): string {
  const s = String(Math.round(value * 10) / 10);
  return IS_FA ? num(s).replace('.', '٫') : s;
}

/** "+5" / "-5". The isolate keeps the sign left of the digits inside RTL text. */
export function signed(value: number): string {
  const s = value > 0 ? `+${value}` : `${value}`;
  return IS_FA && value !== 0 ? `\u2066${num(s)}\u2069` : num(s);
}

/** "3/10". Persian reads a slash between digits as a decimal point, so it says "3 of 10". */
export function ratio(current: number | string, target: number | string, slash = '/'): string {
  return IS_FA ? `${num(current)} از ${num(target)}` : `${current}${slash}${target}`;
}

/** Persian keyboards type ۰-۹ (and Arabic ones ٠-٩); parsers and stored values want 0-9. */
export function toLatinDigits(text: string): string {
  return text
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

export const LIST_SEPARATOR = IS_FA ? '، ' : ', ';
/** Between two facts on one line. A middle dot next to ۰-۹ looks like a zero. */
export const DOT = IS_FA ? '، ' : ' · ';

// ─── SWITCHING ───
function applyNativeDirection(rtl: boolean) {
  // Both flags on purpose: allowRTL(false) keeps the English UI left-to-right on
  // a phone whose system language is Persian or Arabic.
  I18nManager.allowRTL(rtl);
  I18nManager.forceRTL(rtl);
}

async function reload() {
  if (Platform.OS === 'web') {
    (globalThis as any).location?.reload();
    return;
  }
  await reloadAppAsync('Language changed');
}

/**
 * Persist the language, set the layout direction, restart the JS bundle.
 * Safe mid-session: every store write is a synchronous MMKV write, and a running
 * Deep Work timer is a stored start timestamp, so it carries on where it was.
 */
export async function setLanguage(next: Language): Promise<void> {
  if (next === LANG) return;
  localeStorage.set(LANGUAGE_KEY, next);
  localeStorage.remove(DIRECTION_ATTEMPT_KEY);
  if (Platform.OS !== 'web') applyNativeDirection(next === 'fa');
  await reload();
}

/**
 * Startup check: bring the native direction in line with the language, e.g. an
 * English UI on a Persian-locale phone. Reloads at most once per language, so a
 * platform that refuses the direction can never cause a restart loop.
 */
export function syncLayoutDirection(): void {
  if (Platform.OS === 'web' || I18nManager.isRTL === IS_FA) return;
  if (localeStorage.getString(DIRECTION_ATTEMPT_KEY) === LANG) return;
  localeStorage.set(DIRECTION_ATTEMPT_KEY, LANG);
  applyNativeDirection(IS_FA);
  reload().catch(() => {});
}
