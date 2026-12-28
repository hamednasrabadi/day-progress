/** A letter from the past, opened: the whole screen is its page. */
import React, { useState } from 'react';
import { Modal, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Feather from '@expo/vector-icons/Feather';
import { tr } from '../../lib/i18n';
import { Text } from '../../lib/typography';
import type { CalendarSystem, Note } from '../../store/useAppStore';
import { NoteContent } from './NoteContent';
import { PhotoViewer, type ViewedPhotos } from './PhotoViewer';
import { artAccent, formatDisplayDate, type Theme } from './shared';

export function CapsuleReader({ letter, theme, calSystem: calendarType, onClose }: { letter: Note | null; theme: Theme; calSystem: CalendarSystem; onClose: () => void }) {
  const [photos, setPhotos] = useState<ViewedPhotos | null>(null);
  const [activeAudioUri, setActiveAudioUri] = useState<string | null>(null);
  return (
    <>
      <Modal visible={!!letter} animationType="fade" presentationStyle="fullScreen" onRequestClose={() => onClose()}>
       <View style={{ flex: 1, backgroundColor: theme.surface }}>
          <SafeAreaView style={{ flex: 1 }}>
            <TouchableOpacity style={s.closeReader} onPress={() => onClose()}>
              <Feather name="x" size={24} color={theme.textMain} />
            </TouchableOpacity>
            <ScrollView contentContainerStyle={{ flexGrow: 1 }}>
              {letter && (
                <View style={[s.readerBase, { backgroundColor: theme.surface, padding: 40 }]}>
                    <View style={{ marginBottom: 30 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                            <View style={{ width: 12, height: 2, backgroundColor: artAccent }} />
                            <Text style={s.minimalMeta}>{tr('ARCHIVE ENTRY: {date}', { date: formatDisplayDate(letter.createdAt, calendarType) })}</Text>
                        </View>
                        <Text style={[s.minimalTitle, { color: theme.textMain }]}>{letter.title}</Text>
                    </View>
                    
                    <View style={{ flexDirection: 'row', gap: 20 }}>
                        <View style={{ flex: 1 }}>
                            <NoteContent note={letter} accent={theme.textMain} theme={theme} player={{ activeAudioUri, setActiveAudioUri }} onOpenPhotos={setPhotos} />
                        </View>
                    </View>
                </View>
              )}
            </ScrollView>
          </SafeAreaView>
       </View>
      </Modal>
      {/* Last, so it opens above the page that asked for the photo. */}
      <PhotoViewer photos={photos} onClose={() => setPhotos(null)} />
    </>
  );
}

const s = StyleSheet.create({
  // Reader Modal Styles
  readerBase: { flex: 1, minHeight: 800 },
  closeReader: { position: 'absolute', top: 20, right: 20, zIndex: 10, padding: 15, backgroundColor: 'rgba(0,0,0,0.05)', borderRadius: 30 },
  
  minimalMeta: { fontSize: 11, fontWeight: '900', textTransform: 'uppercase', letterSpacing: 1.5, color: '#6B7280' },
  minimalTitle: { fontSize: 38, fontWeight: '900', letterSpacing: -1.5, lineHeight: 42 },
});
