/**
 * A note's voice memos and photos, as the reader and an opened capsule show them.
 */
import React from 'react';
import { ScrollView, TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import { Text } from '../../lib/typography';
import { isRtl, textAlignFor } from '../../lib/rtl';
import type { MediaHolder } from '../../lib/noteMedia';
import { AudioPlayer } from './AudioPlayer';

export function NoteAttachments({ note, theme, activeAudioUri, setActiveAudioUri, onOpenPhoto }: {
  note: MediaHolder;
  theme: { bg: string; surface: string; border: string; textMain: string };
  activeAudioUri: string | null;
  setActiveAudioUri: (uri: string | null) => void;
  onOpenPhoto: (uris: string[], index: number) => void;
}) {
  const photos = note.imageUris ?? [];
  const memos = note.audio ?? [];
  return (
    <>
      {memos.length > 0 && (
        <View style={{ marginTop: 24, gap: 10 }}>
          {memos.map((memo) => (
            <View key={memo.id} style={{ gap: 6, backgroundColor: theme.surface, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: theme.border }}>
              {memo.name ? <Text style={{ color: theme.textMain, fontSize: 14, fontWeight: '700', textAlign: textAlignFor(isRtl(memo.name)), marginBottom: 4 }}>{memo.name}</Text> : null}
              <AudioPlayer uri={memo.uri} durationStr={memo.duration} theme={theme} activeAudioUri={activeAudioUri} setActiveAudioUri={setActiveAudioUri} />
            </View>
          ))}
        </View>
      )}
      {photos.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 24 }} contentContainerStyle={{ gap: 10 }}>
          {photos.map((uri, idx) => (
            <TouchableOpacity key={`${uri}-${idx}`} onPress={() => onOpenPhoto(photos, idx)} activeOpacity={0.8}>
              <Image source={{ uri }} contentFit="cover" style={{ width: 160, height: 160, borderRadius: 14, backgroundColor: theme.border }} />
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}
    </>
  );
}
