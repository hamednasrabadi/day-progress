import { create } from 'zustand';

/**
 * Whether the Notes tab shows the diary. Not persisted. The screen decides (it holds the
 * diary's lock); the tab bar reads it, to show the diary's icon and name.
 */
export const useNotesMode = create<{ diary: boolean; setDiary: (diary: boolean) => void }>((set) => ({
  diary: false,
  setDiary: (diary) => set({ diary }),
}));
