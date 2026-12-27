/** Deep Work and ADHD Mode, side by side above the list; either takes the full width alone. */
import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { tr } from '../../lib/i18n';
import { Text } from '../../lib/typography';
import { FEATURE_IDS, useIsUnlocked } from '../../lib/unlocks';
import { useAppStore } from '../../store/useAppStore';
import { openPicker } from '../deepwork/session';
import { hexToRgba, type Theme } from './shared';

const Tile = ({ icon, title, sub, filled, theme, onPress }: { icon: 'circle' | 'zap'; title: string; sub: string; filled?: boolean; theme: Theme; onPress: () => void }) => {
  const ink = filled ? theme.bg : theme.textMain;
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.85}
      style={{ flex: 1, paddingVertical: 12, paddingHorizontal: 12, borderRadius: 14, backgroundColor: filled ? theme.textMain : theme.surface, borderWidth: filled ? 0 : 1, borderColor: theme.border, flexDirection: 'row', alignItems: 'center', gap: 10 }}
    >
      <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: filled ? 'rgba(255,255,255,0.14)' : hexToRgba(theme.textMain, 0.08), alignItems: 'center', justifyContent: 'center' }}>
        <Feather name={icon} size={12} color={ink} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: ink, fontSize: 13, fontWeight: '900', letterSpacing: -0.2 }}>{title}</Text>
        <Text style={{ color: filled ? theme.bg : theme.textSub, fontSize: 10, fontWeight: '600', opacity: filled ? 0.6 : 1, marginTop: 1 }} numberOfLines={1}>{sub}</Text>
      </View>
    </TouchableOpacity>
  );
};

export function ToolTiles({ theme, adhdCount, onAdhd }: { theme: Theme; adhdCount: number; onAdhd: () => void }) {
  const showDeepWork = useIsUnlocked(FEATURE_IDS.DEEP_WORK);
  const showAdhd = useIsUnlocked(FEATURE_IDS.ADHD_MODE) && adhdCount > 0;
  const kept = useAppStore(s => s.deepWorkSessions.length);
  if (!showDeepWork && !showAdhd) return null;
  return (
    <View style={{ flexDirection: 'row', gap: 10, marginTop: 8, marginBottom: 14 }}>
      {showDeepWork ? <Tile filled icon="circle" title={tr('Deep Work')} sub={kept === 0 ? tr('Focus session') : tr('{count} kept', { count: kept })} theme={theme} onPress={() => openPicker()} /> : null}
      {showAdhd ? <Tile icon="zap" title={tr('ADHD Mode')} sub={tr('{count} pending', { count: adhdCount })} theme={theme} onPress={onAdhd} /> : null}
    </View>
  );
}
