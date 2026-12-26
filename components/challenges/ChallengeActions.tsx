/** What can be done with a challenge: the same sheet behind "more" on its page and a long press on its card. */
import React from 'react';
import { Platform, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import type { Challenge } from '../../store/useAppStore';
import { tr } from '../../lib/i18n';
import { isRtl, textAlignFor } from '../../lib/rtl';
import type { Theme } from '../../lib/timelineTheme';
import { Text } from '../../lib/typography';
import { SheetModal } from '../tasks/shared';

export type ChallengeActionHandlers = {
  onEdit: (c: Challenge) => void;
  /** Undefined until linking habits is unlocked. */
  onLinkHabits?: (c: Challenge) => void;
  onReopen: (c: Challenge) => void;
  onTrash: (c: Challenge) => void;
};

export function ChallengeActions({ challenge: c, theme, bottom, onClose, onEdit, onLinkHabits, onReopen, onTrash }: ChallengeActionHandlers & {
  challenge: Challenge | null; theme: Theme; bottom: number; onClose: () => void;
}) {
  if (!c) return null;
  const running = c.deadState === 'active';
  // iOS can't open the next window while this one is still leaving.
  const choose = (act: (c: Challenge) => void) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onClose();
    if (Platform.OS === 'ios') setTimeout(() => act(c), 350); else act(c);
  };
  const row = (icon: React.ComponentProps<typeof Feather>['name'], label: string, act: (c: Challenge) => void, danger = false) => (
    <TouchableOpacity
      onPress={() => choose(act)}
      accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 16, height: 54, paddingHorizontal: 24 }}
    >
      <Feather name={icon} size={18} color={danger ? theme.danger : theme.textSub} />
      <Text style={{ color: danger ? theme.danger : theme.textMain, fontSize: 15, fontWeight: '700' }}>{label}</Text>
    </TouchableOpacity>
  );
  const rtl = isRtl(c.title);
  return (
    <SheetModal visible onClose={onClose} theme={theme} bottom={bottom}>
      <Text numberOfLines={1} style={{ color: theme.textMain, fontSize: 17, fontWeight: '800', paddingHorizontal: 24, marginBottom: 8, textAlign: textAlignFor(rtl), writingDirection: rtl ? 'rtl' : 'ltr' }}>{c.title}</Text>
      <View>
        {running ? row('edit-2', tr('Edit'), onEdit) : null}
        {running && onLinkHabits ? row('link-2', tr('Link Habits'), onLinkHabits) : null}
        {c.deadState === 'achieved' ? row('rotate-ccw', tr('Put it back in progress'), onReopen) : null}
        {row('trash-2', tr('Move to Trash'), onTrash, true)}
      </View>
    </SheetModal>
  );
}
