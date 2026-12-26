/**
 * A time of day in two boxes, hours and minutes. It always reads left to right, in
 * Persian too: that is how a clock is written. Two digits in the first box move on to
 * the second; deleting in an empty second box goes back.
 */
import React, { useRef, useState } from 'react';
import { View } from 'react-native';
import { digitsOnly, joinTime, splitTime } from '../lib/clockTime';
import { IS_RTL, num, tr } from '../lib/i18n';
import { Text, TextInput } from '../lib/typography';

type InputRef = React.ComponentRef<typeof TextInput>;

export function TimeInput({ value, onChange, theme, fill, label }: {
  /** "HH:MM", or empty for no time. */
  value: string;
  onChange: (time: string) => void;
  theme: { textMain: string; textSub: string; border: string };
  /** The boxes' ground: the one the card around them doesn't have. */
  fill: string;
  /** What the time is for, for screen readers. */
  label: string;
}) {
  const [typed, setTyped] = useState(() => splitTime(value));
  // A time set from outside (cleared, or filled in with a usual one) replaces what was typed.
  const [known, setKnown] = useState(value);
  if (value !== known) { setKnown(value); setTyped(splitTime(value)); }
  const hours = useRef<InputRef>(null);
  const minutes = useRef<InputRef>(null);

  const change = (h: string, m: string) => {
    setTyped([h, m]);
    const time = joinTime(h, m);
    setKnown(time);
    if (time !== value) onChange(time);
  };
  // Leaving a box completes it: 9 is 09, and without hours there is no time. Empty minutes stay
  // empty when the hours are left, so the first digit typed there has room.
  const settle = (part: 0 | 1) => setTyped(([h, m]) => {
    const [hh, mm] = splitTime(joinTime(h, m));
    return [hh, part || m ? mm : ''];
  });

  const box = (part: 0 | 1) => (
    <TextInput
      ref={part ? minutes : hours}
      accessibilityLabel={`${label}, ${part ? tr('Minutes') : tr('Hours')}`}
      value={num(typed[part])}
      onChangeText={(text) => {
        const digits = digitsOnly(text);
        if (part) { change(typed[0], digits); return; }
        change(digits, typed[1]);
        // 3 to 9 can only be a whole hour.
        if (digits.length === 2 || Number(digits) > 2) minutes.current?.focus();
      }}
      onKeyPress={({ nativeEvent }) => { if (part && nativeEvent.key === 'Backspace' && !typed[1]) hours.current?.focus(); }}
      onBlur={() => settle(part)}
      placeholder={num('00')}
      placeholderTextColor={`${theme.textSub}66`}
      keyboardType="number-pad"
      maxLength={2}
      selectTextOnFocus
      style={{ width: 46, height: 38, padding: 0, borderRadius: 10, borderWidth: 1, borderColor: theme.border, backgroundColor: fill, color: theme.textMain, fontSize: 16, fontWeight: '600', textAlign: 'center', textAlignVertical: 'center' }}
    />
  );
  return (
    <View style={{ flexDirection: IS_RTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 6 }}>
      {box(0)}
      <Text style={{ color: theme.textSub, fontSize: 16, fontWeight: '600' }}>:</Text>
      {box(1)}
    </View>
  );
}
