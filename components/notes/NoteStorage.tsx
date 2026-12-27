/** Archived notes, the trash and the capsules that were opened. Mounted while its sheet is open, so a closed one sorts nothing. */
import React, { useMemo } from 'react';
import { ScrollView, TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { IS_RTL, tr } from '../../lib/i18n';
import { withoutMedia } from '../../lib/noteMedia';
import { rootOf, withoutPages } from '../../lib/notePages';
import { Text } from '../../lib/typography';
import { useAppStore, type Note } from '../../store/useAppStore';
import { EmptyState } from '../EmptyState';
import { GlidePills } from '../motion/GlidePills';
import { SheetList } from '../SheetList';
import { ColorPill, cardFill } from './NoteCardFace';
import { artAccent, hexToRgba, type Theme } from './shared';

export type NoteStorageTab = 'archived' | 'trash' | 'capsules';

const SLOP = { top: 15, bottom: 15, left: 15, right: 15 };

function notesIn(tab: NoteStorageTab, notes: Note[]): Note[] {
  if (tab === 'archived') return withoutPages(notes).filter((n) => n.status === 'archived' && n.group !== '$SYS_OPENED_CAPSULE' && n.kind !== 'diary');
  if (tab === 'capsules') return notes.filter((n) => n.group === '$SYS_OPENED_CAPSULE' && n.status !== 'trash');
  // A page thrown away on its own is here too, unless its whole note is.
  return notes.filter((n) => n.status === 'trash' && (rootOf(notes, n) === n || rootOf(notes, n).status !== 'trash'));
}

export function NoteStorage({ tab, onTab, theme, onClose, onRead, onDelete, onForget, onEmptyTrash }: {
  tab: NoteStorageTab; onTab: (tab: NoteStorageTab) => void; theme: Theme; onClose: () => void;
  /** An opened capsule. */
  onRead: (note: Note) => void;
  onDelete: (id: string) => void;
  /** An opened capsule, held for two seconds. */
  onForget: (id: string) => void;
  onEmptyTrash: () => void;
}) {
  const notes = useAppStore((s) => s.notes);
  const rows = useMemo(() => notesIn(tab, notes), [tab, notes]);
  const renderItem = ({ item: n }: { item: Note }) => (tab === 'capsules' ? <OpenedCapsule note={n} theme={theme} onRead={onRead} onForget={onForget} />
    : n.isSealed ? <SealedNote note={n} theme={theme} onDelete={onDelete} /> : <PutAwayNote note={n} theme={theme} onDelete={onDelete} />);
  return (
    <>
      <View style={{ paddingHorizontal: 24, paddingTop: 10, paddingBottom: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={{ fontSize: 28, fontWeight: '900', color: theme.textMain, letterSpacing: -1 }}>{tr('Storage.')}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
          {tab === 'trash' && rows.length > 0 && (<TouchableOpacity onPress={onEmptyTrash} hitSlop={10}><Text style={{ color: theme.danger, fontWeight: '800', fontSize: 14 }}>{tr('Purge all')}</Text></TouchableOpacity>)}
          <TouchableOpacity onPress={onClose} hitSlop={SLOP}><Feather name="x" size={24} color={theme.textMain} /></TouchableOpacity>
        </View>
      </View>
      <View style={{ paddingHorizontal: 24, marginBottom: 20 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <GlidePills
            ids={['archived', 'trash', 'capsules'] as const} value={tab} onPress={onTab} style={{ gap: 10 }}
            chip={{ paddingVertical: 10, paddingHorizontal: 16, borderRadius: 20, borderWidth: 1 }} off={{ backgroundColor: theme.surface, borderColor: theme.border }} on={theme.textMain}
          >
            {(t, on) => <Text style={{ color: on ? theme.bg : theme.textSub, fontWeight: '800', fontSize: 13, textTransform: 'capitalize' }}>{tr(t)}</Text>}
          </GlidePills>
        </ScrollView>
      </View>
      <SheetList
        key={tab} data={rows} renderItem={renderItem} keyExtractor={(n) => n.id} getItemType={(n) => (n.isSealed ? 'sealed' : 'note')} extraData={theme}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}
        ListEmptyComponent={tab === 'trash' ? <EmptyState scene="bin" title={tr('Trash is empty.')} body={tr('Your deleted notes will appear here.')} theme={theme} />
          : tab === 'archived' ? <EmptyState scene="box" title={tr('Archive is empty.')} body={tr('Notes you tuck away for later will live here.')} theme={theme} />
            : <EmptyState scene="openLetter" title={tr('No consumed memories yet.')} body={tr('A capsule you have opened is kept here.')} theme={theme} />}
      />
    </>
  );
}

function Buttons({ note, ground, theme, onDelete }: { note: Note; ground: string; theme: Theme; onDelete: (id: string) => void }) {
  const updateNoteStatus = useAppStore((s) => s.updateNoteStatus);
  return (
    <View style={{ flexDirection: 'row', gap: 12 }}>
      <TouchableOpacity onPress={() => updateNoteStatus(note.id, 'active')} hitSlop={SLOP} style={{ padding: 8, backgroundColor: ground, borderRadius: 8 }}><Feather name="refresh-ccw" size={16} color={theme.success} /></TouchableOpacity>
      <TouchableOpacity onPress={() => onDelete(note.id)} hitSlop={SLOP} style={{ padding: 8, backgroundColor: ground, borderRadius: 8 }}><Feather name="x" size={16} color={theme.danger} /></TouchableOpacity>
    </View>
  );
}

type RowProps = { note: Note; theme: Theme; onDelete: (id: string) => void };

/** What it says stays hidden here too. */
const SealedNote = React.memo(function SealedNote({ note, theme, onDelete }: RowProps) {
  return (
    <View style={{ backgroundColor: theme.bg, borderRadius: 16, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: hexToRgba(artAccent, 0.4), flexDirection: 'row', alignItems: 'center' }}>
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: hexToRgba(artAccent, 0.15), justifyContent: 'center', alignItems: 'center', marginRight: 16 }}>
        <Feather name="lock" size={18} color={artAccent} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: theme.textMain, fontSize: 16, fontWeight: '900', letterSpacing: -0.5 }}>{tr('Sealed Object')}</Text>
        <Text style={{ color: artAccent, fontSize: 10, fontWeight: '800', letterSpacing: 1, marginTop: 4 }}>{tr('ENCRYPTED')}</Text>
      </View>
      <Buttons note={note} ground={theme.surface} theme={theme} onDelete={onDelete} />
    </View>
  );
});

const PutAwayNote = React.memo(function PutAwayNote({ note: n, theme, onDelete }: RowProps) {
  return (
    <View style={{ backgroundColor: cardFill(theme), borderRadius: 16, paddingVertical: 16, paddingLeft: 24, paddingRight: 16, marginBottom: 12, flexDirection: 'row', alignItems: 'center' }}>
      <View style={{ flex: 1, marginRight: 16 }}>
        {/* The buttons have the far side, so colour and text keep to the near one ("left" is mirrored) in any language. */}
        <ColorPill color={n.color} lineHeight={24} rtl={IS_RTL} />
        <Text style={{ color: theme.textMain, fontSize: 16, lineHeight: 24, fontWeight: '700', textAlign: 'left' }} numberOfLines={1}>{n.title || tr('Untitled Thought')}</Text>
        <Text style={{ color: theme.textSub, fontSize: 12, marginTop: 4, textAlign: 'left' }} numberOfLines={1}>{withoutMedia(n.content)}</Text>
      </View>
      <Buttons note={n} ground={theme.bg} theme={theme} onDelete={onDelete} />
    </View>
  );
});

const OpenedCapsule = React.memo(function OpenedCapsule({ note: n, theme, onRead, onForget }: { note: Note; theme: Theme; onRead: (note: Note) => void; onForget: (id: string) => void }) {
  return (
    <TouchableOpacity
      onPress={() => onRead(n)} onLongPress={() => onForget(n.id)} delayLongPress={2000}
      style={{ backgroundColor: theme.surface, borderRadius: 16, padding: 20, marginBottom: 12, borderWidth: 1, borderColor: theme.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
    >
      <View style={{ flex: 1 }}>
        <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 1, textTransform: 'uppercase', marginBottom: 6 }}>{tr('ARCHIVED MEMORY')}</Text>
        <Text style={{ color: theme.textMain, fontSize: 18, fontWeight: '900', letterSpacing: -0.5 }} numberOfLines={1}>{n.title}</Text>
      </View>
      <Feather name="book-open" size={20} color={theme.textSub} />
    </TouchableOpacity>
  );
});
