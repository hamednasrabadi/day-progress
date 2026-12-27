/** What Habits and Tasks share when they show circles: news while on screen, pull to refresh, signing in, and what is wrong. */
import React, { createContext, use, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, RefreshControl, TouchableOpacity, View, type ScrollView, type StyleProp, type ViewStyle } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { circles, isSignedOut, showCircles, useCircles } from '../../lib/circles';
import { useInvite } from '../../lib/circles/invite';
import { belongsIn, dayOf, withPending, type Circle, type Kind } from '../../lib/circles/rules';
import { getFormatDateStr } from '../../lib/days';
import { tr } from '../../lib/i18n';
import { openProfile, useProfileSheet } from '../../lib/profileSheet';
import { GLIDE_MS } from '../../lib/rowMotion';
import { useSyncStatus } from '../../lib/sync';
import type { Theme } from '../../lib/timelineTheme';
import { Text } from '../../lib/typography';
import { useMinute } from '../../lib/useMinute';
import { EmptyState, type SceneName } from '../EmptyState';
import { CircleSheet } from './CircleSheet';
import { StartSheet, type StartMode } from './StartSheet';

type Said = { scene: SceneName; title: string; body: string };

/** The circles of one tab as this person sees them now, finished ones last. */
export function useMyCircles(kind: Kind) {
  const { me, feed, queue, seen, state, refused } = useCircles();
  const user = useSyncStatus((s) => s.user);
  const today = getFormatDateStr(new Date(useMinute()));
  const list = useMemo(() => {
    const over = (c: Circle) => (c.kind !== 'tasks' && dayOf(c, today).state === 'over' ? 1 : 0);
    return withPending(feed, queue, me).filter((c) => belongsIn(kind, c)).sort((a, b) => over(a) - over(b));
  }, [feed, queue, me, today, kind]);
  useFocusEffect(useCallback(() => { showCircles(true); return () => showCircles(false); }, []));

  const signedOut = user === null && isSignedOut();
  // Signed in, but the list on this phone is still another person's for a moment.
  const known = !signedOut && !!me && (!user || user.id === me);
  const note = refused === 'check' || refused === 'message' ? tr('Something you did was not accepted and was taken back. Check the date on this phone.')
    : refused ? tr('Something you did could not be saved. The project or the circle may have been deleted.')
    : state === 'offline' || user === null ? tr('Offline. What you do here is sent once you are back online.')
    : state === 'failed' ? tr('Circles could not be updated. The next try is on its way.') : null;
  return { list, me, today, signedOut, known, note, ready: known && (seen || !!note) };
}

const Reveal = createContext<(view: View) => void>(() => {});
/** What opens inside the list: once the rows have made room, it scrolls until all of it stands above the tab bar and the keyboard. */
export function IntoView({ style, children }: { style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const reveal = use(Reveal);
  const box = useRef<View>(null);
  useEffect(() => { const timer = setTimeout(() => { if (box.current) reveal(box.current); }, GLIDE_MS + 20); return () => clearTimeout(timer); }, [reveal]);
  return <View ref={box} collapsable={false} style={style}>{children}</View>;
}

export function CirclesList({ mine: { signedOut, known, note, ready }, signIn, theme, children }: { mine: ReturnType<typeof useMyCircles>; /** Shown to whoever has no account. */ signIn: Said; theme: Theme; children: React.ReactNode }) {
  const [pulling, setPulling] = useState(false);
  const pull = async () => { setPulling(true); await circles.refresh(); setPulling(false); };
  const scroller = useRef<ScrollView>(null);
  const frame = useRef<View>(null);
  const scrolled = useRef(0);
  const reveal = useCallback((view: View) => view.measureInWindow((_x, y, _w, height) => frame.current?.measureInWindow((_fx, top, _fw, room) => {
    const hidden = y + height + 12 - Math.min(top + room, Keyboard.metrics()?.screenY ?? Infinity);
    if (hidden > 0) scroller.current?.scrollTo({ y: scrolled.current + hidden, animated: true });
  })), []);
  return (
    <Reveal value={reveal}>
      <View ref={frame} collapsable={false} style={{ flex: 1 }}>
        <KeyboardAwareScrollView ref={scroller} onScroll={({ nativeEvent }) => { scrolled.current = nativeEvent.contentOffset.y; }} scrollEventThrottle={16} bottomOffset={24} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 2, paddingBottom: 120 }} refreshControl={signedOut ? undefined : <RefreshControl refreshing={pulling} onRefresh={pull} tintColor={theme.textSub} colors={[theme.textMain]} progressBackgroundColor={theme.surface} />}>
          {known && note ? <Text accessibilityLiveRegion="polite" style={{ color: theme.textSub, fontSize: 12, fontWeight: '600', lineHeight: 18, marginBottom: 12, paddingHorizontal: 4 }}>{note}</Text> : null}
          {signedOut ? <EmptyState {...signIn} theme={theme} action={{ label: tr('Sign in'), onPress: () => openProfile('profile') }} />
            : ready ? children
            : <ActivityIndicator color={theme.textSub} style={{ marginTop: 80 }} />}
        </KeyboardAwareScrollView>
      </View>
    </Reveal>
  );
}

export function NoCircles({ onStart, theme, ...said }: Said & { onStart: (mode: StartMode) => void; theme: Theme }) {
  return (
    <EmptyState {...said} theme={theme} action={{ label: tr('Create circle'), onPress: () => onStart('create') }}>
      <TouchableOpacity onPress={() => onStart('join')} hitSlop={8} accessibilityRole="button" style={{ paddingVertical: 16 }}>
        <Text style={{ color: theme.textMain, fontSize: 13, fontWeight: '800' }}>{tr('Join with a code')}</Text>
      </TouchableOpacity>
    </EmptyState>
  );
}

/** The windows both tabs open over their circles: the form to start or join one (the + in the header), and a circle from the inside. */
export function CircleWindows({ kind, mine: { list, me, today, signedOut }, starting, onStart, openId, onOpen, theme }: { kind: Kind; mine: ReturnType<typeof useMyCircles>; starting: StartMode | null; onStart: (mode: StartMode | null) => void; openId: string | null; onOpen: (circleId: string | null) => void; theme: Theme }) {
  const user = useSyncStatus((s) => s.user);
  const invited = useInvite((s) => (s.kind === kind ? s.code : null));
  const joined = useInvite((s) => (s.kind === kind ? s.circleId : null));
  const started = useRef<string | null>(null);
  const open = list.find((c) => c.id === openId);

  // An invite waits here until there is an account to join with, and the sheet for signing in is gone.
  const free = useProfileSheet((s) => s.mode === null);
  useEffect(() => { if (invited !== null && user && free) { onOpen(null); onStart('join'); } }, [invited, user, free, onOpen, onStart]);
  useEffect(() => { if (joined !== null) { onOpen(joined); useInvite.setState({ circleId: null }); } }, [joined, onOpen]);

  // The new circle opens once the form is gone: iOS shows one window at a time.
  const closeForm = () => {
    useInvite.setState({ code: null });
    onStart(null);
    const id = started.current;
    started.current = null;
    if (!id) return;
    // The code may be of a circle that lives in the other tab.
    const circle = useCircles.getState().feed.find((c) => c.id === id);
    if (!circle || belongsIn(kind, circle)) { onOpen(id); return; }
    useInvite.setState({ kind: kind === 'tasks' ? 'habit' : 'tasks', circleId: id });
    router.navigate(kind === 'tasks' ? '/habits' : '/todo');
  };

  return (
    <>
      {open && me ? <CircleSheet key={open.id} circle={open} me={me} today={today} theme={theme} onClose={() => onOpen(null)} /> : null}
      {starting && !signedOut ? <StartSheet key={`${starting} ${invited}`} kind={kind} mode={starting} code={invited ?? undefined} theme={theme} onClose={closeForm} onStarted={(id) => { started.current = id; }} /> : null}
    </>
  );
}
