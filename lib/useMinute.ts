/**
 * Things that move with the clock. One timer runs for all of them, at every full minute and as soon
 * as the app comes back, and a screen is drawn again only when what it asked for is different.
 */
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { getFormatDateStr } from './days';

const looks = new Set<() => void>();
let stop = () => {};

function start() {
  let timer: ReturnType<typeof setTimeout>;
  const tick = () => {
    clearTimeout(timer);
    timer = setTimeout(tick, 60000 - (Date.now() % 60000) + 20);
    for (const look of [...looks]) look();
  };
  timer = setTimeout(tick, 60000 - (Date.now() % 60000) + 20);
  const app = AppState.addEventListener('change', (state) => { if (state === 'active') tick(); });
  stop = () => { clearTimeout(timer); app.remove(); };
}

/** Calls `look` when a minute starts and when the app comes back. Returns how to stop. */
export function everyMinute(look: () => void): () => void {
  if (!looks.size) start();
  looks.add(look);
  return () => { if (looks.delete(look) && !looks.size) stop(); };
}

/** What `read` says now. It is asked again with the clock, and only another answer draws the screen again. `read` stays the same function. */
export function useFromClock<T extends string | number | boolean>(read: () => T): T {
  const [value, setValue] = useState(read);
  useEffect(() => {
    const look = () => setValue(read());
    look();
    return everyMinute(look);
  }, [read]);
  return value;
}

const thisMinute = () => Math.floor(Date.now() / 60000) * 60000;
const thisDay = () => getFormatDateStr();

/** The current minute in ms. Draws whoever asks every minute: for a part of the day, or the date, ask for just that. */
export const useMinute = (): number => useFromClock(thisMinute);

/** Today as YYYY-MM-DD. The app can stay open past midnight. */
export const useToday = (): string => useFromClock(thisDay);
