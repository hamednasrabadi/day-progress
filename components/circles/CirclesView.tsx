/** The other half of the Habits tab: challenges kept with other people. */
import React, { useState } from 'react';
import { View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { tr } from '../../lib/i18n';
import type { Theme } from '../../lib/timelineTheme';
import { Text } from '../../lib/typography';
import { GlidePills } from '../motion/GlidePills';
import { CircleCard } from './CircleCard';
import { CircleWindows, CirclesList, NoCircles, useMyCircles } from './CirclesFrame';
import type { StartMode } from './StartSheet';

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
  const mine = useMyCircles('habit');
  const { list, me, today } = mine;
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <CirclesList mine={mine} theme={theme} signIn={{ scene: 'circle', title: tr('A challenge, together'), body: tr('In a circle, everyone sees who did their part today. It needs an account.') }}>
        {list.length ? list.map((circle) => <CircleCard key={circle.id} circle={circle} me={me!} today={today} theme={theme} onOpen={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setOpenId(circle.id); }} />)
          : <NoCircles scene="circle" title={tr('No circles yet.')} body={tr('Take on a challenge with a few friends. Everyone sees who did their part today.')} theme={theme} onStart={onStart} />}
      </CirclesList>
      <CircleWindows kind="habit" mine={mine} starting={starting} onStart={onStart} openId={openId} onOpen={setOpenId} theme={theme} />
    </View>
  );
}
