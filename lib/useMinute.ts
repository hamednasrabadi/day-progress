import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

const thisMinute = () => Math.floor(Date.now() / 60000) * 60000;

/** The current minute in ms. Moves on every minute and as soon as the app comes back. */
export function useMinute(): number {
  const [minute, setMinute] = useState(thisMinute);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      setMinute(thisMinute());
      clearTimeout(timer);
      timer = setTimeout(tick, 60000 - (Date.now() % 60000) + 20);
    };
    tick();
    const app = AppState.addEventListener('change', (state) => { if (state === 'active') tick(); });
    return () => { clearTimeout(timer); app.remove(); };
  }, []);
  return minute;
}
