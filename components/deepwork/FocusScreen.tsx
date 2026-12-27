/** The running session, full screen. Going back leaves it running in the strip. */
import React from 'react';
import { Modal, StyleSheet, TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { SafeAreaView } from 'react-native-safe-area-context';
import { clockFace, elapsedMs } from '../../lib/deepWork';
import { num, tr } from '../../lib/i18n';
import { Text } from '../../lib/typography';
import type { ActiveDeepWork } from '../../store/useAppStore';
import { addTime, closeDeepWork, endNow, togglePause } from './session';
import { useSessionClock } from './useSessionClock';

export function FocusScreen({ visible, session, celebrating }: { visible: boolean; session: ActiveDeepWork; celebrating: boolean }) {
  const now = useSessionClock(session, visible);
  const { open, pausedAt } = session;
  const face = clockFace(session, now);
  const progress = open ? 0 : Math.min(1, elapsedMs(session, now) / session.durationMs);
  return (
    <Modal visible={visible} animationType="fade" transparent={false} onRequestClose={closeDeepWork} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
          <View style={{ flex: 1, justifyContent: 'space-between', paddingHorizontal: 32, paddingVertical: 24 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <TouchableOpacity onPress={closeDeepWork} hitSlop={18} accessibilityRole="button" accessibilityLabel={tr('Minimize')}>
                <Feather name="chevron-down" size={24} color="#888" />
              </TouchableOpacity>
              <TouchableOpacity onPress={endNow} hitSlop={18}>
                <Text style={{ color: '#888', fontSize: 11, fontWeight: '900', letterSpacing: 2 }}>{open ? tr('END SESSION') : tr('END EARLY')}</Text>
              </TouchableOpacity>
            </View>

            <View style={{ alignItems: 'center', gap: 32 }}>
              <View style={{ alignItems: 'center' }}>
                <Text style={{ color: '#777', fontSize: 10, fontWeight: '900', letterSpacing: 4, marginBottom: 14, opacity: open || pausedAt ? 1 : 0 }}>{pausedAt ? tr('PAUSED') : tr('OPEN')}</Text>
                <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: '#FFF', fontSize: face.length > 5 ? 68 : 88, fontWeight: '900', letterSpacing: -4, fontVariant: ['tabular-nums'], opacity: pausedAt ? 0.45 : 1 }}>{num(face)}</Text>
              </View>
              <View style={{ alignItems: 'center', gap: 6 }}>
                <Text style={{ color: '#666', fontSize: 10, fontWeight: '900', letterSpacing: 2 }}>{tr('TOWARD')}</Text>
                <Text style={{ color: '#FFF', fontSize: 17, fontWeight: '700', textAlign: 'center', maxWidth: 280 }} numberOfLines={2}>{session.targetTitle}</Text>
              </View>
            </View>

            <View style={{ gap: 28 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 14 }}>
                <TouchableOpacity onPress={togglePause} activeOpacity={0.85} style={{ minWidth: 128, height: 52, borderRadius: 26, paddingHorizontal: 22, backgroundColor: pausedAt ? '#FFF' : '#1A1A1A', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9 }}>
                  <Feather name={pausedAt ? 'play' : 'pause'} size={16} color={pausedAt ? '#000' : '#FFF'} />
                  <Text style={{ color: pausedAt ? '#000' : '#FFF', fontSize: 14, fontWeight: '800' }}>{pausedAt ? tr('Resume') : tr('Pause')}</Text>
                </TouchableOpacity>
                {open ? null : (
                  <TouchableOpacity onPress={() => addTime(10)} activeOpacity={0.85} style={{ height: 52, borderRadius: 26, paddingHorizontal: 22, backgroundColor: '#1A1A1A', alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ color: '#FFF', fontSize: 14, fontWeight: '800' }}>{tr('+10 min')}</Text>
                  </TouchableOpacity>
                )}
              </View>
              <View style={{ height: 2, backgroundColor: open ? 'transparent' : '#1A1A1A', borderRadius: 1, overflow: 'hidden' }}>
                <View style={{ width: `${progress * 100}%`, height: '100%', backgroundColor: '#FFF', borderRadius: 1 }} />
              </View>
            </View>
          </View>

          {celebrating ? (
            <View style={[StyleSheet.absoluteFill, { backgroundColor: '#FFF', opacity: 0.9, justifyContent: 'center', alignItems: 'center' }]}>
              <Text style={{ color: '#000', fontSize: 18, fontWeight: '900', letterSpacing: 4 }}>{tr('DEEP WORK COMPLETE')}</Text>
            </View>
          ) : null}
        </SafeAreaView>
      </View>
    </Modal>
  );
}
