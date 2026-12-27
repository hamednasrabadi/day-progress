/**
 * What a note holds, as small icons on its card: three at most, the ones that matter
 * most. Each sits in a box of its own and the row never shrinks, so neither a long
 * folder name beside it nor a phone that draws icons wider can push them together.
 */
import React from 'react';
import { View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { num, tr } from '../../lib/i18n';
import { Text } from '../../lib/typography';
import type { Note } from '../../store/useAppStore';
import { PinIcon } from './PinIcon';

const MOST = 3;
const SLOT = 16;

export function NoteMarks({ note, pageCount, theme }: { note: Note; pageCount: number; theme: { textMain: string; textSub: string } }) {
  const media = ([['video', note.videos], ['image', note.imageUris], ['mic', note.audio]] as const)
    .flatMap(([icon, files]) => (files?.length ? [icon] : []))
    .slice(0, MOST - (note.isPinned ? 1 : 0) - (pageCount > 0 ? 1 : 0));
  if (!note.isPinned && !pageCount && !media.length) return null;
  const slot = { width: SLOT, height: SLOT, alignItems: 'center' as const, justifyContent: 'center' as const, marginLeft: 6 };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', flexShrink: 0, marginLeft: 4 }}>
      {pageCount > 0 ? (
        <View accessible accessibilityLabel={tr('{count} pages', { count: pageCount })} style={{ flexDirection: 'row', alignItems: 'center', flexShrink: 0, opacity: 0.7 }}>
          <View style={slot}><Feather name="layers" size={12} color={theme.textSub} /></View>
          <Text style={{ color: theme.textSub, fontSize: 11, lineHeight: SLOT, fontWeight: '700', marginLeft: 2 }}>{num(pageCount)}</Text>
        </View>
      ) : null}
      {media.map(icon => <View key={icon} style={[slot, { opacity: 0.6 }]}><Feather name={icon} size={12} color={theme.textSub} /></View>)}
      {note.isPinned ? <View style={slot}><PinIcon size={13} color={theme.textMain} filled /></View> : null}
    </View>
  );
}
