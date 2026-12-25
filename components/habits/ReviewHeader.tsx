/** A weekly review as it is read: in the past weeks, and as a note. */
import React from 'react';
import { View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { hexToRgba } from '../../lib/timelineTheme';
import { Text } from '../../lib/typography';
import { MAX_RATING, RATINGS } from '../../lib/weeklyReview';
import { useAppStore, type WeeklyReflection } from '../../store/useAppStore';
import { moodById } from '../notes/shared';
import { Sticker, leanAt } from './Stickers';

type Ink = { textMain: string; textSub: string; border: string };

export function StickerRow({ ids, size = 52 }: { ids: string[]; size?: number }) {
  return (
    <View style={{ flexDirection: 'row' }}>
      {ids.map((id, i) => <View key={`${id}-${i}`} style={{ marginEnd: -size * 0.12, marginTop: i % 2 ? size * 0.1 : 0 }}><Sticker id={id} size={size} lean={leanAt(i)} /></View>)}
    </View>
  );
}

export function ReviewLook({ review, ink, size }: { review: Pick<WeeklyReflection, 'mood' | 'ratings' | 'stickers'>; ink: Ink; size?: number }) {
  const mood = moodById(review.mood);
  const rated = RATINGS.filter(r => review.ratings?.[r.id]);
  if (!mood && !rated.length && !review.stickers?.length) return null;
  return (
    <View style={{ gap: 12 }}>
      {review.stickers?.length || mood ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          {mood ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: hexToRgba(mood.color, 0.18) }}>
                <Feather name={mood.icon} size={15} color={mood.color} />
              </View>
              <Text style={{ color: ink.textMain, fontSize: 14, fontWeight: '800' }}>{mood.label}</Text>
            </View>
          ) : <View />}
          {review.stickers?.length ? <StickerRow ids={review.stickers} size={size} /> : null}
        </View>
      ) : null}
      {rated.map(r => (
        <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Text style={{ flex: 1, color: ink.textSub, fontSize: 12, fontWeight: '700' }}>{r.label}</Text>
          {Array.from({ length: MAX_RATING }, (_, i) => (
            <View key={i} style={{ width: 18, height: 5, borderRadius: 3, backgroundColor: i < review.ratings![r.id] ? ink.textMain : ink.border }} />
          ))}
        </View>
      ))}
    </View>
  );
}

/** The stickers of a review above the note it was saved as. The rest is in the note's own text. */
export function ReviewHeader({ noteId }: { noteId: string }) {
  const stickers = useAppStore(s => s.weeklyReflections[noteId.slice(3)]?.stickers);
  return stickers?.length ? <View style={{ flexDirection: 'row', marginBottom: 16 }}><StickerRow ids={stickers} size={60} /></View> : null;
}
