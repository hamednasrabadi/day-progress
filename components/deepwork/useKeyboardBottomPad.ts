import { useAnimatedStyle } from 'react-native-reanimated';
import { useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Bottom padding of a sheet: the safe area, gone while the keyboard covers it. */
export function useKeyboardBottomPad() {
  const insets = useSafeAreaInsets();
  const keyboard = useReanimatedKeyboardAnimation();
  const pad = Math.max(insets.bottom, 16) + 16;
  return useAnimatedStyle(() => ({ paddingBottom: pad * (1 - keyboard.progress.value) }));
}
