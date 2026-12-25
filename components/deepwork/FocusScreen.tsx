/** The running session, full screen: the timer, what it is for, how to end. */
import React from 'react';
import { Modal, StyleSheet, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { clockFace, elapsedMs } from '../../lib/deepWork';
import { num, tr } from '../../lib/i18n';
import { Text } from '../../lib/typography';
import type { ActiveDeepWork } from '../../store/useAppStore';
import { endNow } from './session';

export function FocusScreen({ visible, session, now, celebrating }: { visible: boolean; session: ActiveDeepWork; now: number; celebrating: boolean }) {
  const face = clockFace(session, now);
  const progress = session.open ? 0 : Math.min(1, elapsedMs(session, now) / session.durationMs);
  return (
    <Modal visible={visible} animationType="fade" transparent={false} onRequestClose={endNow} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
          <View style={{ flex: 1, justifyContent: 'space-between', paddingHorizontal: 32, paddingVertical: 24 }}>
            <TouchableOpacity onPress={endNow} hitSlop={15} style={{ alignSelf: 'flex-start' }}>
              <Text style={{ color: session.open ? '#888' : '#444', fontSize: 11, fontWeight: '900', letterSpacing: 2 }}>{session.open ? tr('END SESSION') : tr('END EARLY')}</Text>
            </TouchableOpacity>

            <View style={{ alignItems: 'center', gap: 32 }}>
              <View style={{ alignItems: 'center' }}>
                {session.open ? <Text style={{ color: '#666', fontSize: 10, fontWeight: '900', letterSpacing: 4, marginBottom: 14 }}>{tr('OPEN')}</Text> : null}
                <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: '#FFF', fontSize: face.length > 5 ? 68 : 88, fontWeight: '900', letterSpacing: -4, fontVariant: ['tabular-nums'] }}>{num(face)}</Text>
              </View>
              <View style={{ alignItems: 'center', gap: 6 }}>
                <Text style={{ color: '#444', fontSize: 10, fontWeight: '900', letterSpacing: 2 }}>{tr('TOWARD')}</Text>
                <Text style={{ color: '#FFF', fontSize: 17, fontWeight: '700', textAlign: 'center', maxWidth: 280 }} numberOfLines={2}>{session.targetTitle}</Text>
              </View>
            </View>

            <View style={{ height: 2, backgroundColor: session.open ? 'transparent' : '#1A1A1A', borderRadius: 1, overflow: 'hidden' }}>
              <View style={{ width: `${progress * 100}%`, height: '100%', backgroundColor: '#FFF', borderRadius: 1 }} />
            </View>
          </View>

          {celebrating ? (
            <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#FFF', opacity: 0.85, justifyContent: 'center', alignItems: 'center' }]}>
              <Text style={{ color: '#000', fontSize: 18, fontWeight: '900', letterSpacing: 4 }}>{tr('DEEP WORK COMPLETE')}</Text>
            </View>
          ) : null}
        </SafeAreaView>
      </View>
    </Modal>
  );
}
