/**
 * Shared swatch grid used by every color picker in the app (Tasks, Projects,
 * Habits, Notes, Challenges). Centralizing it means the swatch size, the
 * selected-state treatment (ring + slight scale) and the tap haptic are
 * identical everywhere by construction — the pickers can't drift apart again.
 *
 * Sizing is RESPONSIVE: swatches are computed to fill the measured row width
 * with a consistent `gap`, clamped to [minSize, maxSize]. That keeps the row
 * tight and even on any screen — small phones shrink the swatches, large phones
 * grow them — instead of `space-between` leaving big holes between fixed-size
 * dots (the "too much empty space" problem).
 *
 * The palette is passed in (PALETTE / PROJECT_PALETTE / CHALLENGE_PALETTE from
 * lib/palette.ts), and `rows` controls the layout: 2 for the standard grids, 1
 * for the minimal project row.
 *
 * After the ready-made colours come the user's own, the same in every picker, and a
 * "+" that mixes a new one. Holding one of the user's own opens it to change or remove.
 *
 * The component owns the haptic — callers should NOT fire their own on
 * `onChange`, or the tap will buzz twice.
 */
import React, { useState } from 'react';
import { View, ScrollView, TouchableOpacity, ViewStyle, LayoutChangeEvent } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import { parseHex } from '../lib/color';
import { tr } from '../lib/i18n';
import { useAppStore } from '../store/useAppStore';
import { ColorMixer } from './ColorMixer';

type ColorPickerProps = {
  colors: string[];
  value: string;
  onChange: (color: string) => void;
  // Selected ring color — pass the theme's primary text color (theme.textMain).
  ringColor: string;
  // Faint edge so pale swatches read against the surface — pass theme.border.
  borderColor: string;
  rows?: number;       // rows of ready-made colours, default 2
  gap?: number;        // horizontal + vertical spacing, default 14
  minSize?: number;    // swatch clamp (small screens), default 28
  maxSize?: number;    // swatch clamp (large screens), default 46
  // One fixed-size, horizontally-scrollable row instead of the responsive grid:
  // no width measuring, so it paints at its final size with no open-jump. Used by Notes.
  horizontal?: boolean;
  style?: ViewStyle;   // outer container style (margins, borders, etc.)
};

const ADD = '+';

export function ColorPicker({
  colors, value, onChange, ringColor, borderColor,
  rows = 2, gap = 14, minSize = 28, maxSize = 46, horizontal = false, style,
}: ColorPickerProps) {
  const [width, setWidth] = useState(0);
  const customColors = useAppStore(s => s.customColors);
  const own = customColors.filter(c => !colors.includes(c));
  const [mixing, setMixing] = useState<{ start: string; saved: boolean } | null>(null);
  const cells = [...colors, ...own, ADD];

  // Enough per row for the ready-made colours and the "+"; the user's own add rows below.
  const perRow = Math.ceil((colors.length + 1) / rows);
  // Fill the measured width with `gap` spacing; clamp so it never gets silly.
  // Falls back to maxSize for the first frame before onLayout measures.
  const size = !horizontal && width > 0
    ? Math.max(minSize, Math.min(maxSize, Math.floor((width - gap * (perRow - 1)) / perRow)))
    : maxSize;

  const cell = (c: string) => {
    const selected = value === c;
    const round = { width: size, height: size, borderRadius: size / 2 };
    if (c === ADD) return (
      <TouchableOpacity
        key={c}
        activeOpacity={0.8}
        onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setMixing({ start: parseHex(value ?? '') ?? colors[0], saved: false }); }}
        accessibilityRole="button"
        accessibilityLabel={tr('Mix your own color')}
        style={{ ...round, borderWidth: 1.5, borderStyle: 'dashed', borderColor: ringColor, opacity: 0.55, alignItems: 'center', justifyContent: 'center' }}
      >
        <Feather name="plus" size={Math.round(size * 0.45)} color={ringColor} />
      </TouchableOpacity>
    );
    return (
      <TouchableOpacity
        key={c}
        activeOpacity={0.8}
        onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onChange(c); }}
        onLongPress={own.includes(c) ? () => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); setMixing({ start: c, saved: true }); } : undefined}
        accessibilityRole="button"
        accessibilityLabel={c}
        accessibilityState={{ selected }}
        style={{
          ...round,
          backgroundColor: c,
          borderWidth: selected ? 2.5 : 0.5,
          borderColor: selected ? ringColor : borderColor,
          transform: [{ scale: selected ? 1.1 : 1 }],
        }}
      />
    );
  };

  const mixer = mixing ? <ColorMixer {...mixing} onPick={onChange} onClose={() => setMixing(null)} /> : null;

  // Notes: one fixed-size row that scrolls to reach every swatch. It paints at its
  // final size on the first frame, so it never opens-then-resizes.
  if (horizontal) {
    return (
      <View style={style}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ flexDirection: 'row', gap, alignItems: 'center', paddingVertical: 4, paddingHorizontal: 4 }}
        >
          {cells.map(cell)}
        </ScrollView>
        {mixer}
      </View>
    );
  }

  const chunks: string[][] = [];
  for (let i = 0; i < cells.length; i += perRow) chunks.push(cells.slice(i, i + perRow));

  const onLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w && Math.abs(w - width) > 0.5) setWidth(w);
  };

  return (
    <View style={style} onLayout={onLayout}>
      {chunks.map((row, ri) => (
        <View key={ri} style={{ flexDirection: 'row', gap, marginBottom: ri === chunks.length - 1 ? 0 : gap }}>
          {row.map(cell)}
        </View>
      ))}
      {mixer}
    </View>
  );
}
