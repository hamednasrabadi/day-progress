/**
 * Ready-made habits, added with one tap. The same rules as lib/challengePresets: say what is to
 * be done, promise nothing, and only what an ordinary day has room for.
 *
 * The icon is one the habit editor offers too, so an added habit can be edited like any other.
 */
import type { Habit, TimeBlock } from '../store/useAppStore';
import { IS_FA, tr } from './i18n';

export type TemplateCategory = 'morning' | 'focus' | 'health' | 'evening';

export type HabitTemplate = Pick<Habit, 'title' | 'icon' | 'color' | 'timeBlock' | 'frequency' | 'intervalDays' | 'targetCount' | 'unit'> & {
  id: string; category: TemplateCategory; description: string;
};

export const TEMPLATE_CATEGORIES: { id: TemplateCategory; label: string }[] = [
  { id: 'morning', label: tr('templates|Morning routine') },
  { id: 'focus', label: tr('templates|Focus') },
  { id: 'health', label: tr('templates|Health') },
  { id: 'evening', label: tr('templates|Evening') },
];

const ALL_DAYS = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
const WORK_DAYS = IS_FA ? ['Sat', 'Sun', 'Mon', 'Tue', 'Wed'] : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
const THREE_DAYS = IS_FA ? ['Sat', 'Mon', 'Wed'] : ['Mon', 'Wed', 'Fri'];
const TWO_DAYS = IS_FA ? ['Sun', 'Thu'] : ['Tue', 'Sat'];

type Extra = Partial<Pick<HabitTemplate, 'frequency' | 'intervalDays' | 'targetCount' | 'unit'>>;
const make = (category: TemplateCategory, timeBlock: TimeBlock, id: string, icon: HabitTemplate['icon'], color: string, title: string, description: string, extra: Extra = {}): HabitTemplate =>
  ({ id, category, timeBlock, icon, color, title, description, frequency: extra.intervalDays ? [] : ALL_DAYS, targetCount: 1, unit: '', ...extra });

export const HABIT_TEMPLATES: HabitTemplate[] = [
  make('morning', 'morning', 'water_first', 'droplet', '#40C8E0', tr('A glass of water'), tr('Right after waking up, before coffee or tea.')),
  make('morning', 'morning', 'make_bed', 'check-circle', '#AC8E68', tr('Make the bed'), tr('Two minutes, and one thing is already done.')),
  make('morning', 'morning', 'daylight', 'sun', '#FF9F0A', tr('Ten minutes of daylight'), tr('Outside or by an open window, in the first hour.')),
  make('morning', 'morning', 'stretch', 'activity', '#32D74B', tr('Stretch for five minutes'), tr('Neck, back and hips, slowly.')),
  make('morning', 'morning', 'three_things', 'edit-3', '#0A84FF', tr('Three things for today'), tr('Write down the three that matter most, before opening messages.')),
  make('morning', 'morning', 'phone_later', 'shield', '#5E5CE6', tr('No phone for the first half hour'), tr('It stays out of reach until you are up and ready.')),

  make('focus', 'morning', 'hardest_first', 'crosshair', '#FF453A', tr('The hardest task first'), tr('Start the workday with the one you would rather put off.'), { frequency: WORK_DAYS }),
  make('focus', 'morning', 'deep_block', 'target', '#5E5CE6', tr('One block of deep work'), tr('45 minutes on one thing, notifications off.'), { frequency: WORK_DAYS }),
  make('focus', 'afternoon', 'inbox_once', 'briefcase', '#AC8E68', tr('Empty the inbox once'), tr('One pass a day: answer it, file it or delete it.'), { frequency: WORK_DAYS }),
  make('focus', 'afternoon', 'review_notes', 'feather', '#66D4CF', tr('Go over what you learned'), tr('A short look back every three days keeps it from fading.'), { intervalDays: 3 }),
  make('focus', 'anytime', 'practice', 'code', '#32D74B', tr('Practice a skill'), tr('Half an hour of a language, an instrument or code, every other day.'), { intervalDays: 2 }),
  make('focus', 'evening', 'read_pages', 'book-open', '#FF9F0A', tr('Read 20 pages'), tr('Keep the book where you usually pick up your phone.')),

  make('health', 'anytime', 'water_day', 'droplet', '#0A84FF', tr('Drink water'), tr('One tap for every glass.'), { targetCount: 6, unit: tr('glasses') }),
  make('health', 'afternoon', 'walk', 'map-pin', '#32D74B', tr('Walk for 30 minutes'), tr('In one go or in two halves.')),
  make('health', 'afternoon', 'strength', 'zap', '#FF453A', tr('Strength training'), tr('Three times a week, with a day off in between.'), { frequency: THREE_DAYS }),
  make('health', 'afternoon', 'cardio', 'activity', '#FF375F', tr('Get out of breath'), tr('Twenty minutes of running, cycling or swimming, twice a week.'), { frequency: TWO_DAYS }),
  make('health', 'anytime', 'stand_up', 'clock', '#40C8E0', tr('Get up from the chair'), tr('A few minutes on your feet, four times a day.'), { targetCount: 4, unit: tr('times') }),
  make('health', 'anytime', 'greens', 'heart', '#66D4CF', tr('Vegetables with a meal'), tr('Half a plate, once a day.')),

  make('evening', 'evening', 'tidy', 'tool', '#AC8E68', tr('Tidy up for ten minutes'), tr('Set a timer and stop when it rings.')),
  make('evening', 'evening', 'set_out', 'calendar', '#0A84FF', tr('Get tomorrow ready'), tr('Clothes, bag and the first task.')),
  make('evening', 'evening', 'one_line', 'edit-3', '#FF9F0A', tr('Write one line'), tr('One thing about today you want to remember.')),
  make('evening', 'evening', 'quiet', 'wind', '#66D4CF', tr('Ten quiet minutes'), tr('Sit and breathe, without an app or music.')),
  make('evening', 'evening', 'screens_off', 'eye', '#BF5AF2', tr('Screens off before bed'), tr('The last hour without a phone, laptop or TV.')),
  make('evening', 'evening', 'lights_out', 'moon', '#5E5CE6', tr('Lights out on time'), tr('The same hour every night, weekends too.')),
];

export const habitFromTemplate = (t: HabitTemplate, id: string, today: string, now: number): Habit => ({
  id, title: t.title, description: t.description, icon: t.icon, color: t.color, timeBlock: t.timeBlock,
  targetCount: t.targetCount, unit: t.unit,
  scheduleType: t.intervalDays ? 'interval' : 'days', frequency: t.frequency,
  intervalDays: t.intervalDays, startDate: t.intervalDays ? today : undefined,
  hasReminder: false, reminderTime: '', history: [], restDays: [], skippedDays: [], createdAt: now, status: 'active',
});
