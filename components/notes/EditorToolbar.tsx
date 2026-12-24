/**
 * The editor's tool row: attach, format, colour. It edits nothing itself: text
 * tools hand a function over text and selection to `onEdit`.
 */
import React, { useState } from 'react';
import { LayoutAnimation, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Text } from '../../lib/typography';
import { tr } from '../../lib/i18n';
import { PALETTE } from '../../lib/palette';
import { type Selection, type TextEdit, toggleBlock, toggleInline } from '../../lib/markdownEdit';
import { DEFAULT_HIGHLIGHT_COLOR, HIGHLIGHT_ALPHA, HIGHLIGHT_COLORS, HIGHLIGHT_NAMES } from '../../lib/notesRichText';
import { ColorPicker } from '../ColorPicker';
import { formatSeconds, hexToRgba, type Theme } from './shared';

type Panel = 'color' | 'highlight' | null;

export function EditorToolbar({ theme, color, onColor, onEdit, onPhoto, onCamera, onRecord, recordingSeconds, highlightUnlocked }: {
  theme: Theme;
  color: string;
  onColor: (color: string) => void;
  onEdit: (edit: (text: string, selection: Selection) => TextEdit) => void;
  onPhoto: () => void;
  onCamera: () => void;
  onRecord: () => void;
  /** Null while nothing is being recorded. */
  recordingSeconds: number | null;
  highlightUnlocked: boolean;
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
    onEdit((text, selection) => toggleInline(text, selection, name === DEFAULT_HIGHLIGHT_COLOR ? '==' : `=={${name}}`, '=='));
    showPanel(null);
  };
  const recording = recordingSeconds !== null;

  return (
    <View style={{ paddingBottom: 10 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" contentContainerStyle={{ paddingHorizontal: 20, paddingRight: 48, gap: 10, alignItems: 'center' }}>
        <TouchableOpacity onPress={onPhoto} style={s.tool}><Feather name="image" size={18} color={theme.textMain} /></TouchableOpacity>
        <TouchableOpacity onPress={onCamera} style={s.tool}><Feather name="camera" size={18} color={theme.textMain} /></TouchableOpacity>
        <TouchableOpacity onPress={onRecord} style={[s.tool, recording && { backgroundColor: hexToRgba(theme.danger, 0.1) }]}>
          <Feather name="mic" size={18} color={recording ? theme.danger : theme.textMain} />
          {recording && <Text style={{ color: theme.danger, fontWeight: '800', fontSize: 12, marginLeft: 6 }}>{formatSeconds(recordingSeconds)}</Text>}
        </TouchableOpacity>
        <View style={s.divider} />
        <TouchableOpacity onPress={() => onEdit((text, selection) => toggleBlock(text, selection, 'bullet'))} style={s.tool}><Feather name="list" size={18} color={theme.textMain} /></TouchableOpacity>
        <TouchableOpacity onPress={() => onEdit((text, selection) => toggleBlock(text, selection, 'check'))} style={s.tool}><Feather name="check-square" size={18} color={theme.textMain} /></TouchableOpacity>
        <TouchableOpacity onPress={() => onEdit((text, selection) => toggleBlock(text, selection, 'heading'))} style={s.tool}><Feather name="type" size={18} color={theme.textMain} /></TouchableOpacity>
        <TouchableOpacity onPress={() => onEdit((text, selection) => toggleInline(text, selection, '**', '**'))} style={s.tool}><Text style={{ fontWeight: '900', fontSize: 16, color: theme.textMain }}>B</Text></TouchableOpacity>
        {/* Absent until HIGHLIGHT_COLORS unlocks, then fades in. */}
        {highlightUnlocked && (
          <Animated.View entering={FadeIn.duration(300)}>
            <TouchableOpacity onPress={() => togglePanel('highlight')} style={s.tool}>
              <View style={{ paddingHorizontal: 4, paddingVertical: 1, borderRadius: 3, backgroundColor: hexToRgba(HIGHLIGHT_COLORS[DEFAULT_HIGHLIGHT_COLOR], HIGHLIGHT_ALPHA) }}>
                <Text style={{ fontWeight: '900', fontSize: 14, color: theme.textMain, letterSpacing: 0.5 }}>H</Text>
              </View>
            </TouchableOpacity>
          </Animated.View>
        )}
        <View style={s.divider} />
        <TouchableOpacity onPress={() => togglePanel('color')} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(150,150,150,0.1)', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 100 }}>
          <View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: color }} />
          <Feather name={panel === 'color' ? 'chevron-up' : 'chevron-down'} size={14} color={theme.textSub} />
        </TouchableOpacity>
      </ScrollView>
      {panel === 'color' && (
        <ColorPicker horizontal maxSize={40} colors={PALETTE} value={color} onChange={(c) => { onColor(c); showPanel(null); }} ringColor={theme.textMain} borderColor={theme.border} style={{ marginTop: 12, paddingTop: 12, marginHorizontal: 24, borderTopWidth: 1, borderTopColor: theme.border }} />
      )}
      {panel === 'highlight' && (
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 12, paddingTop: 12, marginHorizontal: 24, borderTopWidth: 1, borderTopColor: theme.border, alignItems: 'center' }}>
          <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '900', letterSpacing: 0.6, marginRight: 4 }}>{tr('HIGHLIGHT')}</Text>
          {HIGHLIGHT_NAMES.map((name) => (
            <TouchableOpacity key={name} onPress={() => applyHighlight(name)} style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: hexToRgba(HIGHLIGHT_COLORS[name], HIGHLIGHT_ALPHA), borderWidth: 1, borderColor: HIGHLIGHT_COLORS[name], alignItems: 'center', justifyContent: 'center' }}>
              <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: HIGHLIGHT_COLORS[name] }} />
            </TouchableOpacity>
          ))}
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  tool: { padding: 10, backgroundColor: 'rgba(150,150,150,0.1)', borderRadius: 10, flexDirection: 'row', alignItems: 'center' },
  divider: { width: 1, height: 16, backgroundColor: '#333', marginHorizontal: 4 },
});
