import { LayoutAnimation } from 'react-native';
import { useAppStore, type Challenge } from '../../store/useAppStore';

/**
 * Puts the list of challenges in the store. `animate` is for one that comes, goes or changes its list; every
 * +1 used to animate too, and quick taps were lost waiting for the animation before them.
 */
export function saveChallenges(next: Challenge[], animate = false) {
  if (animate) {
    try { LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut); } catch {}
  }
  useAppStore.getState().setChallenges(next);
}
