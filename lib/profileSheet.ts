/** Whether the profile sheet is open. It is drawn once, over every screen (app/_layout.tsx). */
import { create } from 'zustand';

/** `welcome`: right after signing in, it only asks for a name. */
export type ProfileMode = 'profile' | 'welcome';
export const useProfileSheet = create<{ mode: ProfileMode | null; leaving: boolean }>(() => ({ mode: null, leaving: false }));
export const openProfile = (mode: ProfileMode) => useProfileSheet.setState({ mode, leaving: false });
/** From outside: the sheet goes down as if it was closed by hand. */
export const closeProfile = () => useProfileSheet.setState((s) => ({ leaving: s.mode !== null }));
export const profileClosed = () => useProfileSheet.setState({ mode: null, leaving: false });
