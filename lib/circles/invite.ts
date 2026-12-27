/** What waits for one of the tabs that show circles: a code from an invite link (app/join.tsx), or a circle that was joined in the other tab. */
import { create } from 'zustand';
import { readCode, type Kind } from './rules';

export const useInvite = create<{ kind: Kind; code: string | null; circleId: string | null }>(() => ({ kind: 'habit', code: null, circleId: null }));
export const openInvite = (text: string, kind: Kind) => useInvite.setState({ kind, code: readCode(text), circleId: null });
/** For the tab: there is something for its circles, so it shows them. */
export const useIsInvited = (kind: Kind) => useInvite((s) => s.kind === kind && (s.code !== null || s.circleId !== null));
