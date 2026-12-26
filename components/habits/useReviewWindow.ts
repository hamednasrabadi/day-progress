import { useEffect, useState } from 'react';
import { everyMinute } from '../../lib/useMinute';
import { getWeeklyReviewWindow, type EndOfWeekDay, type WeeklyReviewWindow } from '../../lib/weeklyReview';

/** The time to close the week. It comes and goes by itself, and only then is its screen drawn again. */
export function useReviewWindow(endOfWeekDay: EndOfWeekDay): WeeklyReviewWindow {
  const [shown, setShown] = useState(() => getWeeklyReviewWindow(endOfWeekDay));
  useEffect(() => {
    const look = () => setShown((before) => {
      const now = getWeeklyReviewWindow(endOfWeekDay);
      return now.open === before.open && now.anchor === before.anchor ? before : now;
    });
    look();
    return everyMinute(look);
  }, [endOfWeekDay]);
  return shown;
}
