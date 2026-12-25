/**
 * The attachments that have no place in the text, below it: notes from before media
 * could be placed show all of theirs here.
 */
import React from 'react';
import { ScrollView, TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import type { Media } from '../../lib/noteMedia';
import { VoiceBlock, type MediaTheme, type PlayerState } from './MediaBlock';

export function NoteAttachments({ media, theme, player, onOpenPhoto }: {
  media: Media[]; theme: MediaTheme; player: PlayerState; onOpenPhoto: (uri: string) => void;
}) {
  const photos = media.flatMap((m) => (m.kind === 'photo' ? [m.uri] : []));
  const memos = media.flatMap((m) => (m.kind === 'voice' ? [m.memo] : []));
  return (
    <>
      {memos.length > 0 && (
        <View style={{ marginTop: 24, gap: 10 }}>
          {memos.map((memo) => <VoiceBlock key={memo.id} memo={memo} theme={theme} player={player} />)}
        </View>
      )}
      {photos.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 24 }} contentContainerStyle={{ gap: 10 }}>
          {photos.map((uri) => (
            <TouchableOpacity key={uri} onPress={() => onOpenPhoto(uri)} activeOpacity={0.8}>
              <Image source={{ uri }} contentFit="cover" style={{ width: 160, height: 160, borderRadius: 14, backgroundColor: theme.border }} />
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}
    </>
  );
}
