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

const thisMinute = () => Math.floor(Date.now() / 60000) * 60000;

/** The current minute in ms. */
export function useMinute(): number {
  const [minute, setMinute] = useState(thisMinute);
  useEffect(() => {
    const look = () => setMinute(thisMinute());
    look();
    return everyMinute(look);
  }, []);
  return minute;
}

/** Today as YYYY-MM-DD. The app can stay open past midnight. */
export function useToday(): string {
  const [today, setToday] = useState(() => getFormatDateStr());
  useEffect(() => {
    const look = () => setToday(getFormatDateStr());
    look();
    return everyMinute(look);
  }, []);
  return today;
}
