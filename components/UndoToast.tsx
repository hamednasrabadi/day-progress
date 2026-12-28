/**
 * "Moved to the archive · Undo", floating at the bottom of a tab for a few seconds (the offers
 * are made in lib/undo.ts). The line under the words runs out with the time that is left. A
 * flick down sends it away early, and so does leaving the tab.
 */
import React, { useCallback, useEffect } from 'react';
import { TouchableOpacity, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useFocusEffect } from 'expo-router';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { Easing, FadeOutDown, ReduceMotion, runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { IS_RTL, tr } from '../lib/i18n';
import { SHEET } from '../lib/springs';
import { playSfx } from '../lib/sounds';
import { hexToRgba, type Theme } from '../lib/timelineTheme';
import { Text } from '../lib/typography';
import { dropUndo, useUndo, type UndoOffer, type UndoTab } from '../lib/undo';

const STAYS = 6000;

type Look = Pick<Theme, 'bg' | 'textMain'>;

export const UndoToast = React.memo(function UndoToast({ tab, theme, bottom }: { tab: UndoTab; theme: Look; /** Room for what stands at the bottom of this tab. */ bottom: number }) {
  const offer = useUndo(s => (s.offer?.tab === tab ? s.offer : null));
  useFocusEffect(useCallback(() => () => dropUndo(), []));
  return offer ? <Toast key={offer.id} offer={offer} theme={theme} bottom={bottom} /> : null;
});

function Toast({ offer, theme, bottom }: { offer: UndoOffer; theme: Look; bottom: number }) {
  const onGone = useCallback(() => dropUndo(offer.id), [offer.id]);
  const onUndo = () => { onGone(); Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); playSfx('undo'); offer.undo(); };
  const up = useSharedValue(0);
  const pulled = useSharedValue(0);
  const left = useSharedValue(1);
  useEffect(() => {
    up.value = withSpring(1, SHEET);
    // It tells the time, so it runs with reduced motion too.
    left.value = withTiming(0, { duration: STAYS, easing: Easing.linear, reduceMotion: ReduceMotion.Never });
    const timer = setTimeout(onGone, STAYS);
    return () => clearTimeout(timer);
  }, [onGone, up, left]);

  const flick = Gesture.Pan().activeOffsetY([-10, 10])
    .onUpdate((e) => { pulled.value = Math.max(0, e.translationY); })
    .onEnd((e) => { if (pulled.value > 26 || e.velocityY > 600) runOnJS(onGone)(); else pulled.value = withSpring(0, SHEET); });

  const place = useAnimatedStyle(() => ({ opacity: Math.min(1, up.value * 1.4), transform: [{ translateY: (1 - up.value) * 72 + pulled.value }, { scale: 0.96 + up.value * 0.04 }] }));
  const line = useAnimatedStyle(() => ({ transform: [{ scaleX: left.value }] }));
  return (
    <Animated.View exiting={FadeOutDown.duration(180)} style={{ position: 'absolute', zIndex: 998, bottom, left: 20, right: 20 }}>
      <GestureDetector gesture={flick}>
        <Animated.View accessibilityLiveRegion="polite" style={[{ height: 52, borderRadius: 16, backgroundColor: theme.textMain, shadowColor: '#000', shadowOpacity: 0.22, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 8 }, place]}>
          <View style={{ flex: 1, borderRadius: 16, overflow: 'hidden', flexDirection: 'row', alignItems: 'center', paddingLeft: 18, paddingBottom: 4 }}>
            <Text numberOfLines={1} style={{ flex: 1, color: theme.bg, fontSize: 13, fontWeight: '700' }}>{offer.message}</Text>
            <TouchableOpacity onPress={onUndo} accessibilityRole="button" style={{ alignSelf: 'stretch', justifyContent: 'center', paddingHorizontal: 18 }}>
              <Text style={{ color: theme.bg, fontSize: 13, fontWeight: '900' }}>{tr('Undo')}</Text>
            </TouchableOpacity>
            <View pointerEvents="none" style={{ position: 'absolute', left: 18, right: 18, bottom: 7, height: 2, borderRadius: 1, overflow: 'hidden', backgroundColor: hexToRgba(theme.bg, 0.2) }}>
              <Animated.View style={[{ flex: 1, backgroundColor: hexToRgba(theme.bg, 0.8), transformOrigin: IS_RTL ? 'right' : 'left' }, line]} />
            </View>
          </View>
        </Animated.View>
      </GestureDetector>
    </Animated.View>
  );
}
