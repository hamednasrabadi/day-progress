/**
 * The days of a challenge: the last thirty at a glance, a line for today, and below it
 * what was logged and written, day by day.
 */
import React, { useMemo, useState } from 'react';
import { TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import type { CalendarSystem, Challenge, LedgerSource, NoteEntry } from '../../store/useAppStore';
import { challengeTimeline, type TimelineDay } from '../../lib/challengeTimeline';
import { addDays, diffInDays, getFormatDateStr } from '../../lib/days';
import { signed, tr } from '../../lib/i18n';
import { dayLabel } from '../../lib/i18n/dates';
import { inputAlignFor, inputIsRtl, isRtl, textAlignFor } from '../../lib/rtl';
import type { Theme } from '../../lib/timelineTheme';
import { Text, TextInput } from '../../lib/typography';

/** Older notes stay as they were written. */
const NOTE_EDIT_DAYS = 3;
const FIRST_ROWS = 6;
const SOURCE: Record<LedgerSource, string> = { manual: '', bulk: '', habit: tr('Habit'), deepwork: tr('Deep work') };

const body = (theme: Theme, text: string) => ({ color: theme.textMain, fontSize: 15, fontWeight: '500' as const, lineHeight: 23, writingDirection: isRtl(text) ? 'rtl' as const : 'ltr' as const });

function Note({ note, theme, onEdit, onRemove }: { note: NoteEntry; theme: Theme; onEdit: (id: string, text: string) => void; onRemove: (id: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const editable = Date.now() - note.createdAt < NOTE_EDIT_DAYS * 86400000;
  const [open, setOpen] = useState(false);
  const close = () => { setOpen(false); setDraft(null); };
  const action = (label: string, onPress: () => void, color: string) => (
    <TouchableOpacity onPress={onPress} hitSlop={10} accessibilityRole="button"><Text style={{ color, fontSize: 13, fontWeight: '700' }}>{label}</Text></TouchableOpacity>
  );
  return (
    <View style={{ marginTop: 6 }}>
      {draft === null ? (
        <TouchableOpacity activeOpacity={0.7} onPress={() => { if (open) { close(); return; } setOpen(true); if (editable) setDraft(note.text); }}>
          <Text style={[body(theme, note.text), { textAlign: textAlignFor(isRtl(note.text)) }]}>{note.text}</Text>
        </TouchableOpacity>
      ) : (
        <TextInput value={draft} onChangeText={setDraft} multiline autoFocus style={[body(theme, draft), { padding: 0, textAlignVertical: 'top', textAlign: inputAlignFor(inputIsRtl(draft)), borderBottomWidth: 1, borderBottomColor: theme.border, paddingBottom: 8 }]} />
      )}
      {open ? (
        <View style={{ flexDirection: 'row', gap: 22, marginTop: 12, marginBottom: 4 }}>
          {draft !== null ? action(tr('Save'), () => { if (draft.trim()) onEdit(note.id, draft.trim()); close(); }, theme.textMain) : null}
          {action(tr('Cancel'), close, theme.textSub)}
          <View style={{ flex: 1 }} />
          {action(tr('Delete'), () => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onRemove(note.id); }, theme.danger)}
        </View>
      ) : null}
    </View>
  );
}

export const ChallengeDays = React.memo(function ChallengeDays({ logDates, ledger, noteEntries, color, theme, calSystem, writable, onAddNote, onEditNote, onRemoveNote, onFocusNote }: {
  logDates: Challenge['logDates']; ledger: Challenge['ledger']; noteEntries: Challenge['noteEntries'];
  color: string; theme: Theme; calSystem: CalendarSystem;
  /** Whether a note can be added: not in the graveyard. */
  writable: boolean;
  onAddNote: (text: string) => void; onEditNote: (id: string, text: string) => void; onRemoveNote: (id: string) => void;
  onFocusNote: (focused: boolean) => void;
}) {
  const [text, setText] = useState('');
  const [all, setAll] = useState(false);
  const [unfolded, setUnfolded] = useState<string[]>([]);
  const today = getFormatDateStr();
  const rows = useMemo(() => challengeTimeline(ledger, noteEntries), [ledger, noteEntries]);
  const month = useMemo(() => {
    const logged = new Set(logDates);
    return Array.from({ length: 30 }, (_, i) => { const day = addDays(today, i - 29); return { day, logged: logged.has(day) }; });
  }, [logDates, today]);
  const label = (day: string) => {
    const ago = diffInDays(day, today);
    return ago === 0 ? tr('Today') : ago === 1 ? tr('Yesterday') : dayLabel(day, calSystem, { weekday: ago < 7 });
  };
  const send = () => { if (!text.trim()) return; Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onAddNote(text.trim()); setText(''); };

  const line = (key: string, name: string, source: string, delta: number | null, inside?: React.ReactNode, onPress?: () => void, open?: boolean) => (
    <View key={key} style={{ paddingVertical: 11, borderTopWidth: 1, borderTopColor: theme.border }}>
      <TouchableOpacity disabled={!onPress} onPress={onPress} activeOpacity={0.7} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 20 }}>
        <Text style={{ color: theme.textSub, fontSize: 13, fontWeight: '600' }}>{name}</Text>
        {onPress ? <Feather name={open ? 'chevron-up' : 'chevron-down'} size={13} color={theme.textSub} /> : null}
        <View style={{ flex: 1 }} />
        {source ? <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '600', opacity: 0.8 }}>{source}</Text> : null}
        {delta !== null ? <Text style={{ color: theme.textMain, fontSize: 14, fontWeight: '800', minWidth: 30, textAlign: 'right' }}>{signed(delta)}</Text> : null}
      </TouchableOpacity>
      {inside}
    </View>
  );
  // Named only when all of the day came from there.
  const sourceOf = (d: TimelineDay) => { const from = new Set(d.entries.map(e => SOURCE[e.source])); return from.size === 1 ? [...from][0] : ''; };
  const dayRow = (d: TimelineDay) => line(d.day, label(d.day), sourceOf(d), d.entries.length ? d.delta : null,
    d.notes.map(n => <Note key={n.id} note={n} theme={theme} onEdit={onEditNote} onRemove={onRemoveNote} />));

  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 12 }}>
        <Text style={{ color: theme.textMain, fontSize: 15, fontWeight: '800' }}>{tr('challenge|Days')}</Text>
        <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '600' }}>{tr('{count} of the last 30', { count: month.filter(d => d.logged).length })}</Text>
      </View>
      <View style={{ flexDirection: 'row', gap: 2, marginBottom: 14 }}>
        {month.map(({ day, logged }) => (
          <View key={day} style={{ flex: 1, height: 18, borderRadius: 3, backgroundColor: logged ? color : theme.border, opacity: logged ? 1 : 0.7, borderWidth: day === today && !logged ? 1.5 : 0, borderColor: theme.textMain }} />
        ))}
      </View>
      {writable ? (
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10, marginBottom: 12, backgroundColor: theme.bg, borderRadius: 14, paddingLeft: 14, paddingRight: 6, paddingVertical: 4 }}>
          <TextInput
            value={text} onChangeText={setText} multiline onFocus={() => onFocusNote(true)} onBlur={() => onFocusNote(false)}
            placeholder={noteEntries?.length ? tr('Add a note for today…') : tr('Why this matters. From you to you.')} placeholderTextColor={theme.textSub}
            style={[body(theme, text), { flex: 1, minHeight: 40, paddingVertical: 8, paddingHorizontal: 0, textAlignVertical: 'center', textAlign: inputAlignFor(inputIsRtl(text)), writingDirection: inputIsRtl(text) ? 'rtl' : 'ltr' }]}
          />
          {text.trim() ? (
            <TouchableOpacity onPress={send} accessibilityRole="button" accessibilityLabel={tr('Save')} style={{ width: 32, height: 32, borderRadius: 16, marginBottom: 4, backgroundColor: theme.textMain, alignItems: 'center', justifyContent: 'center' }}>
              <Feather name="arrow-up" size={16} color={theme.bg} />
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}
      {(all ? rows : rows.slice(0, FIRST_ROWS)).map(row => {
        if (row.kind === 'day') return dayRow(row);
        const open = unfolded.includes(row.to);
        return (
          <React.Fragment key={`run-${row.to}`}>
            {line(`run-${row.to}`, tr('{from} to {to}', { from: dayLabel(row.from, calSystem), to: dayLabel(row.to, calSystem) }), tr('{count} days', { count: row.days.length }), row.delta, null,
              () => setUnfolded(open ? unfolded.filter(x => x !== row.to) : [...unfolded, row.to]), open)}
            {open ? <View style={{ paddingLeft: 16 }}>{row.days.map(dayRow)}</View> : null}
          </React.Fragment>
        );
      })}
      {!all && rows.length > FIRST_ROWS ? (
        <TouchableOpacity onPress={() => setAll(true)} accessibilityRole="button" style={{ borderTopWidth: 1, borderTopColor: theme.border, paddingTop: 14, paddingBottom: 2, alignItems: 'center' }}>
          <Text style={{ color: theme.textSub, fontSize: 13, fontWeight: '700' }}>{tr('Show older')}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
});
