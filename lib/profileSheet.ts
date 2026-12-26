/** Whether the profile sheet is open. It is drawn once, over every screen (app/_layout.tsx). */
import { create } from 'zustand';

/** `welcome`: right after signing in, it only asks for a name. */
export type ProfileMode = 'profile' | 'welcome';
export const useProfileSheet = create<{ mode: ProfileMode | null }>(() => ({ mode: null }));
export const openProfile = (mode: ProfileMode) => useProfileSheet.setState({ mode });
export const profileClosed = () => useProfileSheet.setState({ mode: null });
