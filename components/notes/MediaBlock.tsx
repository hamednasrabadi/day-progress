/**
 * A photo or voice memo as it is drawn inside a note: `PhotoBlock` at full width in
 * its own proportions, `VoiceBlock` as a card with the player. The editor passes
 * `controls`, and `onRename` for memos.
 */
import React, { useState } from 'react';
import { TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Image } from 'expo-image';
import type { AudioMemo } from '../../store/useAppStore';
import { Text, TextInput } from '../../lib/typography';
import { tr } from '../../lib/i18n';
import { inputAlignFor, inputIsRtl, isRtl, persianSafeInputStyle, textAlignFor } from '../../lib/rtl';
import { AudioPlayer } from './AudioPlayer';

export type MediaTheme = { bg: string; surface: string; border: string; textMain: string; textSub: string };
export type PlayerState = { activeAudioUri: string | null; setActiveAudioUri: (uri: string | null) => void };

export function PhotoBlock({ uri, theme, onPress, controls }: { uri: string; theme: MediaTheme; onPress?: () => void; controls?: React.ReactNode }) {
  // Very tall or very wide photos are cropped to a readable block; tapping shows them whole.
  const [ratio, setRatio] = useState(4 / 3);
  return (
    <View>
      <TouchableOpacity activeOpacity={0.85} disabled={!onPress} onPress={onPress} accessibilityRole="imagebutton" accessibilityLabel={tr('Photo')}>
        <Image
          source={{ uri }} contentFit="cover"
          onLoad={({ source }) => { if (source.width && source.height) setRatio(Math.min(2.4, Math.max(0.75, source.width / source.height))); }}
          style={{ width: '100%', aspectRatio: ratio, borderRadius: 14, backgroundColor: theme.border }}
        />
      </TouchableOpacity>
      {controls}
    </View>
  );
}

export function VoiceBlock({ memo, theme, player, onRename, controls }: { memo: AudioMemo; theme: MediaTheme; player: PlayerState; onRename?: (name: string) => void; controls?: React.ReactNode }) {
  const name = { color: theme.textMain, fontSize: 14, fontWeight: '700' as const };
  return (
    <View style={{ gap: 8, backgroundColor: theme.surface, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: theme.border }}>
      {onRename ? (
        <TextInput
          value={memo.name} onChangeText={onRename} placeholder={tr('Name this voice memo...')} placeholderTextColor={theme.textSub}
          style={[name, { textAlign: inputAlignFor(inputIsRtl(memo.name)), writingDirection: isRtl(memo.name) ? 'rtl' : 'ltr', paddingVertical: 2 }, persianSafeInputStyle]}
        />
      ) : memo.name ? <Text style={[name, { textAlign: textAlignFor(isRtl(memo.name)) }]}>{memo.name}</Text> : null}
      <AudioPlayer uri={memo.uri} durationStr={memo.duration} theme={theme} {...player} />
      {controls}
    </View>
  );
}

/** Up, down and remove under a photo or memo in the editor. A missing handler greys its button out. */
export function MediaControls({ onUp, onDown, onRemove, theme }: { onUp?: () => void; onDown?: () => void; onRemove: () => void; theme: MediaTheme }) {
  const button = (icon: 'chevron-up' | 'chevron-down' | 'x', label: string, onPress?: () => void) => (
    <TouchableOpacity onPress={onPress} disabled={!onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={{ top: 4, bottom: 4 }} style={{ width: 44, height: 36, alignItems: 'center', justifyContent: 'center', opacity: onPress ? 1 : 0.25 }}>
      <Feather name={icon} size={18} color={theme.textSub} />
    </TouchableOpacity>
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      {button('chevron-up', tr('Move up'), onUp)}
      {button('chevron-down', tr('Move down'), onDown)}
      <View style={{ flex: 1 }} />
      {button('x', tr('Remove'), onRemove)}
    </View>
  );
}
