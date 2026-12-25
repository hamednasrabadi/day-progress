/** How a folder looks everywhere: a line icon in the text's colour, on a pale wash of the folder's own. */
import React, { useEffect } from 'react';
import { View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { tintOver } from '../../lib/color';
import { folderIconName } from '../../lib/folderIcon';
import type { Project } from '../../store/useAppStore';
import type { Theme } from './shared';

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
