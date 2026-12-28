/**
 * The first tap on a tab used to pay for making all of it: half a second on a slower phone. So the other tabs
 * are made ahead, one at a time, while the screen is left alone (useTabsAhead), and then rest until they are
 * opened: a tab that has not been seen yet takes no part in what a tap somewhere else changes (UntilSeen).
 * After that they are like any tab that was open before (freezeOnBlur in app/(tabs)/_layout).
 */
import React, { Suspense, startTransition, useEffect, useRef, useState } from 'react';
import { useIsFocused } from '@react-navigation/native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { whenQuiet } from '../lib/quiet';

/** After the start, and between one tab and the next. */
const FIRST_AFTER = 1800;
const NEXT_AFTER = 700;
/** What a new screen still does by itself once it is there: measuring its list, reading drafts. */
const SETTLES_IN = 1500;

const never = new Promise<never>(() => {});
function Resting({ on, children }: { on: boolean; children: React.ReactNode }) {
  if (on) throw never;
  return children;
}

/** Around the content of every tab. */
export function UntilSeen({ children }: { children: React.ReactNode }) {
  const focused = useIsFocused();
  const [is, setIs] = useState<'blank' | 'made' | 'resting' | 'seen'>(focused ? 'seen' : 'blank');
  if (focused && is !== 'seen') setIs('seen');
  useEffect(() => {
    // Made as a transition: in small pieces, with room for a touch between them.
    if (is === 'blank') { startTransition(() => setIs(now => (now === 'blank' ? 'made' : now))); return; }
    if (is !== 'made') return;
    const timer = setTimeout(() => setIs(now => (now === 'made' ? 'resting' : now)), SETTLES_IN);
    return () => clearTimeout(timer);
  }, [is]);
  if (is === 'blank' && !focused) return null;
  return <Suspense fallback={null}><Resting on={is === 'resting' && !focused}>{children}</Resting></Suspense>;
}

/** Makes the tabs in `names` that were not opened yet, in that order. */
export function useTabsAhead({ state, navigation }: Pick<BottomTabBarProps, 'state' | 'navigation'>, names: string[]) {
  const known = useRef(new Set<string>());
  const here = state.routes[state.index].name;
  useEffect(() => { known.current.add(here); }, [here]);
  const order = names.join();
  useEffect(() => {
    let stop = () => {};
    const next = (delay: number) => {
      stop = whenQuiet(() => {
        const name = order.split(',').find(n => n && !known.current.has(n));
        if (!name) return;
        known.current.add(name);
        navigation.preload(name);
        next(NEXT_AFTER);
      }, delay);
    };
    next(FIRST_AFTER);
    return () => stop();
  }, [order, navigation]);
}
