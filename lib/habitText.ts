/** A habit's schedule in words, the same everywhere it is shown. */
import type { Habit } from '../store/useAppStore';
import { LIST_SEPARATOR, tr } from './i18n';
import { WEEKDAYS_SHORT } from './i18n/dates';

const JS_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const scheduleText = ({ intervalDays, frequency }: Pick<Habit, 'intervalDays' | 'frequency'>, everyN: boolean): string =>
  everyN ? tr('Every {intervalDays} days', { intervalDays })
    : frequency.length === 0 || frequency.length === 7 ? tr('Every day')
      : frequency.map(d => WEEKDAYS_SHORT[JS_DAYS.indexOf(d)] ?? d).join(LIST_SEPARATOR);
