/** One quiet sentence over the list, the first time something happens. */
import React from 'react';
import { Platform } from 'react-native';
import { BlurView } from 'expo-blur';
import Animated, { Easing, FadeIn, FadeOut } from 'react-native-reanimated';
import { create } from 'zustand';
import { Text } from '../../lib/typography';
import { useAppStore } from '../../store/useAppStore';
import type { Theme } from './shared';

const useWhisper = create<{ text: string | null }>(() => ({ text: null }));
let lastShown = 0;

/** Says `text` once in the life of the app, `delay` ms from now. */
export function whisperOnce(key: string, text: string, delay: number) {
  const store = useAppStore.getState();
  if (store.whispersSeen?.[key]) return;
  store.markWhisperSeen(key);
  setTimeout(() => {
    if (Date.now() - lastShown < 10000) return;
    lastShown = Date.now();
    useWhisper.setState({ text });
    setTimeout(() => useWhisper.setState({ text: null }), 4000);
  }, delay);
}

export function WhisperToast({ theme }: { theme: Theme }) {
  const text = useWhisper(s => s.text);
  if (!text) return null;
  return (
    <Animated.View
      entering={FadeIn.duration(900).easing(Easing.out(Easing.cubic))}
      exiting={FadeOut.duration(700).easing(Easing.in(Easing.cubic))}
      style={{
        position: 'absolute', bottom: 130, left: 24, right: 24, zIndex: 999,
        borderRadius: 20, overflow: 'hidden',
        ...Platform.select({
          ios: { shadowColor: '#000', shadowOpacity: theme.isDark ? 0.55 : 0.18, shadowRadius: 30, shadowOffset: { width: 0, height: 12 } },
          android: {},
        }),
      }}
      pointerEvents="none"
    >
      <BlurView
        intensity={theme.isDark ? 40 : 60}
        tint={theme.isDark ? 'dark' : 'light'}
        style={{
          paddingHorizontal: 24, paddingVertical: 18,
          alignItems: 'center',
          backgroundColor: theme.isDark ? 'rgba(20,20,22,0.55)' : 'rgba(255,255,255,0.55)',
          borderWidth: 1,
          borderColor: theme.isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)',
        }}
      >
        <Text style={{
          color: theme.textMain, fontSize: 17, fontWeight: '500', textAlign: 'center',
          lineHeight: 26, fontStyle: 'italic', letterSpacing: 0.3,
        }}>{text}</Text>
      </BlurView>
    </Animated.View>
  );
}
