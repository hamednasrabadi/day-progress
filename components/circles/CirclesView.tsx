/** The other half of the Habits tab: challenges kept with other people. */
import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useInvite } from '../../lib/circles/invite';
import { tr } from '../../lib/i18n';
import { useProfileSheet } from '../../lib/profileSheet';
import { useSyncStatus } from '../../lib/sync';
import type { Theme } from '../../lib/timelineTheme';
import { Text } from '../../lib/typography';
import { GlidePills } from '../motion/GlidePills';
import { CircleCard } from './CircleCard';
import { CircleSheet } from './CircleSheet';
import { CirclesList, NoCircles, useMyCircles } from './CirclesFrame';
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
  const mine = useMyCircles();
  const { list, me, today, signedOut } = mine;
  const user = useSyncStatus((s) => s.user);
  const invited = useInvite((s) => s.code);
  const [openId, setOpenId] = useState<string | null>(null);
  const started = useRef<string | null>(null);
  const open = list.find((c) => c.id === openId);

  // An invite waits here until there is an account to join with, and the sheet for signing in is gone.
  const free = useProfileSheet((s) => s.mode === null);
  useEffect(() => { if (invited !== null && user && free) { setOpenId(null); onStart('join'); } }, [invited, user, free, onStart]);

  // The new circle opens once the form is gone: iOS shows one window at a time.
  const closeForm = () => { useInvite.setState({ code: null }); onStart(null); if (started.current) setOpenId(started.current); started.current = null; };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <CirclesList mine={mine} theme={theme} signIn={{ scene: 'circle', title: tr('A challenge, together'), body: tr('In a circle, everyone sees who did their part today. It needs an account.') }}>
        {list.length ? list.map((circle) => <CircleCard key={circle.id} circle={circle} me={me!} today={today} theme={theme} onOpen={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setOpenId(circle.id); }} />)
          : <NoCircles scene="circle" title={tr('No circles yet.')} body={tr('Take on a challenge with a few friends. Everyone sees who did their part today.')} theme={theme} onStart={onStart} />}
      </CirclesList>
      {open && me ? <CircleSheet key={open.id} circle={open} me={me} today={today} theme={theme} onClose={() => setOpenId(null)} /> : null}
      {starting && !signedOut ? <StartSheet key={`${starting} ${invited}`} mode={starting} code={invited ?? undefined} theme={theme} onClose={closeForm} onStarted={(id) => { started.current = id; }} /> : null}
    </View>
  );
}
