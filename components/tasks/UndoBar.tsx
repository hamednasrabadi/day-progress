/** "3 tasks archived · Undo", above the quick-add bar for a few seconds. */
import React, { useEffect } from 'react';
import { TouchableOpacity } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { tr } from '../../lib/i18n';
import { Text } from '../../lib/typography';
import type { Theme } from './shared';

const STAYS = 6000;

export function UndoBar({ message, theme, onUndo, onGone }: { message: string; theme: Theme; onUndo: () => void; onGone: () => void }) {
  useEffect(() => {
    const timer = setTimeout(onGone, STAYS);
    return () => clearTimeout(timer);
  }, [onGone]);
  return (
    <Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(180)} style={{ position: 'absolute', bottom: 12, left: 20, right: 20, height: 50, borderRadius: 14, backgroundColor: theme.textMain, flexDirection: 'row', alignItems: 'center', paddingLeft: 18 }}>
      <Text numberOfLines={1} style={{ flex: 1, color: theme.bg, fontSize: 13, fontWeight: '700' }}>{message}</Text>
      <TouchableOpacity onPress={onUndo} accessibilityRole="button" style={{ alignSelf: 'stretch', justifyContent: 'center', paddingHorizontal: 18 }}>
        <Text style={{ color: theme.bg, fontSize: 13, fontWeight: '900' }}>{tr('Undo')}</Text>
      </TouchableOpacity>
    </Animated.View>
  );
}
