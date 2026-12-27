import type { CalendarSystem } from '../../store/useAppStore';
import { num } from '../../lib/i18n';
import { GREGORIAN_MONTHS, SHAMSI_MONTHS } from '../../lib/i18n/dates';
import { partsOf } from '../../lib/diaryDays';

/** "Dey", with its year when it is not this one. */
export function monthLabel(day: string, today: string, calSystem: CalendarSystem): string {
  const { year, month } = partsOf(day, calSystem);
  const name = (calSystem === 'shamsi' ? SHAMSI_MONTHS : GREGORIAN_MONTHS)[month - 1];
  return year === partsOf(today, calSystem).year ? name : `${name} ${num(year)}`;
}
