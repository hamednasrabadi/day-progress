/** Starting a circle, or joining one with its code. A name is asked for only when the profile has none. */
import React, { useRef, useState } from 'react';
import { ActivityIndicator, TouchableOpacity, View, type TextInputProps } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { circles } from '../../lib/circles';
import { circleProblem } from '../../lib/circles/problem';
import { CIRCLE_DAYS, TASK_CIRCLE_DAYS, TITLE_LENGTH, isWholeCode, readCode, spellCode, type Kind, type Mode } from '../../lib/circles/rules';
import { getFormatDateStr } from '../../lib/days';
import { num, toLatinDigits, tr } from '../../lib/i18n';
import { inputAlignFor, inputIsRtl, persianSafeInputStyle } from '../../lib/rtl';
import { NAME_LENGTH } from '../../lib/sanitize';
import type { Theme } from '../../lib/timelineTheme';
import { Text, TextInput } from '../../lib/typography';
import { useAppStore } from '../../store/useAppStore';
import { GlidePills } from '../motion/GlidePills';
import { Sheet, SheetScroll, type SheetHandle } from '../motion/Sheet';

export type StartMode = 'create' | 'join';

export function StartSheet({ kind, mode: first, code: invited = '', theme, onClose, onStarted }: { /** The tab it is opened in. One for tasks has only a name: no days, no daily part. */ kind: Kind; mode: StartMode; code?: string; theme: Theme; onClose: () => void; onStarted: (circleId: string) => void }) {
  const insets = useSafeAreaInsets();
  const profile = useAppStore((s) => s.profile);
  const setProfile = useAppStore((s) => s.setProfile);
  const sheet = useRef<SheetHandle>(null);
  const [mode, setMode] = useState(first);
  const [title, setTitle] = useState('');
  const [days, setDays] = useState('30');
  const [progress, setProgress] = useState<Mode>('team');
  const [code, setCode] = useState(invited);
  const [name, setName] = useState('');
  const [asksName] = useState(!profile?.name);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const forTasks = kind === 'tasks';
  const called = (asksName ? name : profile?.name ?? '').trim();
  const ready = !!called && (mode === 'create' ? !!title.trim() : isWholeCode(code));
  const go = async () => {
    if (!ready || busy) return;
    setBusy(true);
    setProblem(null);
    if (asksName) setProfile({ name: called });
    const today = getFormatDateStr();
    const request = mode === 'create' ? circles.create(title, forTasks ? TASK_CIRCLE_DAYS : Number(days), today, called, progress, kind) : circles.join(code, today, called);
    const id = await request.catch((error) => { setProblem(circleProblem(error)); setBusy(false); return null; });
    if (id === null) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onStarted(id);
    sheet.current?.close();
  };

  const label = { color: theme.textSub, fontSize: 12, fontWeight: '700' as const, marginBottom: 7 };
  const field = (caption: string, value: string, input: TextInputProps, ltr = false) => (
    <View style={{ marginBottom: 20 }}>
      <Text style={label}>{caption}</Text>
      <TextInput
        value={value} accessibilityLabel={caption} placeholderTextColor={theme.textSub} returnKeyType="done" onSubmitEditing={go} editable={!busy} {...input}
        style={[persianSafeInputStyle, { height: 50, backgroundColor: theme.bg, color: theme.textMain, borderWidth: 1, borderColor: theme.border, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 0, fontSize: 16, fontWeight: '600' }, ltr ? { textAlign: 'left', writingDirection: 'ltr', letterSpacing: 1.5 } : { textAlign: inputAlignFor(inputIsRtl(value)), writingDirection: inputIsRtl(value) ? 'rtl' : 'ltr' }]}
      />
    </View>
  );

  return (
    <Sheet ref={sheet} visible onClose={onClose} theme={theme} dim={0.65} avoidKeyboard gripGap={18} style={{ paddingHorizontal: 24, paddingBottom: Math.max(insets.bottom, 16) + 12, maxHeight: '92%' }}>
      <SheetScroll showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <View style={{ backgroundColor: theme.bg, padding: 4, borderRadius: 12, borderWidth: 1, borderColor: theme.border, marginBottom: 22 }}>
          <GlidePills
            ids={['create', 'join'] as const} value={mode} onPress={(id) => { if (busy) return; Haptics.selectionAsync(); setProblem(null); setMode(id); }}
            chip={{ flex: 1, paddingVertical: 9, alignItems: 'center', borderRadius: 9 }} off={{}} on={theme.surface}
          >
            {(id, on) => <Text style={{ color: on ? theme.textMain : theme.textSub, fontWeight: '800', fontSize: 13 }}>{id === 'create' ? tr('New circle') : tr('Join with a code')}</Text>}
          </GlidePills>
        </View>

        {mode === 'create' ? forTasks ? field(tr('Name'), title, { onChangeText: setTitle, placeholder: tr('e.g. Our home'), maxLength: TITLE_LENGTH }) : (
          <>
            {field(tr('What will you do every day?'), title, { onChangeText: setTitle, placeholder: tr('e.g. 20 minutes of reading'), maxLength: TITLE_LENGTH })}
            <Text style={label}>{tr('How many days?')}</Text>
            <GlidePills
              ids={CIRCLE_DAYS.map(String)} value={days} onPress={(id) => { Haptics.selectionAsync(); setDays(id); }} style={{ gap: 6, marginBottom: 20 }}
              chip={{ flex: 1, height: 42, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' }} off={{ backgroundColor: theme.bg, borderColor: theme.border }} on={theme.textMain}
            >
              {(id, on) => <Text style={{ color: on ? theme.bg : theme.textMain, fontSize: 14, fontWeight: '700' }}>{num(id)}</Text>}
            </GlidePills>
            <Text style={label}>{tr('How is progress shown?')}</Text>
            <GlidePills
              ids={['team', 'each'] as const} value={progress} onPress={(id) => { Haptics.selectionAsync(); setProgress(id); }} style={{ gap: 6, marginBottom: 20 }}
              chip={{ flex: 1, height: 42, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' }} off={{ backgroundColor: theme.bg, borderColor: theme.border }} on={theme.textMain}
            >
              {(id, on) => <Text numberOfLines={1} style={{ color: on ? theme.bg : theme.textMain, fontSize: 13, fontWeight: '700' }}>{id === 'team' ? tr('One bar for all') : tr('A bar for each')}</Text>}
            </GlidePills>
          </>
        ) : field(tr('Invite code'), spellCode(code), { onChangeText: (text) => setCode(readCode(toLatinDigits(text))), placeholder: 'ABCD-EFGH', autoCapitalize: 'characters', autoCorrect: false }, true)}

        {asksName ? field(tr('Your name'), name, { onChangeText: setName, maxLength: NAME_LENGTH, autoCapitalize: 'words', autoCorrect: false, autoComplete: 'name' }) : null}
        <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '500', lineHeight: 18, marginBottom: 18 }}>{forTasks ? tr('People in the circle see your name, its projects and what you write there.') : tr('People in the circle see your name, your check-ins and what you write there.')}</Text>
        {problem ? <Text accessibilityLiveRegion="polite" style={{ color: theme.danger, fontSize: 13, fontWeight: '700', lineHeight: 20, marginBottom: 14 }}>{problem}</Text> : null}
        <TouchableOpacity onPress={go} disabled={!ready || busy} accessibilityRole="button" accessibilityState={{ busy, disabled: !ready }} style={{ height: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.textMain, opacity: ready ? 1 : 0.4 }}>
          {busy ? <ActivityIndicator color={theme.bg} /> : <Text style={{ color: theme.bg, fontSize: 15, fontWeight: '900' }}>{mode === 'create' ? tr('Create circle') : tr('Join')}</Text>}
        </TouchableOpacity>
      </SheetScroll>
    </Sheet>
  );
}
