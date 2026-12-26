/** A circle in the list: who has done their part today, how far it is, and the one button. */
import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import { num, tr } from '../../lib/i18n';
import { dayOf, type Circle } from '../../lib/circles/rules';
import type { Theme } from '../../lib/timelineTheme';
import { Text } from '../../lib/typography';
import { MemberFace } from './MemberFace';
import { Standings, TodayButton, Together, colorOf, dayText } from './shared';

const FACES = 5; // in one row on a 320 dp phone
const BARS = 4;

export function CircleCard({ circle, me, today, theme, onOpen }: { circle: Circle; me: string; today: string; theme: Theme; onOpen: () => void }) {
  const { members } = circle;
  const open = dayOf(circle, today).state === 'running';
  const shown = members.length > FACES ? members.slice(0, FACES - 1) : members;
  return (
    <View style={{ backgroundColor: theme.surface, borderRadius: 20, borderWidth: 1, borderColor: theme.border, padding: 18, marginBottom: 14 }}>
      <TouchableOpacity onPress={onOpen} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel={circle.title} accessibilityHint={tr('Opens the circle')} style={{ marginBottom: open ? 16 : 0 }}>
        <Text numberOfLines={2} style={{ color: theme.textMain, fontSize: 18, fontWeight: '800', letterSpacing: -0.3, textAlign: 'left' }}>{circle.title}</Text>
        <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '600', marginTop: 4 }}>{dayText(circle, today)}</Text>
        {circle.mode === 'each' ? <View style={{ marginTop: 18 }}><Standings circle={circle} me={me} today={today} theme={theme} ground={theme.surface} limit={BARS} /></View> : <>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 16, marginBottom: 18 }}>
          {shown.map((m) => <MemberFace key={m.id} member={m} color={colorOf(circle, m)} done={!!m.checks[today]} open={open} size={30} theme={theme} ground={theme.surface} />)}
          {members.length > shown.length ? <Text style={{ color: theme.textSub, fontSize: 13, fontWeight: '700', marginLeft: 2 }}>{`+${num(members.length - shown.length)}`}</Text> : null}
        </View>
        <Together circle={circle} theme={theme} />
        </>}
      </TouchableOpacity>
      <TodayButton circle={circle} me={me} today={today} theme={theme} />
    </View>
  );
}
