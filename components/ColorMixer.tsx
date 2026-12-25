/** Mixing a colour of your own for the colour pickers, or removing one. Mount it only while it is open. */
import React, { useMemo, useState } from 'react';
import { Modal, TouchableOpacity, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { hexToHsv, hsvToHex, inkOn, parseHex, type Hsv } from '../lib/color';
import { tr } from '../lib/i18n';
import { getTheme, type Theme } from '../lib/timelineTheme';
import { Text, TextInput } from '../lib/typography';
import { useAppStore } from '../store/useAppStore';

const HUES = [0, 60, 120, 180, 240, 300, 360].map(h => hsvToHex({ h, s: 1, v: 1 })) as [string, string, ...string[]];
const THUMB = 28;

function Slider({ label, value, colors, thumb, theme, onChange }: {
  label: string; value: number; colors: [string, string, ...string[]]; thumb: string; theme: Theme; onChange: (value: number) => void;
}) {
  const [width, setWidth] = useState(0);
  const set = (value: number) => onChange(Math.max(0, Math.min(1, value)));
  const slide = Gesture.Pan().runOnJS(true).minDistance(0)
    .onBegin(e => { if (width) set((e.x - THUMB / 2) / (width - THUMB)); })
    .onUpdate(e => { if (width) set((e.x - THUMB / 2) / (width - THUMB)); });
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '700', marginBottom: 6 }}>{label}</Text>
      <GestureDetector gesture={slide}>
        <View
          onLayout={e => setWidth(e.nativeEvent.layout.width)}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={label}
          accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100) }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={({ nativeEvent }) => set(value + (nativeEvent.actionName === 'increment' ? 0.05 : -0.05))}
          // A finger is measured from the left in both languages, so the track runs from the
          // left too. The thumb is moved, not placed with `left`, which Persian would mirror.
          style={{ direction: 'ltr', height: 36, justifyContent: 'center', alignItems: 'flex-start' }}
        >
          <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ alignSelf: 'stretch', height: 16, borderRadius: 8, borderWidth: 1, borderColor: theme.border }} />
          <View style={{ position: 'absolute', transform: [{ translateX: value * Math.max(0, width - THUMB) }], width: THUMB, height: THUMB, borderRadius: THUMB / 2, backgroundColor: thumb, borderWidth: 3, borderColor: '#FFF', shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 3 }} />
        </View>
      </GestureDetector>
    </View>
  );
}

export function ColorMixer({ start, saved, onPick, onClose }: {
  /** The colour it opens on. */
  start: string;
  /** Set when it is one of the user's own, which can then be removed. */
  saved: boolean;
  onPick: (hex: string) => void;
  onClose: () => void;
}) {
  const themeMode = useAppStore(s => s.themeMode);
  const addCustomColor = useAppStore(s => s.addCustomColor);
  const removeCustomColor = useAppStore(s => s.removeCustomColor);
  const theme = useMemo(() => getTheme(themeMode), [themeMode]);
  const [hsv, setHsv] = useState<Hsv>(() => hexToHsv(start));
  // What is typed in the box while it isn't a whole colour yet; null follows the sliders.
  const [typed, setTyped] = useState<string | null>(null);
  const hex = hsvToHex(hsv);
  const mix = (part: Partial<Hsv>) => { setTyped(null); setHsv(now => ({ ...now, ...part })); };
  const type = (text: string) => { setTyped(text); const parsed = parseHex(text); if (parsed) setHsv(hexToHsv(parsed)); };
  const valid = typed === null || parseHex(typed) !== null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      {/* A Modal is its own window on Android: gestures need a root inside it. */}
      <GestureHandlerRootView style={{ flex: 1 }}>
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', padding: 24 }}>
          <TouchableOpacity style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }} activeOpacity={1} onPress={onClose} />
          <View style={{ backgroundColor: theme.surface, borderRadius: 24, padding: 22, borderWidth: 1, borderColor: theme.border }}>
            <Text style={{ color: theme.textMain, fontSize: 18, fontWeight: '900', marginBottom: 16 }}>{tr('Your color')}</Text>
            <TextInput
              value={typed ?? hex}
              onChangeText={type}
              onBlur={() => { if (valid) setTyped(null); }}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={7}
              accessibilityLabel={tr('Color code')}
              style={{ backgroundColor: hex, color: inkOn(hex), textAlign: 'center', paddingVertical: 20, borderRadius: 16, fontSize: 17, fontWeight: '800', letterSpacing: 1, borderWidth: 1, borderColor: theme.border, marginBottom: 18 }}
            />
            <Slider label={tr('Hue')} value={hsv.h / 360} colors={HUES} thumb={hsvToHex({ h: hsv.h, s: 1, v: 1 })} theme={theme} onChange={x => mix({ h: x * 360 })} />
            <Slider label={tr('Intensity')} value={hsv.s} colors={[hsvToHex({ ...hsv, s: 0 }), hsvToHex({ ...hsv, s: 1 })]} thumb={hex} theme={theme} onChange={s => mix({ s })} />
            <Slider label={tr('Brightness')} value={hsv.v} colors={['#000000', hsvToHex({ ...hsv, v: 1 })]} thumb={hex} theme={theme} onChange={v => mix({ v })} />
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
              <TouchableOpacity
                onPress={() => { if (saved) removeCustomColor(start); onClose(); }}
                style={{ flex: 1, paddingVertical: 14, borderRadius: 12, alignItems: 'center', borderWidth: 1, borderColor: theme.border }}
              >
                <Text style={{ color: saved ? theme.danger : theme.textMain, fontSize: 13, fontWeight: '800' }}>{saved ? tr('Remove') : tr('Cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => { addCustomColor(hex); onPick(hex); onClose(); }}
                disabled={!valid}
                style={{ flex: 1, paddingVertical: 14, borderRadius: 12, alignItems: 'center', backgroundColor: theme.textMain, opacity: valid ? 1 : 0.4 }}
              >
                <Text style={{ color: theme.bg, fontSize: 13, fontWeight: '900' }}>{tr('Add color')}</Text>
              </TouchableOpacity>
            </View>
            {saved ? <Text style={{ color: theme.textSub, fontSize: 11.5, fontWeight: '600', marginTop: 12 }}>{tr('Anything already in this color keeps it.')}</Text> : null}
          </View>
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}
