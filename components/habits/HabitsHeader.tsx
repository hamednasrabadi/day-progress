/** The top of the Habits tab: the day, the strength of it all, and the ways into the profile, the storage and a new habit. */
import React from 'react';
import { TouchableOpacity, View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import { num, percentText, tr } from '../../lib/i18n';
import { dayLabel } from '../../lib/i18n/dates';
import { openProfile } from '../../lib/profileSheet';
import { hexToRgba, strengthColor, type Theme } from '../../lib/timelineTheme';
import { Text } from '../../lib/typography';
import type { CalendarSystem } from '../../store/useAppStore';

export const HabitsHeader = React.memo(function HabitsHeader({ day, calendar, strength, archived, showBack, theme, onToday, onJump, onCalendar, onStrength, onStorage, onAdd }: {
  day: string; calendar: CalendarSystem;
  /** Null while there is none, or it is still locked. */
  strength: number | null;
  archived: number;
  /** Another day is chosen, or today is out of sight. */
  showBack: boolean;
  theme: Theme;
  onToday: () => void; onJump: () => void; onCalendar: () => void; onStrength: () => void; onStorage: () => void; onAdd: () => void;
}) {
  // Room for the title, "Back to today" and three icons on one line.
  const narrow = useWindowDimensions().width < 400;
  return (
    <View style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
      <View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Text style={{ fontSize: 32, fontWeight: '900', color: theme.textMain, letterSpacing: -1 }}>{tr('Habits.')}</Text>
          {showBack && (
            <Animated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(120)}>
              <TouchableOpacity onPress={onToday} hitSlop={8} accessibilityRole="button" accessibilityLabel={tr('Back to today')} style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.surface }}>
                <Text style={{ color: theme.textMain, fontSize: 11, fontWeight: '800' }}>{narrow ? tr('Today') : tr('Back to today')}</Text>
              </TouchableOpacity>
            </Animated.View>
          )}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 3 }}>
          <TouchableOpacity
            onPress={onJump}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 6 }}
            accessibilityRole="button"
            accessibilityHint={tr('Go to a day')}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
          >
            <Feather name="calendar" size={12} color={theme.textMain} />
            <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '700' }}>{dayLabel(day, calendar, { weekday: true })}</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={onCalendar} hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}>
            <Text style={{ fontSize: 9, color: theme.textSub, opacity: 0.5, fontWeight: '900', letterSpacing: 0.5 }}>• {calendar === 'shamsi' ? tr('SHAMSI') : tr('GREGORIAN')}</Text>
          </TouchableOpacity>
          {strength !== null && (
            <TouchableOpacity onPress={onStrength} hitSlop={10} style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6, backgroundColor: hexToRgba(strengthColor(strength, theme, theme.success), 0.15) }}>
              <Text style={{ fontSize: 10, fontWeight: '900', color: strengthColor(strength, theme, theme.success) }}>{percentText(strength)}</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 16, alignItems: 'center' }}>
        {/* The profile, and the app's only way into the settings. */}
        <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); openProfile('profile'); }} hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }} accessibilityRole="button" accessibilityLabel={tr('Profile and settings')}>
          <Feather name="user" size={20} color={theme.textMain} />
        </TouchableOpacity>
        {/* Storage/archive — always available (ungated). Count is an absolute
            superscript so a changing archived total never reflows the row. */}
        <TouchableOpacity onPress={onStorage} hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}>
          <View style={{ width: 20, height: 20, alignItems: 'center', justifyContent: 'center' }}>
            <Feather name="archive" size={20} color={theme.textMain} />
            {archived > 0 && (
              <Text style={{ position: 'absolute', top: -7, right: -9, color: theme.textSub, fontSize: 10, fontWeight: '700', opacity: 0.5, fontVariant: ['tabular-nums'] }}>{num(archived)}</Text>
            )}
          </View>
        </TouchableOpacity>
        <TouchableOpacity onPress={onAdd} hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}>
          <Feather name="plus-circle" size={22} color={theme.textMain} />
        </TouchableOpacity>
      </View>
    </View>
  );
});
