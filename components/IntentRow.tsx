/** One intent in the day's list: checkbox, label, push count, source, and an arrow to another day. */
import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { num } from '../lib/i18n';
import { rtlTextStyle } from '../lib/rtl';
import { hexToRgba, type Theme } from '../lib/timelineTheme';
import { Text } from '../lib/typography';
import type { Intent } from '../store/useAppStore';

const SOURCE_ICON = { task: 'check-square', habit: 'target', challenge: 'flag' } as const;

export function IntentRow({ item, theme, isLast, faded = false, movedTo, arrow, onPress, onLongPress }: {
  item: Intent; theme: Theme; isLast: boolean;
  /** A day that can no longer be ticked. */
  faded?: boolean;
  /** "Moved to today": this row is the record of an intent that lives on another day now. */
  movedTo?: string;
  arrow?: { icon: keyof typeof Feather.glyphMap; label: string; onPress: () => void };
  onPress?: () => void; onLongPress?: () => void;
}) {
  const quiet = item.completed || !!movedTo;
  return (
    <TouchableOpacity
      activeOpacity={0.7}
      disabled={!onPress && !onLongPress}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={400}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: item.completed, disabled: !onPress }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, borderBottomWidth: isLast ? 0 : 1, borderBottomColor: theme.border }}
    >
      {/* Checkbox — square so it visually contrasts the round dots used elsewhere */}
      <View style={{
        width: 18, height: 18, borderRadius: 5, borderWidth: 1.5, opacity: faded ? 0.85 : 1,
        borderColor: item.completed ? theme.textMain : theme.border, backgroundColor: item.completed ? theme.textMain : 'transparent',
        alignItems: 'center', justifyContent: 'center',
      }}>
        {item.completed && <Feather name="check" size={11} color={theme.bg} />}
      </View>
      <View style={{ flex: 1 }}>
        <Text
          numberOfLines={2}
          style={[{
            color: quiet ? theme.textSub : theme.textMain, fontSize: 13.5, fontWeight: '600', lineHeight: 18,
            textDecorationLine: item.completed ? 'line-through' : 'none', opacity: item.completed ? 0.55 : faded ? 0.85 : 1,
          }, rtlTextStyle(item.label)]}
        >
          {item.label}
        </Text>
        {movedTo && <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '600', marginTop: 2 }}>{movedTo}</Text>}
      </View>
      {/* Carried-over chip — only when this item has been pushed at least once. */}
      {item.pushCount > 0 && !quiet && (
        <View style={{ paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, backgroundColor: hexToRgba('#F59E0B', 0.12) }}>
          <Text style={{ color: '#F59E0B', fontSize: 9, fontWeight: '900', letterSpacing: 0.5 }}>↑{num(item.pushCount)}</Text>
        </View>
      )}
      {item.sourceType && <Feather name={SOURCE_ICON[item.sourceType]} size={11} color={theme.textSub} style={{ opacity: faded ? 0.5 : 0.65 }} />}
      {arrow && (
        <TouchableOpacity
          onPress={arrow.onPress}
          accessibilityRole="button"
          accessibilityLabel={arrow.label}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          style={{ paddingHorizontal: 4, paddingVertical: 2 }}
        >
          <Feather name={arrow.icon} size={15} color={theme.textSub} style={{ opacity: 0.75 }} />
        </TouchableOpacity>
      )}
    </TouchableOpacity>
  );
}
