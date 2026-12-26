/** What Habits and Tasks share when they show circles: news while on screen, pull to refresh, signing in, and what is wrong. */
import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, TouchableOpacity } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { circles, isSignedOut, showCircles, useCircles } from '../../lib/circles';
import { dayOf, withPending, type Circle } from '../../lib/circles/rules';
import { getFormatDateStr } from '../../lib/days';
import { tr } from '../../lib/i18n';
import { openProfile } from '../../lib/profileSheet';
import { useSyncStatus } from '../../lib/sync';
import type { Theme } from '../../lib/timelineTheme';
import { Text } from '../../lib/typography';
import { useMinute } from '../../lib/useMinute';
import { EmptyState, type SceneName } from '../EmptyState';
import type { StartMode } from './StartSheet';

type Said = { scene: SceneName; title: string; body: string };

/** The circles as this person sees them now, finished ones last. */
export function useMyCircles() {
  const { me, feed, queue, seen, state, refused } = useCircles();
  const user = useSyncStatus((s) => s.user);
  const today = getFormatDateStr(new Date(useMinute()));
  const list = useMemo(() => {
    const over = (c: Circle) => (dayOf(c, today).state === 'over' ? 1 : 0);
    return [...withPending(feed, queue, me)].sort((a, b) => over(a) - over(b));
  }, [feed, queue, me, today]);
  useFocusEffect(useCallback(() => { showCircles(true); return () => showCircles(false); }, []));

  const signedOut = user === null && isSignedOut();
  // Signed in, but the list on this phone is still another person's for a moment.
  const known = !signedOut && !!me && (!user || user.id === me);
  const note = refused === 'check' || refused === 'message' ? tr('Something you did was not accepted and was taken back. Check the date on this phone.')
    : refused ? tr('Something you did could not be saved. The project or the circle may have been deleted.')
    : state === 'offline' || user === null ? tr('Offline. What you do here is sent once you are back online.')
    : state === 'failed' ? tr('Circles could not be updated. The next try is on its way.') : null;
  return { list, me, today, signedOut, known, note, ready: known && (seen || !!note) };
}

export function CirclesList({ mine: { signedOut, known, note, ready }, signIn, theme, children }: { mine: ReturnType<typeof useMyCircles>; /** Shown to whoever has no account. */ signIn: Said; theme: Theme; children: React.ReactNode }) {
  const [pulling, setPulling] = useState(false);
  const pull = async () => { setPulling(true); await circles.refresh(); setPulling(false); };
  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 2, paddingBottom: 120 }} refreshControl={signedOut ? undefined : <RefreshControl refreshing={pulling} onRefresh={pull} tintColor={theme.textSub} colors={[theme.textMain]} progressBackgroundColor={theme.surface} />}>
      {known && note ? <Text accessibilityLiveRegion="polite" style={{ color: theme.textSub, fontSize: 12, fontWeight: '600', lineHeight: 18, marginBottom: 12, paddingHorizontal: 4 }}>{note}</Text> : null}
      {signedOut ? <EmptyState {...signIn} theme={theme} action={{ label: tr('Sign in'), onPress: () => openProfile('profile') }} />
        : ready ? children
        : <ActivityIndicator color={theme.textSub} style={{ marginTop: 80 }} />}
    </ScrollView>
  );
}

export function NoCircles({ onStart, theme, ...said }: Said & { onStart: (mode: StartMode) => void; theme: Theme }) {
  return (
    <EmptyState {...said} theme={theme} action={{ label: tr('Create circle'), onPress: () => onStart('create') }}>
      <TouchableOpacity onPress={() => onStart('join')} hitSlop={8} accessibilityRole="button" style={{ paddingVertical: 16 }}>
        <Text style={{ color: theme.textMain, fontSize: 13, fontWeight: '800' }}>{tr('Join with a code')}</Text>
      </TouchableOpacity>
    </EmptyState>
  );
}
