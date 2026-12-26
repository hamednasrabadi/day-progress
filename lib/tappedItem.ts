/**
 * The habit, task or challenge a tapped notification was about, on its way to the tab
 * that shows it. The tab takes it once and it is gone.
 */
import { useEffect, useRef } from 'react';
import { create } from 'zustand';
import type { NotificationTarget } from './notificationRoutes';

type Item = { target: NotificationTarget; item: string };
const useTapped = create<{ tapped: Item | null }>(() => ({ tapped: null }));

export const showTapped = (tapped: Item) => useTapped.setState({ tapped });

/** Runs `show` when a notification for this tab was tapped, also if the tab opens because of it. */
export function useTappedItem(target: NotificationTarget, show: (item: string) => void) {
  const item = useTapped(s => (s.tapped?.target === target ? s.tapped.item : null));
  const latest = useRef(show);
  useEffect(() => { latest.current = show; });
  useEffect(() => {
    if (!item) return;
    useTapped.setState({ tapped: null });
    latest.current(item);
  }, [item]);
}
