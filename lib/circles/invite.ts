/** A code from an invite link, on its way to the form (app/join.tsx). Both tabs look at this when they open. */
import { create } from 'zustand';
import { readCode } from './rules';

export const useInvite = create<{ code: string | null }>(() => ({ code: null }));
export const openInvite = (text: string) => useInvite.setState({ code: readCode(text) });
