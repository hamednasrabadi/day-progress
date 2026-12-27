/** What can be done with a challenge: the same sheet behind "more" on its page and a long press on its card. */
import React, { useRef } from 'react';
import { TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import type { Challenge } from '../../store/useAppStore';
import { tr } from '../../lib/i18n';
import { isRtl, textAlignFor } from '../../lib/rtl';
import type { Theme } from '../../lib/timelineTheme';
import { Text } from '../../lib/typography';
import type { SheetHandle } from '../motion/Sheet';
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
  const sheet = useRef<SheetHandle>(null);
  // What was chosen runs once the sheet is out of sight.
  const next = useRef<(() => void) | null>(null);
  if (!c) return null;
  const running = c.deadState === 'active';
  const closed = () => { const act = next.current; next.current = null; onClose(); act?.(); };
  const choose = (act: (c: Challenge) => void) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    next.current = () => act(c);
    sheet.current?.close();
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
    <SheetModal ref={sheet} visible onClose={closed} theme={theme} bottom={bottom}>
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
