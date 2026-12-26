/** The other half of the Habits tab: challenges kept with other people. */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, TouchableOpacity, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useFocusEffect } from 'expo-router';
import { circles, isSignedOut, showCircles, useCircles, useInvite } from '../../lib/circles';
import { dayOf, withPending, type Circle } from '../../lib/circles/rules';
import { getFormatDateStr } from '../../lib/days';
import { tr } from '../../lib/i18n';
import { openProfile, useProfileSheet } from '../../lib/profileSheet';
import { useSyncStatus } from '../../lib/sync';
import type { Theme } from '../../lib/timelineTheme';
import { Text } from '../../lib/typography';
import { useMinute } from '../../lib/useMinute';
import { EmptyState } from '../EmptyState';
import { GlidePills } from '../motion/GlidePills';
import { CircleCard } from './CircleCard';
import { CircleSheet } from './CircleSheet';
import { StartSheet, type StartMode } from './StartSheet';

export type Space = 'personal' | 'circles';

export function SpaceSwitch({ value, onChange, theme }: { value: Space; onChange: (space: Space) => void; theme: Theme }) {
  return (
    <View style={{ marginHorizontal: 20, marginBottom: 14, padding: 3, borderRadius: 12, borderWidth: 1, borderColor: theme.border }}>
      <GlidePills
        ids={['personal', 'circles'] as const} value={value} onPress={(id) => { if (id === value) return; Haptics.selectionAsync(); onChange(id); }}
        chip={{ flex: 1, paddingVertical: 7, alignItems: 'center', borderRadius: 9 }} off={{}} on={theme.border}
      >
        {(id, on) => <Text style={{ color: on ? theme.textMain : theme.textSub, fontSize: 13, fontWeight: '700' }}>{id === 'personal' ? tr('Personal') : tr('Circles')}</Text>}
      </GlidePills>
    </View>
  );
}

/** `starting` is the form over the list; the + in the header opens it too. */
export function CirclesView({ theme, starting, onStart }: { theme: Theme; starting: StartMode | null; onStart: (mode: StartMode | null) => void }) {
  const { me, feed, queue, seen, state, refused } = useCircles();
  const user = useSyncStatus((s) => s.user);
  const invited = useInvite((s) => s.code);
  const today = getFormatDateStr(new Date(useMinute()));
  const list = useMemo(() => {
    const over = (c: Circle) => (dayOf(c, today).state === 'over' ? 1 : 0);
    return [...withPending(feed, queue, me)].sort((a, b) => over(a) - over(b));
  }, [feed, queue, me, today]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [pulling, setPulling] = useState(false);
  const started = useRef<string | null>(null);
  const open = list.find((c) => c.id === openId);

  useFocusEffect(useCallback(() => { showCircles(true); return () => showCircles(false); }, []));
  // An invite waits here until there is an account to join with, and the sheet for signing in is gone.
  const free = useProfileSheet((s) => s.mode === null);
  useEffect(() => { if (invited !== null && user && free) { setOpenId(null); onStart('join'); } }, [invited, user, free, onStart]);

  const pull = async () => { setPulling(true); await circles.refresh(); setPulling(false); };
  // The new circle opens once the form is gone: iOS shows one window at a time.
  const closeForm = () => { useInvite.setState({ code: null }); onStart(null); if (started.current) setOpenId(started.current); started.current = null; };
  const signedOut = user === null && isSignedOut();
  // Signed in, but the list on this phone is still another person's for a moment.
  const known = !signedOut && !!me && (!user || user.id === me);

  const note = refused ? tr('Something you did was not accepted and was taken back. Check the date on this phone.')
    : state === 'offline' || user === null ? tr('Offline. What you do here is sent once you are back online.')
    : state === 'failed' ? tr('Circles could not be updated. The next try is on its way.') : null;

  const body = () => {
    if (signedOut) return <EmptyState scene="circle" title={tr('A challenge, together')} body={tr('In a circle, everyone sees who did their part today. It needs an account.')} theme={theme} action={{ label: tr('Sign in'), onPress: () => openProfile('profile') }} />;
    if (!known || (!seen && !note)) return <ActivityIndicator color={theme.textSub} style={{ marginTop: 80 }} />;
    if (!list.length) return (
      <EmptyState scene="circle" title={tr('No circles yet.')} body={tr('Take on a challenge with a few friends. Everyone sees who did their part today.')} theme={theme} action={{ label: tr('Create circle'), onPress: () => onStart('create') }}>
        <TouchableOpacity onPress={() => onStart('join')} hitSlop={8} accessibilityRole="button" style={{ paddingVertical: 16 }}>
          <Text style={{ color: theme.textMain, fontSize: 13, fontWeight: '800' }}>{tr('Join with a code')}</Text>
        </TouchableOpacity>
      </EmptyState>
    );
    return list.map((circle) => <CircleCard key={circle.id} circle={circle} me={me!} today={today} theme={theme} onOpen={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setOpenId(circle.id); }} />);
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 2, paddingBottom: 120 }} refreshControl={signedOut ? undefined : <RefreshControl refreshing={pulling} onRefresh={pull} tintColor={theme.textSub} colors={[theme.textMain]} progressBackgroundColor={theme.surface} />}>
        {known && note ? <Text accessibilityLiveRegion="polite" style={{ color: theme.textSub, fontSize: 12, fontWeight: '600', lineHeight: 18, marginBottom: 12, paddingHorizontal: 4 }}>{note}</Text> : null}
        {body()}
      </ScrollView>
      {open && me ? <CircleSheet key={open.id} circle={open} me={me} today={today} theme={theme} onClose={() => setOpenId(null)} /> : null}
      {starting && !signedOut ? <StartSheet key={`${starting} ${invited}`} mode={starting} code={invited ?? undefined} theme={theme} onClose={closeForm} onStarted={(id) => { started.current = id; }} /> : null}
    </View>
  );
}
