/**
 * The home screen widgets: today's count in a ring, the plan, the tasks and the habits. The
 * phone's side is modules/dawn-widget, Android only. It draws without this code running, so it
 * is given the coming days too and turns to the next one at midnight by itself. What is ticked
 * there shows at once and waits in a list, which is worked off here: right away in the
 * background (lib/widgetBackground.ts), or when the app opens.
 *
 * Titles go along unless "Names on widgets" is off; then only counts, colours and icons do.
 */
import { AppState } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import { Feather } from '@expo/vector-icons';
import { useAppStore } from '../store/useAppStore';
import { addDays, getFormatDateStr } from './days';
import { IS_FA, num, tr } from './i18n';
import { getTheme } from './timelineTheme';
import { planOn, widgetLists } from './widgetLists';
import { applyTicks, type WidgetTick } from './widgetTicks';

type NativeWidget = {
  /** Keeps the data, drops every tick up to `seen` and draws. */
  show(data: string, seen: number): Promise<void>;
  /** The ticks that wait, oldest first. */
  ticks(): string;
  /** What was tapped to open the app, once. */
  takeTap(): string | null;
};
// Missing on iPhone, on the web and in a build older than this code.
const native = requireOptionalNativeModule<NativeWidget>('DawnWidget');

/** Whether this phone can have widgets at all. */
export const WIDGETS = !!native;

/** Left unopened for longer than this, the widgets ask to open the app instead of guessing. */
const DAYS_AHEAD = 14;

const words = () => ({
  of: tr('widget|of {total}'), spoken: tr('{done} of {total} done today'), count: tr('widget|{done} of {total}'),
  plan: tr('widget|Plan for today'), tasks: tr("widget|Today's tasks"), habits: tr('Habits'),
  noPlan: tr("What's today for?"), noTasks: tr('widget|No tasks for today.'), noHabits: tr('widget|No habits today.'),
  planDone: tr("widget|Today's plan is done."), day: tr('day'), days: tr('days'),
  open: tr('widget|Open Dawn to see today here.'), add: tr('NEW TASK'), later: tr('Move to tomorrow'), done: tr('Done'),
});

function widgetData(): string {
  const today = getFormatDateStr();
  const all = useAppStore.getState();
  // Older intents are a record: nothing of them comes to a day ahead.
  const from = all.intentsRolledOn && all.intentsRolledOn < today ? all.intentsRolledOn : addDays(today, -1);
  const state = { ...all, intents: all.intents.filter(i => i.date >= from) };
  const dates = Array.from({ length: DAYS_AHEAD }, (_, i) => addDays(today, i));
  const plans = dates.map(day => planOn(state, day));
  const days = Object.fromEntries(dates.map((day, i) => [day, widgetLists(state, day, plans[i])]));
  const listed = (kind: 'tasks' | 'habits') => { const ids = new Set(dates.flatMap(day => days[day][kind].map(([id]) => id))); return <T extends { id: string }>(item: T) => ids.has(item.id); };
  const name = (title: string) => (state.widgetNames ? title : null);
  const { bg, surface, border, accent, success, danger, freeze, textMain, textSub } = getTheme(state.themeMode);
  return JSON.stringify({
    days,
    plan: Object.fromEntries(plans.flat().map(i => [i.id, [name(i.label)]])),
    tasks: Object.fromEntries(state.tasks.filter(listed('tasks')).map(t => [t.id, [name(t.text), t.color]])),
    habits: Object.fromEntries(state.habits.filter(listed('habits')).map(h => [h.id, [name(h.title), h.color, Feather.glyphMap[h.icon as keyof typeof Feather.glyphMap] ?? 0, h.targetCount]])),
    ground: surface, page: bg, track: border, arc: accent, full: success, text: textMain, sub: textSub, danger, rest: freeze,
    font: IS_FA ? 'xml_dawn_sans' : 'xml_dawn_latin', digits: num('0123456789'), rtl: IS_FA, words: words(),
  });
}

let shown = '';
let seen = 0;
let taking = false;

/** Does what was ticked on the home screen. True when there was something. */
function takeTicks(): boolean {
  const waiting = (JSON.parse(native!.ticks()) as WidgetTick[]).filter(t => t.n > seen);
  if (!waiting.length) return false;
  taking = true;
  try { applyTicks(waiting); } finally { taking = false; }
  seen = waiting.at(-1)!.n;
  return true;
}

/** Takes the ticks that wait and brings the widgets in step. Safe to call at any time. */
export async function updateWidgets(): Promise<void> {
  // Doing a tick changes the store, which asks for this again.
  if (!native || taking) return;
  const ticked = takeTicks();
  const data = widgetData();
  if (data === shown && !ticked) return;
  shown = data;
  try { await native.show(data, seen); } catch (e) { shown = ''; console.warn('The widgets could not be updated', e); }
}

/** Reports what was tapped on a widget to open the app. Returns how to stop. */
export function listenForWidgetTaps(tapped: (tap: { target: '/habits' | '/todo'; item: string | null; at: number }) => void): () => void {
  if (!native) return () => {};
  const take = () => { const tap = native.takeTap(); if (tap) tapped(JSON.parse(tap)); };
  take();
  const app = AppState.addEventListener('change', (state) => { if (state === 'active') take(); });
  return () => app.remove();
}

const SOURCES = ['habits', 'tasks', 'projects', 'intents', 'challenges', 'themeMode', 'widgetNames'] as const;

/** Keeps the widgets in step for as long as the app lives. Returns how to stop. */
export function watchDayWidget(): () => void {
  if (!native) return () => {};
  let timer: ReturnType<typeof setTimeout> | null = null;
  const flush = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    void updateWidgets();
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
