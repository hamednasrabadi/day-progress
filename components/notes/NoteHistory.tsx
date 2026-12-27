/**
 * The earlier versions of a note, inside its own window: a list, each one to read in full,
 * and Restore. Restoring puts the current words into History, so it can be taken back.
 */
import React, { useState } from 'react';
import { ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import { useAppStore, type CalendarSystem, type Note, type NoteSnapshot } from '../../store/useAppStore';
import { Text } from '../../lib/typography';
import { tr } from '../../lib/i18n';
import { clockTime } from '../../lib/i18n/dates';
import { deleteUnusedMedia } from '../../lib/noteFiles';
import { mediaUris, withoutMedia } from '../../lib/noteMedia';
import { dirIcon } from '../../lib/rtl';
import { EmptyState } from '../EmptyState';
import { Sheet, SheetScroll } from '../motion/Sheet';
import { ConfirmModal } from './ConfirmModal';
import { NoteContent } from './NoteContent';
import { PhotoViewer, type ViewedPhotos } from './PhotoViewer';
import { artAccent, formatDisplayDate, hexToRgba, type Theme } from './shared';

/** Put an earlier version back. Older versions did not note their attachments: then the current ones stay. */
function restore(note: Note, version: NoteSnapshot): Note {
  const restored = { ...note, content: version.content, title: version.title, imageUris: version.imageUris ?? note.imageUris, audio: version.audio ?? note.audio, videos: version.videos ?? note.videos };
  useAppStore.getState().addOrUpdateNote(restored);
  deleteUnusedMedia(mediaUris(note)); // the version this pushed out of History
  return restored;
}

export function NoteHistory({ note, visible, theme, calSystem, onClose, onRestored }: {
  note: Note; visible: boolean; theme: Theme; calSystem: CalendarSystem; onClose: () => void; onRestored: (note: Note) => void;
}) {
  const [reading, setReading] = useState<NoteSnapshot | null>(null);
  const [asking, setAsking] = useState<NoteSnapshot | null>(null);
  const [photos, setPhotos] = useState<ViewedPhotos | null>(null);
  const [activeAudioUri, setActiveAudioUri] = useState<string | null>(null);
  const versions = note.history ?? [];
  const when = ({ savedAt }: NoteSnapshot) => `${formatDisplayDate(savedAt, calSystem)} • ${clockTime(new Date(savedAt), undefined, { hour: '2-digit', minute: '2-digit' })}`;
  const card = { backgroundColor: theme.bg, borderRadius: 16, padding: 20, borderWidth: 1, borderColor: theme.border };

  return (
    <Sheet
      visible={visible} onClose={onClose} onBack={reading ? () => setReading(null) : undefined} theme={theme} dim={0.85} gripGap={14} style={{ borderWidth: 1, borderBottomWidth: 0, borderColor: theme.border }}
      header={
        <View style={{ paddingHorizontal: 24, paddingBottom: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: theme.border }}>
          <View>
            <Text style={{ fontSize: 22, fontWeight: '900', color: theme.textMain, letterSpacing: -0.5 }}>{tr('History')}</Text>
            <Text style={{ fontSize: 12, fontWeight: '600', color: theme.textSub, marginTop: 2 }}>{tr(versions.length !== 1 ? '{count} previous versions' : '{count} previous version', { count: versions.length })}</Text>
          </View>
          <TouchableOpacity onPress={onClose} hitSlop={15} accessibilityRole="button" accessibilityLabel={tr('Close')}><Feather name="x" size={22} color={theme.textMain} /></TouchableOpacity>
        </View>
      }
      over={
        <>
          {reading ? (
            <Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(140)} style={StyleSheet.absoluteFill}>
              <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: theme.border }}>
                  <TouchableOpacity onPress={() => setReading(null)} hitSlop={15} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Feather name={dirIcon('chevron-left')} size={22} color={theme.textMain} />
                    <Text style={{ color: theme.textSub, fontSize: 14, fontWeight: '700' }}>{tr('History')}</Text>
                  </TouchableOpacity>
                  <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '700' }}>{when(reading)}</Text>
                </View>
                <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 24, paddingBottom: 80 }}>
                  {reading.title ? <Text style={{ color: theme.textMain, fontSize: 32, fontWeight: '900', letterSpacing: -1, lineHeight: 38, marginBottom: 20 }}>{reading.title}</Text> : null}
                  <View style={{ width: 32, height: 3, backgroundColor: artAccent, borderRadius: 2, marginBottom: 24, opacity: 0.5 }} />
                  <NoteContent note={reading} accent={artAccent} theme={theme} player={{ activeAudioUri, setActiveAudioUri }} onOpenPhotos={setPhotos} />
                </ScrollView>
                <View style={{ borderTopWidth: 1, borderTopColor: theme.border, paddingHorizontal: 24, paddingVertical: 14, alignItems: 'center' }}>
                  <TouchableOpacity onPress={() => setAsking(reading)} style={{ backgroundColor: artAccent, paddingHorizontal: 24, paddingVertical: 12, borderRadius: 100 }}>
                    <Text style={{ color: '#FFF', fontWeight: '900', fontSize: 14 }}>{tr('Restore this version')}</Text>
                  </TouchableOpacity>
                </View>
              </SafeAreaView>
            </Animated.View>
          ) : null}
          <PhotoViewer photos={photos} onClose={() => setPhotos(null)} />
          {asking ? (
            <ConfirmModal
              title={tr('Restore Version')} message={tr('Replace current content with this version? Your current content will be saved in history.')} label={tr('Restore')} isSuccess theme={theme}
              onCancel={() => setAsking(null)}
              onConfirm={() => { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); setAsking(null); setReading(null); onRestored(restore(note, asking)); }}
            />
          ) : null}
        </>
      }
    >
      <SheetScroll contentContainerStyle={{ padding: 24, gap: 16, paddingBottom: 50 }}>
        {versions.map((version, i) => (
          <TouchableOpacity key={i} activeOpacity={0.7} onPress={() => setReading(version)} style={card}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <Text style={{ fontSize: 10, fontWeight: '800', color: theme.textSub, textTransform: 'uppercase', letterSpacing: 0.5 }}>{when(version)}</Text>
              <TouchableOpacity onPress={() => setAsking(version)} style={{ backgroundColor: hexToRgba(artAccent, 0.1), paddingHorizontal: 14, paddingVertical: 6, borderRadius: 100 }}>
                <Text style={{ color: artAccent, fontWeight: '800', fontSize: 12 }}>{tr('Restore')}</Text>
              </TouchableOpacity>
            </View>
            {version.title ? <Text style={{ color: theme.textMain, fontSize: 16, fontWeight: '900', marginBottom: 8, letterSpacing: -0.3 }} numberOfLines={1}>{version.title}</Text> : null}
            <Text style={{ color: theme.textSub, fontSize: 14, lineHeight: 22, fontWeight: '500' }} numberOfLines={8}>{withoutMedia(version.content)}</Text>
            <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '700', marginTop: 10, opacity: 0.5 }}>{tr('Tap to read full version')}</Text>
          </TouchableOpacity>
        ))}
        {versions.length === 0 ? <EmptyState compact scene="layers" title={tr('No history yet.')} body={tr('When you change this note, how it was before is kept here.')} theme={theme} /> : null}
      </SheetScroll>
    </Sheet>
  );
}
