/** How a folder looks everywhere: a line icon in the text's colour, on a pale wash of the folder's own. */
import React, { useEffect } from 'react';
import { TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { tintOver } from '../../lib/color';
import { folderIconName } from '../../lib/folderIcon';
import { IS_RTL, ratio, tr } from '../../lib/i18n';
import { Text } from '../../lib/typography';
import type { Project } from '../../store/useAppStore';
import { rtlTextStyle, type Theme } from './shared';

/** The folder's colour as a pastel, like the highlighter inks in Notes (blue comes out as theirs does). */
const pastel = (color: string) => tintOver(color, '#FFFFFF', 0.35);

/** The open folder's ground, title included. Fainter than a highlighted word: it is a whole panel. Solid, so rows can overlap without a seam. */
export const folderGround = (theme: Theme, color: string) => tintOver(theme.bg, pastel(color), 0.05);

/** A small patch of the same pastel, on a card or on the open folder's ground. */
export const folderChip = (theme: Theme, color: string, onGround = false) => tintOver(onGround ? folderGround(theme, color) : theme.surface, pastel(color), theme.isDark ? 0.1 : 0.14);

export function FolderIcon({ icon, color, size }: { icon?: string; color: string; size: number }) {
  return <Feather name={folderIconName(icon)} size={size} color={color} />;
}

/** The icon on its patch. */
export function FolderTile({ project, theme, size = 36, onGround }: { project: Pick<Project, 'icon' | 'color'>; theme: Theme; size?: number; onGround?: boolean }) {
  return (
    <View style={{ width: size, height: size, borderRadius: Math.round(size * 0.31), alignItems: 'center', justifyContent: 'center', backgroundColor: folderChip(theme, project.color, onGround) }}>
      <FolderIcon icon={project.icon} color={theme.textMain} size={Math.round(size * 0.5)} />
    </View>
  );
}

/** The thin line along the bottom of a folder's title. Key it by folder: a recycled row must not slide from another one's value. */
export function FolderProgress({ done, total, color, theme }: { done: number; total: number; color: string; theme: Theme }) {
  const share = total > 0 ? done / total : 0;
  const filled = useSharedValue(share);
  useEffect(() => { filled.value = withTiming(share, { duration: 450, easing: Easing.out(Easing.cubic) }); }, [share, filled]);
  const fill = useAnimatedStyle(() => ({ width: `${filled.value * 100}%` }));
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 3, backgroundColor: theme.border }}>
      <Animated.View style={[{ height: 3, backgroundColor: color }, fill]} />
    </View>
  );
}

/** A folder's title, for one's own and for the ones shared in a circle. Open, it is the top of the panel that FolderPanel continues under it. */
export function FolderHead({ project, done, total, isOpen, sprout, note, aside, buttons, onPress, onLongPress, theme }: {
  project: Pick<Project, 'name' | 'icon' | 'color'>; done: number; total: number; isOpen: boolean; theme: Theme;
  /** Marks a dormant folder along its edge. */
  sprout?: boolean;
  /** Under the name, in place of how much is done. */
  note?: React.ReactNode;
  /** After how much is done. */
  aside?: React.ReactNode;
  /** Before the arrow while it is open. */
  buttons?: React.ReactNode;
  onPress: () => void; onLongPress?: () => void;
}) {
  return (
    // Every side has a value in both states: a border width that is taken away again makes Android clip all of the title.
    <View style={{ marginBottom: isOpen ? 0 : 16, backgroundColor: theme.bg, borderTopLeftRadius: 20, borderTopRightRadius: 20, borderBottomLeftRadius: isOpen ? 0 : 20, borderBottomRightRadius: isOpen ? 0 : 20, borderTopWidth: 1, borderRightWidth: 1, borderBottomWidth: isOpen ? 0 : 1, borderLeftWidth: sprout && !isOpen ? 4 : 1, borderColor: theme.border, borderLeftColor: sprout && !isOpen ? '#10B981' : theme.border, overflow: 'hidden' }}>
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onPress(); }}
        onLongPress={onLongPress && (() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); onLongPress(); })}
        delayLongPress={300}
        accessibilityState={{ expanded: isOpen }}
        style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingTop: 16, paddingBottom: 19, backgroundColor: isOpen ? folderGround(theme, project.color) : theme.surface }}
      >
        <FolderTile project={project} theme={theme} onGround={isOpen} />
        <View style={{ flex: 1, paddingLeft: 14, paddingRight: 12 }}>
          <Text style={[{ color: theme.textMain, fontSize: 18, fontWeight: '900', letterSpacing: -0.5, textAlign: 'left' }, rtlTextStyle(project.name)]}>{project.name}</Text>
          {note ?? (total > 0 ? (
            // Under the name, not beside it: an open folder's buttons already take that room on a small phone.
            <View style={{ alignSelf: rtlTextStyle(project.name) && !IS_RTL ? 'flex-end' : 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 5 }}>
              <View accessible accessibilityLabel={tr('{done} of {total} done', { done, total })} style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, backgroundColor: folderChip(theme, project.color, isOpen) }}>
                <Text style={{ color: theme.textMain, fontSize: 11, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{ratio(done, total)}</Text>
              </View>
              {aside}
            </View>
          ) : null)}
        </View>
        {isOpen && buttons ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, marginRight: 16 }}>{buttons}</View> : null}
        <Feather name={isOpen ? 'chevron-up' : 'chevron-down'} size={20} color={theme.textSub} />
        {total > 0 && !note ? <FolderProgress done={done} total={total} color={project.color} theme={theme} /> : null}
      </TouchableOpacity>
    </View>
  );
}

/**
 * The open folder's body. In the Tasks list each of its rows draws its own slice, and the last one closes it:
 * solid, and reaching a pixel up, so no line shows where two slices meet.
 */
export const FolderPanel = ({ color, isFirst, isLast, theme, children }: { color: string; isFirst: boolean; isLast: boolean; theme: Theme; children: React.ReactNode }) => (
  <View style={{ marginTop: -1, paddingTop: isFirst ? 13 : 1, paddingHorizontal: 12, backgroundColor: folderGround(theme, color), borderColor: theme.border, borderLeftWidth: 1, borderRightWidth: 1, ...(isLast ? { borderBottomWidth: 1, borderBottomLeftRadius: 20, borderBottomRightRadius: 20, marginBottom: 16 } : {}) }}>
    {children}
  </View>
);

/** The line over a folder's finished tasks: it shows and hides them. */
export function FolderDone({ count, isOpen, onPress, theme }: { count: number; isOpen: boolean; onPress: () => void; theme: Theme }) {
  return (
    <TouchableOpacity
      onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onPress(); }}
      activeOpacity={0.7}
      hitSlop={{ top: 8, bottom: 4 }}
      accessibilityRole="button"
      accessibilityState={{ expanded: isOpen }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 4, marginTop: 4, marginBottom: 12, minHeight: 32 }}
    >
      <Text style={{ color: tintOver(theme.textSub, theme.textMain, 0.4), fontSize: 13, fontWeight: '800' }}>{tr('Completed ({count})', { count })}</Text>
      <View style={{ flex: 1, height: 1, backgroundColor: theme.border }} />
      <Feather name={isOpen ? 'chevron-up' : 'chevron-down'} size={16} color={theme.textSub} />
    </TouchableOpacity>
  );
}
