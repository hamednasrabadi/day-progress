/**
 * A time of day in two boxes, hours and minutes, or with `longest` a length of time.
 * It always reads left to right, in Persian too: that is how a clock is written. A full
 * first box, or the keyboard's Next, moves on to the second; deleting in an empty second
 * box goes back. The outline of the box being typed in glides from one to the other.
 */
import React, { useRef, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { digitsOnly, joinLength, joinTime, splitTime } from '../lib/clockTime';
import { IS_RTL, num, tr } from '../lib/i18n';
import { PILL } from '../lib/springs';
import { Text, TextInput } from '../lib/typography';

/** The boxes grow with the phone's text size up to here; two of them still fit beside a label. */
const LARGEST_TEXT = 1.5;

type InputRef = React.ComponentRef<typeof TextInput>;

export function TimeInput({ value, onChange, theme, fill, label, longest, required, disabled }: {
  /** "HH:MM", or empty for no time. */
  value: string;
  onChange: (time: string) => void;
  theme: { textMain: string; textSub: string; border: string };
  /** The boxes' ground: the one the card around them doesn't have. */
  fill: string;
  /** What the time is for, for screen readers. */
  label: string;
  /** Makes it a length of time, of at most this many minutes. */
  longest?: number;
  /** There is always a time: emptied boxes take the last one back. */
  required?: boolean;
  disabled?: boolean;
}) {
  const [typed, setTyped] = useState(() => splitTime(value));
  // A time set from outside (cleared, or filled in with a usual one) replaces what was typed.
  const [known, setKnown] = useState(value);
  if (value !== known) { setKnown(value); setTyped(splitTime(value)); }
  const hours = useRef<InputRef>(null);
  const minutes = useRef<InputRef>(null);

  const scale = Math.min(LARGEST_TEXT, Math.max(1, useWindowDimensions().fontScale));
  const lastHour = longest ? Math.floor(longest / 60) : 23;
  const join = (h: string, m: string) => (longest ? joinLength(h, m, longest) : joinTime(h, m));

  const change = (h: string, m: string) => {
    setTyped([h, m]);
    const time = join(h, m);
    if (required && !time) return;
    setKnown(time);
    if (time !== value) onChange(time);
  };
  // Leaving a box completes it: 9 is 09, and without hours there is no time. Empty minutes stay
  // empty when the hours are left, so the first digit typed there has room.
  const settle = (part: 0 | 1) => setTyped(([h, m]) => {
    const time = join(h, m);
    if (required && !time) return splitTime(value);
    const [hh, mm] = splitTime(time);
    return [hh, part || m ? mm : ''];
  });

  const width = 46 * scale;
  const height = 38 * scale;
  const places = useRef([0, 0]);
  const x = useSharedValue(0);
  const lit = useSharedValue(0);
  const inBox = useRef<0 | 1 | null>(null);
  const enter = (part: 0 | 1) => {
    // From the other box it glides; into the field it fades in where it is needed.
    x.value = inBox.current === null ? places.current[part] : withSpring(places.current[part], PILL);
    inBox.current = part;
    lit.value = withTiming(1, { duration: 120 });
  };
  const leave = (part: 0 | 1) => {
    // The other box may have taken over already, or does right after this.
    setTimeout(() => {
      if (inBox.current !== part || (part ? minutes : hours).current?.isFocused()) return;
      inBox.current = null;
      lit.value = withTiming(0, { duration: 160 });
    }, 30);
  };
  const outline = useAnimatedStyle(() => ({ opacity: lit.value, transform: [{ translateX: x.value }] }));

  const box = (part: 0 | 1) => (
    <TextInput
      onLayout={({ nativeEvent }) => { places.current[part] = nativeEvent.layout.x; }}
      onFocus={() => enter(part)}
      ref={part ? minutes : hours}
      accessibilityLabel={`${label}, ${part ? tr('Minutes') : tr('Hours')}`}
      value={num(typed[part])}
      onChangeText={(text) => {
        const digits = digitsOnly(text);
        if (part) { change(typed[0], digits); return; }
        change(digits, typed[1]);
        // On a clock 3 to 9 can only be a whole hour.
        if (digits.length === 2 || Number(digits) * 10 > lastHour) minutes.current?.focus();
      }}
      onKeyPress={({ nativeEvent }) => { if (part && nativeEvent.key === 'Backspace' && !typed[1]) hours.current?.focus(); }}
      onBlur={() => { settle(part); leave(part); }}
      onSubmitEditing={part ? undefined : () => minutes.current?.focus()}
      submitBehavior={part ? 'blurAndSubmit' : 'submit'}
      returnKeyType={part ? 'done' : 'next'}
      editable={!disabled}
      placeholder={num('00')}
      placeholderTextColor={`${theme.textSub}66`}
      keyboardType="number-pad"
      maxLength={2}
      selectTextOnFocus
      maxFontSizeMultiplier={LARGEST_TEXT}
      style={{ width, height, padding: 0, borderRadius: 10, borderWidth: 1, borderColor: theme.border, backgroundColor: fill, color: theme.textMain, fontSize: 16, fontWeight: '600', textAlign: 'center', textAlignVertical: 'center' }}
    />
  );
  return (
    <View style={{ flexDirection: IS_RTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 6, opacity: disabled ? 0.4 : 1 }}>
      {box(0)}
      <Text maxFontSizeMultiplier={LARGEST_TEXT} style={{ color: theme.textSub, fontSize: 16, fontWeight: '600' }}>:</Text>
      {box(1)}
      {/* Measured places count from the left in both languages, so this layer does too. */}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { direction: 'ltr' }]}>
        <Animated.View style={[{ position: 'absolute', top: 0, width, height, borderRadius: 10, borderWidth: 1.5, borderColor: theme.textMain }, outline]} />
      </View>
    </View>
  );
}
