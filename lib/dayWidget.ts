/**
 * The home screen widget: today's done and total in a ring. The phone's side is
 * modules/dawn-widget, Android only. It draws without this code running, so it is given the
 * coming days too and turns to the next one at midnight by itself. Only counts, colours and
 * two phrases leave the app; no title of a habit or task ever stands on the home screen.
 */
import { AppState } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import { useAppStore } from '../store/useAppStore';
import { addDays, getFormatDateStr } from './days';
import { dayProgress } from './dayProgress';
import { IS_FA, num, tr } from './i18n';
import { getTheme } from './timelineTheme';

// Missing on iPhone, on the web and in a build older than this code.
const native = requireOptionalNativeModule<{ show(data: string): Promise<void> }>('DawnWidget');

/** Left unopened for longer than this, the widget shows a dash instead of a guess. */
const DAYS_AHEAD = 14;

function widgetData(): string {
  const state = useAppStore.getState();
  const today = getFormatDateStr();
  const days = Object.fromEntries(Array.from({ length: DAYS_AHEAD }, (_, i) => {
    const day = addDays(today, i);
    const { done, total } = dayProgress(state, day);
    return [day, [done, total]];
  }));
  const { surface, border, accent, success, textMain, textSub } = getTheme(state.themeMode);
  return JSON.stringify({
    days, ground: surface, track: border, arc: accent, full: success, text: textMain, sub: textSub,
    font: IS_FA ? 'xml_dawn_sans' : 'xml_dawn_latin', digits: num('0123456789'),
    of: tr('widget|of {total}'), spoken: tr('{done} of {total} done today'),
  });
}

const SOURCES = ['habits', 'tasks', 'projects', 'themeMode'] as const;

/** Keeps the widget in step for as long as the app lives. Returns how to stop. */
export function watchDayWidget(): () => void {
  if (!native) return () => {};
  let timer: ReturnType<typeof setTimeout> | null = null;
  let shown = '';
  const flush = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    const data = widgetData();
    if (data === shown) return;
    shown = data;
    native.show(data).catch((e) => { shown = ''; console.warn('The widget could not be updated', e); });
  };
  const stopStore = useAppStore.subscribe((s, before) => {
    if (SOURCES.every(key => s[key] === before[key])) return;
    // Timers stand still while the app is out of sight.
    if (AppState.currentState === 'active') timer ??= setTimeout(flush, 250); else flush();
  });
  // Coming back moves the days on. Leaving: don't wait, the home screen is what comes next.
  const app = AppState.addEventListener('change', (state) => { if (state === 'active' || timer) flush(); });
  flush();
  return () => { stopStore(); app.remove(); if (timer) clearTimeout(timer); };
}
