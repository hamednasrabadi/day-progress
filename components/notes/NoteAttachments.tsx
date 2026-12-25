/**
 * The attachments that have no place in the text, below it: notes from before media
 * could be placed show all of theirs here.
 */
import React from 'react';
import { ScrollView, TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import type { Media } from '../../lib/noteMedia';
import { VoiceBlock, type MediaTheme, type PlayerState } from './MediaBlock';
import { VideoBlock } from './VideoBlock';

export function NoteAttachments({ media, accent, theme, player, onOpenPhoto }: {
  media: Media[]; accent: string; theme: MediaTheme; player: PlayerState; onOpenPhoto: (uri: string) => void;
}) {
  const photos = media.flatMap((m) => (m.kind === 'photo' ? [m.uri] : []));
  const memos = media.flatMap((m) => (m.kind === 'voice' ? [m.memo] : []));
  const clips = media.flatMap((m) => (m.kind === 'video' ? [m.clip] : []));
  return (
    <>
      {memos.length > 0 && (
        <View style={{ marginTop: 24, gap: 10 }}>
          {memos.map((memo) => <VoiceBlock key={memo.id} memo={memo} theme={theme} player={player} />)}
        </View>
      )}
      {clips.map((clip) => <View key={clip.id} style={{ marginTop: 24 }}><VideoBlock clip={clip} accent={accent} theme={theme} player={player} /></View>)}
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
