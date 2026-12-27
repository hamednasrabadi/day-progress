/**
 * The editor's tool row, right above the keyboard. Undo and redo (and the running
 * recording) stay put; the rest scrolls. It edits nothing itself: text tools hand a
 * function over text and selection to `onEdit`.
 */
import React, { useState } from 'react';
import { LayoutAnimation, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Text } from '../../lib/typography';
import { IS_RTL, tr } from '../../lib/i18n';
import { PALETTE } from '../../lib/palette';
import { toggleBlock, toggleInline, type BlockKind, type Selection, type TextEdit } from '../../lib/markdownEdit';
import { DEFAULT_HIGHLIGHT_COLOR, HIGHLIGHT_ALPHA, HIGHLIGHT_COLORS, HIGHLIGHT_NAMES } from '../../lib/notesRichText';
import { ColorPicker } from '../ColorPicker';
import { formatSeconds, hexToRgba, type Theme } from './shared';
import { StickerIcon } from './StickerIcon';

type Panel = 'color' | 'highlight' | null;

type Tool = { icon: keyof typeof Feather.glyphMap; label: string; onPress: () => void };

export function EditorToolbar({ theme, format, onUndo, onRedo, canUndo, canRedo, media, stickers, recordingSeconds }: {
  theme: Pick<Theme, 'bg' | 'border' | 'textMain' | 'textSub' | 'danger'>;
  /** Text tools and the note's colour. The diary page leaves them out. */
  format?: {
    onEdit: (edit: (text: string, selection: Selection) => TextEdit) => void;
    color: string;
    onColor: (color: string) => void;
    highlightUnlocked: boolean;
  };
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  media: { photo: () => void; camera: () => void; voice: () => void; videoNote: () => void; video: () => void };
  /** The diary's stickers; the page shows them itself. */
  stickers?: { open: boolean; toggle: () => void };
  /** Null while nothing is being recorded. */
  recordingSeconds: number | null;
}) {
  const [panel, setPanel] = useState<Panel>(null);
  const showPanel = (next: Panel) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setPanel(next);
  };
  const togglePanel = (which: Panel) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    showPanel(panel === which ? null : which);
  };
  const applyHighlight = (name: string) => {
    format?.onEdit((text, selection) => toggleInline(text, selection, name === DEFAULT_HIGHLIGHT_COLOR ? '==' : `=={${name}}`, '=='));
    showPanel(null);
  };
  const block = (kind: BlockKind) => format?.onEdit((text, selection) => toggleBlock(text, selection, kind));

  const lines: Tool[] = [
    { icon: 'check-square', label: tr('Checklist'), onPress: () => block('check') },
    { icon: 'list', label: tr('Bullet list'), onPress: () => block('bullet') },
  ];
  const mediaTools: Tool[] = [
    { icon: 'image', label: tr('Add a photo'), onPress: media.photo },
    { icon: 'camera', label: tr('Take a photo'), onPress: media.camera },
    ...(recordingSeconds === null ? [{ icon: 'mic' as const, label: tr('Record voice'), onPress: media.voice }] : []),
    { icon: 'video', label: tr('Record a video note'), onPress: media.videoNote },
    { icon: 'film', label: tr('Add a video'), onPress: media.video },
  ];
  const button = ({ icon, label, onPress }: Tool) => (
    <TouchableOpacity key={icon} onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={s.tool}>
      <Feather name={icon} size={18} color={theme.textMain} />
    </TouchableOpacity>
  );
  const step = (icon: 'corner-up-left' | 'corner-up-right', label: string, enabled: boolean, onPress: () => void) => (
    <TouchableOpacity onPress={onPress} disabled={!enabled} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !enabled }} style={[s.tool, s.flat, { opacity: enabled ? 1 : 0.25 }]}>
      <Feather name={icon} size={18} color={theme.textMain} />
    </TouchableOpacity>
  );

  const divider = <View style={[s.divider, { backgroundColor: theme.border }]} />;

  return (
    <View style={{ borderTopWidth: 1, borderTopColor: theme.border, backgroundColor: theme.bg }}>
      {panel === 'color' && format && (
        <ColorPicker horizontal maxSize={40} colors={PALETTE} value={format.color} onChange={(c) => { format.onColor(c); showPanel(null); }} ringColor={theme.textMain} borderColor={theme.border} style={{ paddingTop: 12, marginHorizontal: 20 }} />
      )}
      {panel === 'highlight' && (
        <View style={{ flexDirection: 'row', gap: 10, paddingTop: 12, marginHorizontal: 20, alignItems: 'center' }}>
          {HIGHLIGHT_NAMES.map((name) => (
            <TouchableOpacity key={name} onPress={() => applyHighlight(name)} hitSlop={6} style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: hexToRgba(HIGHLIGHT_COLORS[name], HIGHLIGHT_ALPHA), borderWidth: 1, borderColor: HIGHLIGHT_COLORS[name], alignItems: 'center', justifyContent: 'center' }}>
              <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: HIGHLIGHT_COLORS[name] }} />
            </TouchableOpacity>
          ))}
        </View>
      )}
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8, paddingStart: 8 }}>
        {/* The arrows show the direction of time, and in Persian time runs right to left. */}
        {step(IS_RTL ? 'corner-up-right' : 'corner-up-left', tr('Undo'), canUndo, onUndo)}
        {step(IS_RTL ? 'corner-up-left' : 'corner-up-right', tr('Redo'), canRedo, onRedo)}
        {recordingSeconds !== null && (
          <TouchableOpacity onPress={media.voice} accessibilityRole="button" accessibilityLabel={tr('Stop recording')} style={[s.tool, { marginStart: 4, gap: 6, backgroundColor: hexToRgba(theme.danger, 0.1) }]}>
            <Feather name="square" size={14} color={theme.danger} />
            <Text style={{ color: theme.danger, fontWeight: '800', fontSize: 12, fontVariant: ['tabular-nums'] }}>{formatSeconds(recordingSeconds)}</Text>
          </TouchableOpacity>
        )}
        {divider}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 6, paddingEnd: 20, gap: 8, alignItems: 'center' }}>
          {/* The everyday ones come first: these fit without scrolling. */}
          {format && lines.map(button)}
          {format && divider}
          {stickers && (
            <TouchableOpacity onPress={stickers.toggle} accessibilityRole="button" accessibilityLabel={tr('Stickers')} accessibilityState={{ expanded: stickers.open }} style={[s.tool, stickers.open && { backgroundColor: theme.textMain }]}>
              <StickerIcon size={18} color={stickers.open ? theme.bg : theme.textMain} />
            </TouchableOpacity>
          )}
          {mediaTools.map(button)}
          {format && (
            <>
              {divider}
              {button({ icon: 'type', label: tr('Heading'), onPress: () => block('heading') })}
              {/* Feather has no quote icon: this is the quote as the reader draws it. */}
              <TouchableOpacity onPress={() => block('quote')} accessibilityRole="button" accessibilityLabel={tr('Quote')} style={[s.tool, { gap: 4 }]}>
                <View style={{ width: 3, height: 16, borderRadius: 1, backgroundColor: theme.textMain }} />
                <View style={{ gap: 4 }}>
                  <View style={{ width: 11, height: 2, borderRadius: 1, backgroundColor: theme.textMain }} />
                  <View style={{ width: 7, height: 2, borderRadius: 1, backgroundColor: theme.textMain }} />
                </View>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => format.onEdit((text, selection) => toggleInline(text, selection, '**', '**'))} accessibilityRole="button" accessibilityLabel={tr('Bold')} style={s.tool}>
                <Text style={{ width: 18, textAlign: 'center', fontWeight: '900', fontSize: 16, lineHeight: 18, color: theme.textMain }}>B</Text>
              </TouchableOpacity>
              {/* Absent until HIGHLIGHT_COLORS unlocks, then fades in. */}
              {format.highlightUnlocked && (
                <Animated.View entering={FadeIn.duration(300)}>
                  <TouchableOpacity onPress={() => togglePanel('highlight')} accessibilityRole="button" accessibilityLabel={tr('Highlight')} style={s.tool}>
                    <View style={{ paddingHorizontal: 4, borderRadius: 3, backgroundColor: hexToRgba(HIGHLIGHT_COLORS[DEFAULT_HIGHLIGHT_COLOR], HIGHLIGHT_ALPHA) }}>
                      <Text style={{ fontWeight: '900', fontSize: 14, lineHeight: 18, color: theme.textMain }}>H</Text>
                    </View>
                  </TouchableOpacity>
                </Animated.View>
              )}
              {divider}
              <TouchableOpacity onPress={() => togglePanel('color')} accessibilityRole="button" accessibilityLabel={tr('Note color')} style={[s.tool, { gap: 8 }]}>
                <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: format.color }} />
                <Feather name={panel === 'color' ? 'chevron-down' : 'chevron-up'} size={14} color={theme.textSub} />
              </TouchableOpacity>
            </>
          )}
        </ScrollView>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  // 44 pt targets: 38 plus the gap around them.
  tool: { minWidth: 38, height: 38, paddingHorizontal: 10, backgroundColor: 'rgba(150,150,150,0.1)', borderRadius: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  flat: { backgroundColor: 'transparent' },
  divider: { width: 1, height: 18, marginHorizontal: 4 },
});
