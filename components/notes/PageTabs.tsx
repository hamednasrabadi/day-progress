/**
 * The pages of a note as tabs: the note itself first, then its pages, then + for a new
 * one. Without pages it is only a quiet "Page" button.
 */
import React, { useMemo } from 'react';
import { ScrollView, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useAppStore, type Note } from '../../store/useAppStore';
import { Text } from '../../lib/typography';
import { tr } from '../../lib/i18n';
import { pagesByNote } from '../../lib/notePages';
import { stripAllMarkdown } from '../../lib/notesRichText';
import type { Theme } from './shared';

/** A page's title, or its first words. */
export function pageLabel({ title, content }: { title?: string; content: string }): string {
  return title?.trim() || stripAllMarkdown(content).trim().split('\n')[0].slice(0, 40) || tr('Untitled');
}

export function PageTabs({ rootId, current, theme, onOpen, onAdd, addDisabled }: {
  rootId: string;
  /** The page on screen, with its words as they are now. */
  current: { id: string; title?: string; content: string };
  theme: Theme;
  onOpen: (note: Note) => void;
  onAdd: () => void;
  addDisabled?: boolean;
}) {
  const notes = useAppStore((s) => s.notes);
  const { root, pages } = useMemo(() => ({ root: notes.find((n) => n.id === rootId), pages: pagesByNote(notes).get(rootId) ?? [] }), [notes, rootId]);
  const saved = root ? [root, ...pages] : pages;
  // A page being written for the first time is not stored yet, but has its tab.
  const tabs = saved.some((n) => n.id === current.id) ? saved : [...saved, current];
  const alone = tabs.length === 1;

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 12, gap: 6, alignItems: 'center' }}>
      {alone ? null : tabs.map((tab) => {
        const here = tab.id === current.id;
        return (
          <TouchableOpacity
            key={tab.id} disabled={here} onPress={() => { const note = saved.find((n) => n.id === tab.id); if (note) onOpen(note); }}
            accessibilityRole="tab" accessibilityState={{ selected: here }}
            style={{ maxWidth: 180, height: 36, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 100, backgroundColor: here ? theme.textMain : 'transparent', borderWidth: 1, borderColor: here ? theme.textMain : theme.border }}
          >
            <Text numberOfLines={1} style={{ color: here ? theme.bg : theme.textSub, fontSize: 13, fontWeight: '800' }}>{pageLabel(here ? current : tab as Note)}</Text>
          </TouchableOpacity>
        );
      })}
      <TouchableOpacity
        onPress={onAdd} disabled={addDisabled} accessibilityRole="button" accessibilityLabel={tr('New page')} accessibilityState={{ disabled: !!addDisabled }}
        style={{ height: 36, minWidth: 36, paddingHorizontal: alone ? 12 : 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 100, borderWidth: 1, borderColor: theme.border, opacity: addDisabled ? 0.35 : 1 }}
      >
        <Feather name="plus" size={14} color={theme.textSub} />
        {alone ? <Text style={{ color: theme.textSub, fontSize: 13, fontWeight: '800' }}>{tr('Page')}</Text> : null}
      </TouchableOpacity>
      <View style={{ width: 4 }} />
    </ScrollView>
  );
}
