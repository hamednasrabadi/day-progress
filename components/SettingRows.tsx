/** The rows of the profile sheet: a small label over a card, and in it one line for each thing. */
import React from 'react';
import { ActivityIndicator, Switch, TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import type { Theme } from '../lib/timelineTheme';
import { Text } from '../lib/typography';
import { GlidePills } from './motion/GlidePills';

export type IconName = keyof typeof Feather.glyphMap;
const tap = () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

export const GroupLabel = ({ theme, children }: { theme: Theme; children: string }) => (
  <Text accessibilityRole="header" style={{ color: theme.textSub, fontSize: 11, fontWeight: '800', letterSpacing: 1, marginBottom: 8, paddingHorizontal: 4 }}>{children}</Text>
);

/** Its rows with a line between them. `note` stands under the card. */
export function Group({ label, note, theme, children }: { label?: string; note?: string | null; theme: Theme; children: React.ReactNode }) {
  return (
    <View style={{ marginBottom: 24 }}>
      {label ? <GroupLabel theme={theme}>{label}</GroupLabel> : null}
      <View style={{ backgroundColor: theme.bg, borderRadius: 14, overflow: 'hidden' }}>
        {React.Children.toArray(children).map((row, i) => <View key={i} style={i ? { borderTopWidth: 1, borderTopColor: theme.border } : null}>{row}</View>)}
      </View>
      {note ? <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '500', lineHeight: 18, marginTop: 8, paddingHorizontal: 4 }}>{note}</Text> : null}
    </View>
  );
}

type RowProps = {
  theme: Theme;
  title: string;
  note?: string;
  icon?: IconName | React.ReactElement;
  iconColor?: string;
  /** At the end of the line. */
  children?: React.ReactNode;
  onPress?: () => void;
  busy?: boolean;
  disabled?: boolean;
  /** For a row that is a switch. */
  checked?: boolean;
};

export function Row({ theme, title, note, icon, iconColor, children, onPress, busy, disabled, checked }: RowProps) {
  const inside = (
    <>
      {busy ? <ActivityIndicator size={18} color={theme.textMain} /> : typeof icon === 'string' ? <Feather name={icon} size={18} color={iconColor ?? theme.textMain} /> : icon}
      <View style={{ flex: 1 }}>
        <Text style={{ color: theme.textMain, fontSize: 15, fontWeight: '600' }}>{title}</Text>
        {note ? <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '500', lineHeight: 18, marginTop: 2 }}>{note}</Text> : null}
      </View>
      {children}
    </>
  );
  const line = { minHeight: 54, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12, paddingHorizontal: 16, paddingVertical: 12 };
  if (!onPress) return <View style={line}>{inside}</View>;
  const isSwitch = checked !== undefined;
  return (
    <TouchableOpacity
      onPress={() => { tap(); onPress(); }} disabled={busy || disabled} style={[line, disabled && !busy ? { opacity: 0.45 } : null]}
      accessibilityRole={isSwitch ? 'switch' : 'button'} accessibilityLabel={note ? `${title}. ${note}` : title} accessibilityState={{ busy, disabled: busy || disabled, ...(isSwitch ? { checked } : null) }}
    >
      {inside}
    </TouchableOpacity>
  );
}

/** The whole line switches, not only the small switch at its end. */
export function SwitchRow({ on, onChange, ...row }: Pick<RowProps, 'theme' | 'title' | 'note'> & { on: boolean; onChange: (on: boolean) => void }) {
  return (
    <Row {...row} checked={on} onPress={() => onChange(!on)}>
      <View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <Switch value={on} trackColor={{ false: row.theme.border, true: row.theme.accent }} thumbColor="#FFF" />
      </View>
    </Row>
  );
}

/** One out of two short words, at the end of the line. */
export function ChoiceRow<T extends string>({ ids, value, onChange, label, ...row }: Pick<RowProps, 'theme' | 'title' | 'note'> & { ids: readonly T[]; value: T; onChange: (id: T) => void; label: (id: T) => string }) {
  const { theme } = row;
  return (
    <Row {...row}>
      <View style={{ backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, borderRadius: 11, padding: 2 }}>
        <GlidePills ids={ids} value={value} onPress={(id) => { if (id === value) return; tap(); onChange(id); }} chip={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, alignItems: 'center' }} off={{}} on={theme.textMain}>
          {(id, on) => <Text style={{ color: on ? theme.bg : theme.textSub, fontSize: 13, fontWeight: '700' }}>{label(id)}</Text>}
        </GlidePills>
      </View>
    </Row>
  );
}
