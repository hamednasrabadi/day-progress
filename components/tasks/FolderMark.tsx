/** How a folder looks everywhere: its icon in its own colour, and the soft tint made from that colour. */
import React, { useEffect } from 'react';
import { View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { tintOver } from '../../lib/color';
import { isFolderIcon } from '../../lib/folderIcon';
import { Text } from '../../lib/typography';
import type { Project } from '../../store/useAppStore';
import type { Theme } from './shared';

/** The open folder's ground and edge. Solid, so rows can overlap without a seam. */
export const folderGround = (theme: Theme, color: string) => tintOver(theme.bg, color, theme.isDark ? 0.11 : 0.08);
export const folderEdge = (theme: Theme, color: string) => tintOver(theme.border, color, 0.28);

/** A small patch of the folder's colour, on a card or on the open folder's ground. */
export const folderChip = (theme: Theme, color: string, onGround = false) => tintOver(onGround ? folderGround(theme, color) : theme.surface, color, theme.isDark ? 0.2 : 0.14);

/** The icon alone, or a dot for a folder without one. `color` replaces the folder's own. */
export function FolderIcon({ icon, color, size, dot = Math.round(size * 0.7) }: { icon?: string; color: string; size: number; dot?: number }) {
  if (!icon) return <View style={{ width: dot, height: dot, borderRadius: dot / 2, backgroundColor: color }} />;
  if (isFolderIcon(icon)) return <Feather name={icon} size={size} color={color} />;
  return <Text allowFontScaling={false} style={{ fontSize: size, lineHeight: Math.round(size * 1.35), textAlign: 'center' }}>{icon}</Text>;
}

/** The icon on a tile of the folder's colour. */
export function FolderTile({ project, theme, size = 36, onGround }: { project: Pick<Project, 'icon' | 'color'>; theme: Theme; size?: number; onGround?: boolean }) {
  return (
    <View style={{ width: size, height: size, borderRadius: Math.round(size * 0.31), alignItems: 'center', justifyContent: 'center', backgroundColor: folderChip(theme, project.color, onGround) }}>
      {/* Mixed with the text colour, so yellow still shows on white. */}
      <FolderIcon icon={project.icon} color={project.icon ? tintOver(project.color, theme.textMain, 0.2) : project.color} size={Math.round(size * 0.5)} dot={Math.round(size / 3)} />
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
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 3, backgroundColor: tintOver(theme.border, color, 0.16) }}>
      <Animated.View style={[{ height: 3, backgroundColor: color }, fill]} />
    </View>
  );
}
