/** A new group project: its name, and the circle it belongs to when there is more than one. Works offline. */
import React, { useRef, useState } from 'react';
import { TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { circles as engine } from '../../lib/circles';
import { PROJECTS_PER_CIRCLE, PROJECT_NAME_LENGTH, type Circle } from '../../lib/circles/rules';
import { tr } from '../../lib/i18n';
import { inputAlignFor, inputIsRtl, persianSafeInputStyle } from '../../lib/rtl';
import type { Theme } from '../../lib/timelineTheme';
import { Text, TextInput } from '../../lib/typography';
import { Sheet, SheetScroll, type SheetHandle } from '../motion/Sheet';

export function NewProjectSheet({ circles, theme, onClose, onMade }: { circles: Circle[]; theme: Theme; onClose: () => void; onMade: (projectId: string) => void }) {
  const insets = useSafeAreaInsets();
  const sheet = useRef<SheetHandle>(null);
  const [name, setName] = useState('');
  const [chosen, setChosen] = useState(circles[0]?.id);
  const [sent, setSent] = useState(false);
  const circle = circles.find((c) => c.id === chosen);
  const full = !!circle && circle.projects.length >= PROJECTS_PER_CIRCLE;
  const ready = !!circle && !!name.trim() && !sent && !full;
  const go = () => {
    if (!ready) return;
    setSent(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onMade(engine.addProject(circle.id, name));
    sheet.current?.close();
  };
  const label = { color: theme.textSub, fontSize: 12, fontWeight: '700' as const, marginBottom: 7 };
  return (
    <Sheet ref={sheet} visible onClose={onClose} theme={theme} dim={0.65} avoidKeyboard gripGap={18} style={{ paddingHorizontal: 24, paddingBottom: Math.max(insets.bottom, 16) + 12, maxHeight: '92%' }}>
      <SheetScroll showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <Text style={{ color: theme.textMain, fontSize: 20, fontWeight: '900', letterSpacing: -0.4, marginBottom: 20, textAlign: 'left' }}>{tr('New group project')}</Text>
        <Text style={label}>{tr('Name')}</Text>
        <TextInput
          value={name} onChangeText={setName} onSubmitEditing={go} returnKeyType="done" maxLength={PROJECT_NAME_LENGTH} accessibilityLabel={tr('Name')}
          placeholder={tr('e.g. Trip to the north')} placeholderTextColor={theme.textSub}
          style={[persianSafeInputStyle, { height: 50, backgroundColor: theme.bg, color: theme.textMain, borderWidth: 1, borderColor: theme.border, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 0, fontSize: 16, fontWeight: '600', marginBottom: 20, textAlign: inputAlignFor(inputIsRtl(name)), writingDirection: inputIsRtl(name) ? 'rtl' : 'ltr' }]}
        />
        {circles.length > 1 ? (
          <View style={{ marginBottom: 14 }}>
            <Text style={label}>{tr('With which circle?')}</Text>
            {circles.map((c) => (
              <TouchableOpacity key={c.id} onPress={() => { Haptics.selectionAsync(); setChosen(c.id); }} accessibilityRole="radio" accessibilityState={{ checked: c.id === chosen }} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 46 }}>
                <Text numberOfLines={1} style={{ flex: 1, color: c.id === chosen ? theme.textMain : theme.textSub, fontSize: 15, fontWeight: '700', textAlign: 'left' }}>{c.title}</Text>
                <Feather name="check" size={18} color={c.id === chosen ? theme.textMain : 'transparent'} />
              </TouchableOpacity>
            ))}
          </View>
        ) : null}
        {full ? <Text accessibilityLiveRegion="polite" style={{ color: theme.danger, fontSize: 13, fontWeight: '700', lineHeight: 20, marginBottom: 14, textAlign: 'left' }}>{tr('This circle has 20 projects already. Delete one first.')}</Text> : null}
        <TouchableOpacity onPress={go} disabled={!ready} accessibilityRole="button" accessibilityState={{ disabled: !ready }} style={{ height: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.textMain, opacity: ready ? 1 : 0.4 }}>
          <Text style={{ color: theme.bg, fontSize: 15, fontWeight: '900' }}>{tr('Create')}</Text>
        </TouchableOpacity>
      </SheetScroll>
    </Sheet>
  );
}
