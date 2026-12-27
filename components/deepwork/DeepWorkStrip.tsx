/** A session that is on while its timer is out of sight: a strip above the tab bar. Tap to go back. */
import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { clockFace, elapsedMs } from '../../lib/deepWork';
import { num, tr } from '../../lib/i18n';
import { dirIcon, rtlTextStyle } from '../../lib/rtl';
import type { Theme } from '../../lib/timelineTheme';
import { Text } from '../../lib/typography';
import { useAppStore, type ActiveDeepWork } from '../../store/useAppStore';
import { openSession, togglePause, useDeepWorkUi } from './session';
import { useSessionClock } from './useSessionClock';

export function DeepWorkStrip({ theme }: { theme: Theme }) {
  const session = useAppStore(s => s.activeDeepWork);
  const view = useDeepWorkUi(s => s.view);
  return session && view === null ? <Strip session={session} theme={theme} /> : null;
}

function Strip({ session, theme }: { session: ActiveDeepWork; theme: Theme }) {
  const now = useSessionClock(session);
  const { pausedAt, endedAt, open, durationMs, targetTitle } = session;
  const share = open ? 0 : Math.min(1, elapsedMs(session, now) / durationMs);
  return (
    <TouchableOpacity
      onPress={openSession}
      activeOpacity={0.9}
      accessibilityRole="button"
      style={{ marginHorizontal: 12, marginTop: 8, height: 48, borderRadius: 14, overflow: 'hidden', backgroundColor: theme.textMain, flexDirection: 'row', alignItems: 'center', paddingLeft: 16, gap: 12 }}
    >
      <Text style={{ color: theme.bg, fontSize: 15, fontWeight: '900', fontVariant: ['tabular-nums'], opacity: pausedAt ? 0.5 : 1 }}>{endedAt ? tr("Time's up") : num(clockFace(session, now))}</Text>
      <Text numberOfLines={1} style={[{ flex: 1, color: theme.bg, fontSize: 13, fontWeight: '600', opacity: 0.7 }, rtlTextStyle(targetTitle)]}>{pausedAt ? tr('Paused') : targetTitle}</Text>
      {endedAt ? <View style={{ paddingHorizontal: 16 }}><Feather name={dirIcon('chevron-right')} size={18} color={theme.bg} /></View> : (
        <TouchableOpacity onPress={togglePause} accessibilityRole="button" accessibilityLabel={pausedAt ? tr('Resume') : tr('Pause')} style={{ alignSelf: 'stretch', justifyContent: 'center', paddingHorizontal: 18 }}>
          <Feather name={pausedAt ? 'play' : 'pause'} size={17} color={theme.bg} />
        </TouchableOpacity>
      )}
      {open ? null : <View style={{ position: 'absolute', left: 0, bottom: 0, height: 2, width: `${share * 100}%`, backgroundColor: theme.bg, opacity: 0.5 }} />}
    </TouchableOpacity>
  );
}
