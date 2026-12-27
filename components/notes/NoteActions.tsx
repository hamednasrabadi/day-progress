/** What can be done with a note that is being read: copy, share, History, lock, pin, trash. */
import React from 'react';
import { Share, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Feather from '@expo/vector-icons/Feather';
import * as Clipboard from 'expo-clipboard';
import { deleteAsync, documentDirectory, writeAsStringAsync } from 'expo-file-system/legacy';
import * as Haptics from 'expo-haptics';
import * as Sharing from 'expo-sharing';
import { useAppStore, type Note } from '../../store/useAppStore';
import { tr } from '../../lib/i18n';
import { withoutMedia } from '../../lib/noteMedia';
import { rootOf } from '../../lib/notePages';
import { putNoteAway } from '../../lib/undo';
import { PinIcon } from './PinIcon';
import type { Theme } from './shared';

async function shareNote(note: Note): Promise<void> {
  const md = `${note.title ? `# ${note.title}\n\n` : ''}${withoutMedia(note.content)}`;
  try {
    if (!await Sharing.isAvailableAsync()) { await Share.share({ message: md }); return; }
    const name = (note.title || 'note').replace(/[^a-zA-Z0-9\u0600-\u06FF ]/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'note';
    const path = `${documentDirectory}${name}.md`;
    await writeAsStringAsync(path, md);
    await Sharing.shareAsync(path, { mimeType: 'text/markdown', dialogTitle: tr('Share Note') });
    deleteAsync(path, { idempotent: true }).catch(() => {});
  } catch (e) { console.warn('[notes] sharing failed', e); }
}

export function NoteActions({ note, theme, onHistory, onTrashed }: {
  note: Note; theme: Theme; onHistory: () => void;
  /** The note is in the trash. For a page, `root` is the note it was in. */
  onTrashed: (root?: Note) => void;
}) {
  const notes = useAppStore((s) => s.notes);
  const toggleNoteLock = useAppStore((s) => s.toggleNoteLock);
  const toggleNotePin = useAppStore((s) => s.toggleNotePin);
  const root = rootOf(notes, note);
  const isPage = root.id !== note.id;
  const button = (icon: React.ReactNode, label: string, onPress: () => void) => (
    <TouchableOpacity onPress={onPress} hitSlop={15} accessibilityRole="button" accessibilityLabel={label}>{icon}</TouchableOpacity>
  );
  const feather = (name: 'copy' | 'share' | 'clock' | 'lock' | 'unlock' | 'trash-2') => <Feather name={name} size={20} color={theme.textSub} />;
  const tap = (style: Haptics.ImpactFeedbackStyle, act: () => void) => () => { Haptics.impactAsync(style); act(); };

  return (
    <SafeAreaView edges={['bottom']} style={{ backgroundColor: theme.bg }}>
      <View style={{ borderTopWidth: 1, borderTopColor: theme.border, paddingHorizontal: 24, paddingVertical: 14, flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center' }}>
        {button(feather('copy'), tr('Copy'), () => { Clipboard.setStringAsync(`${note.title ? `${note.title}\n` : ''}${withoutMedia(note.content)}`); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); })}
        {button(feather('share'), tr('Share Note'), tap(Haptics.ImpactFeedbackStyle.Light, () => shareNote(note)))}
        {/* Only once a note was changed three times: it is of no use before. */}
        {(note.history?.length ?? 0) >= 3 ? button(feather('clock'), tr('History'), tap(Haptics.ImpactFeedbackStyle.Medium, onHistory)) : null}
        {/* The diary has one lock for all of it and its own order; a page goes by its note. */}
        {note.kind !== 'diary' && !isPage ? (
          <>
            {button(feather(note.isLocked ? 'unlock' : 'lock'), note.isLocked ? tr('Unlock') : tr('Lock'), tap(Haptics.ImpactFeedbackStyle.Medium, () => toggleNoteLock(note.id)))}
            {button(<PinIcon size={20} color={note.isPinned ? theme.textMain : theme.textSub} filled={note.isPinned} />, note.isPinned ? tr('Unpin') : tr('Pin'), tap(Haptics.ImpactFeedbackStyle.Light, () => toggleNotePin(note.id)))}
          </>
        ) : null}
        {button(feather('trash-2'), tr('Delete'), () => { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning); putNoteAway(note.id, 'trash'); onTrashed(isPage ? root : undefined); })}
      </View>
    </SafeAreaView>
  );
}
