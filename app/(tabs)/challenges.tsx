/**
 * The Challenges tab. What stands in front of it until it is earned is here (components/challenges/LockGate);
 * behind it are the lists, a challenge's page, the form, and the moments when one is won. Changes to a
 * challenge that need no answer from the screen are in lib/challengeState and lib/challengeLog.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Modal, Platform, StatusBar, TouchableOpacity, UIManager, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Reanimated, { FadeIn, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BottomSheetModalProvider, type BottomSheetModal } from '@gorhom/bottom-sheet';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import { Redirect, useFocusEffect } from 'expo-router';
import { AchievementsScreen } from '../../components/challenges/AchievementsScreen';
import { CompletionCeremony, NarratorCeremony } from '../../components/challenges/Ceremonies';
import { ChallengeActions } from '../../components/challenges/ChallengeActions';
import { DRAFT_ICON, draftColor, draftTitle, draftUnit } from '../../components/challenges/ChallengeDrafts';
import { ChallengeEditor } from '../../components/challenges/ChallengeEditor';
import { ChallengeLists } from '../../components/challenges/ChallengeLists';
import { ChallengePage } from '../../components/challenges/ChallengePage';
import { HabitLinkModal } from '../../components/challenges/HabitLinkModal';
import { LedgerModal } from '../../components/challenges/LedgerModal';
import { ChallengeTeaser, LockGate } from '../../components/challenges/LockGate';
import { PresetPickerSheet } from '../../components/challenges/PresetPickerSheet';
import { SoftDeleteOverlay } from '../../components/challenges/SoftDeleteOverlay';
import { TrashSheet } from '../../components/challenges/TrashSheet';
import { VaultGate } from '../../components/challenges/VaultGate';
import { isUnlocked } from '../../components/challenges/achievements';
import { saveChallenges } from '../../components/challenges/saveChallenges';
import { useNarrator } from '../../components/challenges/useNarrator';
import { useStakes } from '../../components/challenges/useStakes';
import type { ExpandHandle, Place } from '../../components/motion/Expand';
import { UndoToast } from '../../components/UndoToast';
import { consecutiveDaysEndingToday } from '../../lib/challengeChain';
import { draftPresetId, isDraftPreset, makeDrafts, type Draft } from '../../lib/challengeDrafts';
import { logProgress } from '../../lib/challengeLog';
import type { ChallengePreset } from '../../lib/challengePresets';
import { bringBack, putBack, settleChallenge } from '../../lib/challengeState';
import { dayToDate, getFormatDateStr } from '../../lib/days';
import { ratio, tr } from '../../lib/i18n';
import { SHAMSI_MONTHS_SHORT, WEEKDAYS, gregorianDate, monthDay, withWeekday } from '../../lib/i18n/dates';
import { g2j } from '../../lib/shamsi';
import { playSfx } from '../../lib/sounds';
import { useTappedItem } from '../../lib/tappedItem';
import { getTheme, type Theme } from '../../lib/timelineTheme';
import { Text } from '../../lib/typography';
import { TO_GRAVEYARD, TO_TRASH, offerUndo } from '../../lib/undo';
import { FEATURE_IDS, useDaysSinceInstall, useIsUnlocked } from '../../lib/unlocks';
import { useToday } from '../../lib/useMinute';
import { inferChallengeCadence, makeLedgerEntry, useAppStore, type AchievementId, type Challenge, type ChallengeLink, type LedgerSource, type NoteEntry } from '../../store/useAppStore';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  try { UIManager.setLayoutAnimationEnabledExperimental(true); } catch {}
}

const DAY_MS = 86400000;
const SLOP = { top: 15, bottom: 15, left: 15, right: 15 };
/** How many of the catalogue's challenges may run together. */
const PRESET_LIMIT = 2;

const challengesNow = () => useAppStore.getState().challenges;
/** Changes one challenge in the store, whatever happened to the others meanwhile. */
const changeOne = (id: string, change: (c: Challenge) => Challenge, animate = false) => saveChallenges(challengesNow().map(c => (c.id === id ? change(c) : c)), animate);
const takeOneBack = (c: Challenge) => logProgress(c, makeLedgerEntry(-Math.min(1, c.current), 'manual'));

export default function ChallengesScreen() {
  const theme = getTheme(useAppStore(s => s.themeMode));

  // No demo challenges are made: the empty tab leads to a preset or one's own. The flag is still
  // stamped, so anything made for a new install later never reaches someone who cleared the list.
  const challengesSeeded = useAppStore(s => s.challengesSeeded);
  const setChallengesSeeded = useAppStore(s => s.setChallengesSeeded);
  useEffect(() => { if (!challengesSeeded) setChallengesSeeded(true); }, [challengesSeeded, setChallengesSeeded]);

  const markDotSeen = useAppStore(s => s.markDotSeen);
  useFocusEffect(useCallback(() => { markDotSeen(FEATURE_IDS.CHALLENGES_TAB); }, [markDotSeen]));

  const challengesUnlocked = useAppStore(s => s.challengesUnlocked);
  const setChallengesUnlocked = useAppStore(s => s.setChallengesUnlocked);
  // "Show me everything" returning users bypass the conditions gate — unlockAll
  // sets allFeaturesUnlocked but not the legacy challengesUnlocked flag.
  const allFeaturesUnlocked = useAppStore(s => s.allFeaturesUnlocked);
  // Overlock: holding the vault open grants Sovereign and puts the tab on in it. The vault keeps
  // playing over the tab for its last second, wearing the page's old ground (hence the look).
  const setSovereignAwakened = useAppStore(s => s.setSovereignAwakened);
  const setThemeMode = useAppStore(s => s.setThemeMode);
  const [awakening, setAwakening] = useState<{ bg: string; dark: boolean } | null>(null);
  const awaken = useCallback((look: { bg: string; dark: boolean }) => {
    setSovereignAwakened(true);
    setThemeMode('sovereign');
    setAwakening(look);
    setChallengesUnlocked(true);
  }, [setSovereignAwakened, setThemeMode, setChallengesUnlocked]);

  const daysSinceInstall = useDaysSinceInstall();
  // Reveal is anchored to INSTALL, not to when the user first opens the tab: the
  // teaser runs day 2→3 and the conditions appear at the day-3 boundary (install
  // + 3 days), so someone who returns days later finds it already revealed instead
  // of a fresh 24h wait. revealReached flips live (via the teaser's onReveal) so
  // the countdown never just sits at 00:00:00 needing a tab reopen.
  const installDate = useAppStore(s => s.installDate);
  // Optional explicit reveal timestamp — set ONLY by the Lab → Dev "Preview
  // reveal (8s)" button so the countdown + reveal animation can be tested without
  // waiting days. null in normal use, so the reveal falls back to the
  // install-anchored day-3 boundary below.
  const revealOverride = useAppStore(s => s.challengesTeaserSeenAt);
  const revealAt = useMemo(() => {
    if (revealOverride != null) return revealOverride;
    if (!installDate) return null;
    const [iy, im, idy] = installDate.split('-').map(Number);
    return new Date(iy, im - 1, idy + 3).getTime(); // local midnight of install + 3 days
  }, [installDate, revealOverride]);
  const [revealReached, setRevealReached] = useState(() => revealAt != null && Date.now() >= revealAt);
  useEffect(() => {
    // Resync whenever revealAt changes (install load, or the dev override) so a
    // freshly-set future revealAt drops us back to the teaser. The live crossing
    // while the user is watching is handled by ChallengeTeaser.onReveal.
    if (revealAt != null) setRevealReached(Date.now() >= revealAt);
  }, [revealAt]);

  // Hidden before day 2. On day 2 the tab appears as a teaser, a countdown to the day-3
  // reveal. After it the four conditions show — their data has been accruing silently since
  // install, so an active user can land here already met. Meeting all four + tapping UNLOCK
  // flips challengesUnlocked for good.
  if (!allFeaturesUnlocked && !challengesUnlocked) {
    if (daysSinceInstall < 2) return <Redirect href={'/(tabs)' as any} />;
    if (!revealReached) return <ChallengeTeaser theme={theme} revealAt={revealAt} onReveal={() => setRevealReached(true)} />;
    return (
      <Reanimated.View style={{ flex: 1 }} entering={FadeIn.duration(450)}>
        <LockGate onUnlock={() => setChallengesUnlocked(true)} onAwaken={awaken} theme={theme} />
      </Reanimated.View>
    );
  }
  // The vault, still opening, over the tab it has just let in. The wrapper is always there, so
  // the tab is not mounted again when the vault ends.
  return (
    <View style={{ flex: 1 }}>
      <ChallengesTab theme={theme} />
      {awakening ? <VaultGate startOpen bg={awakening.bg} dark={awakening.dark} onDone={() => setAwakening(null)} /> : null}
    </View>
  );
}

function ChallengesTab({ theme }: { theme: Theme }) {
  const insets = useSafeAreaInsets();
  const calSystem = useAppStore(s => s.calendarType);
  const toggleCalendar = useAppStore(s => s.toggleCalendar);
  const habits = useAppStore(s => s.habits);
  const challenges = useAppStore(s => s.challenges);
  const achievements = useAppStore(s => s.achievements);
  const markDotSeen = useAppStore(s => s.markDotSeen);
  const linkedHabitsUnlocked = useIsUnlocked(FEATURE_IDS.LINKED_HABITS);
  const { narration, earn, tell, hush } = useNarrator();
  const ledger = useStakes(challenges);

  // The colours of the cards run in each time the tab is opened. The first time they do so by
  // themselves as the cards are made, unless that was done ahead, out of sight (app/(tabs)/_layout).
  const sweep = useSharedValue(0);
  const [madeAt] = useState(Date.now);
  const opened = useRef(false);
  useFocusEffect(useCallback(() => {
    if (opened.current || Date.now() - madeAt > 400) sweep.value += 1;
    opened.current = true;
  }, [sweep, madeAt]));

  // The challenge whose page is open.
  const [openId, setOpenId] = useState<string | null>(null);
  // The card the page opened from, and goes back into; none when it opened from a reminder.
  const [openedFrom, setOpenedFrom] = useState<Place | null>(null);
  // While its page sinks away it still shows the challenge as it was.
  const [sinking, setSinking] = useState<Challenge | null>(null);
  const page = useRef<ExpandHandle>(null);
  // The menu of a card that is held.
  const [actionsFor, setActionsFor] = useState<Challenge | null>(null);
  // The form; `opened` counts, so every opening starts from scratch.
  const [editor, setEditor] = useState<{ opened: number; visible: boolean; challenge?: Challenge }>({ opened: 0, visible: false });
  const [linking, setLinking] = useState<Challenge | null>(null);
  const [dossierOpen, setDossierOpen] = useState(false);
  const [ledgerOpen, setLedgerOpen] = useState(false);
  const [presetsOpen, setPresetsOpen] = useState(false);
  const [trashOpen, setTrashOpen] = useState(false);
  const presetsSheet = useRef<BottomSheetModal>(null);
  const trashSheet = useRef<BottomSheetModal>(null);
  // Asked about before it is deleted from the trash for good.
  const [erasing, setErasing] = useState<Challenge | null>(null);
  const [purging, setPurging] = useState(false);
  const [won, setWon] = useState<Challenge | null>(null);
  // Changes when something has just been started, so the list shows Running.
  const [startedTick, setStartedTick] = useState(0);
  // A sheet shouldn't linger open across a tab switch; this cleanup runs on blur.
  useFocusEffect(useCallback(() => () => trashSheet.current?.dismiss(), []));
  // A tapped deadline notice opens the challenge it is about.
  useTappedItem('/challenges', (id) => {
    if (challengesNow().some(c => c.id === id)) { setOpenedFrom(null); setOpenId(id); }
  });

  useFocusEffect(useCallback(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (linking) { setLinking(null); return true; }
      if (dossierOpen) { setDossierOpen(false); return true; }
      if (openId) { page.current?.close(); return true; }
      if (presetsOpen) { presetsSheet.current?.dismiss(); return true; }
      if (trashOpen) { trashSheet.current?.dismiss(); return true; }
      return false; // nothing open here: back does what it does on the other tabs
    });
    return () => back.remove();
  }, [linking, dossierOpen, openId, presetsOpen, trashOpen]));

  // A challenge can fail while this tab is closed (lib/challengeActions.ts). One that was
  // brought back before and failed again is remembered here, once the tab is in sight.
  const failedAgain = challenges.some(c => c.deadState === 'dead' && c.resurrectedBefore);
  useFocusEffect(useCallback(() => { if (failedAgain) earn(['recidivist']); }, [failedAgain, earn]));

  // ── Making one ──
  const openEditor = useCallback((challenge?: Challenge) => setEditor(e => ({ opened: e.opened + 1, visible: true, challenge })), []);
  const closeEditor = useCallback(() => setEditor(e => ({ ...e, visible: false })), []);
  const addNew = useCallback(() => openEditor(), [openEditor]);
  const openPresets = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    presetsSheet.current?.present();
  }, []);
  // The picker is a gorhom bottom sheet (it lives in the JS-root portal), so it can't render above
  // the form's Modal: dismiss that first, then present once it's gone.
  const presetsFromEditor = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    closeEditor();
    setTimeout(() => presetsSheet.current?.present(), 320);
  }, [closeEditor]);
  const madeOne = useCallback((count: number) => { if (count >= 5) earn(['architect']); }, [earn]);

  // What can be taken back, until nothing covers the tab: a narration or ceremony may start with it.
  const [offer, setOffer] = useState<{ message: string; undo: () => void } | null>(null);
  useEffect(() => {
    if (!offer || narration || won) return;
    offerUndo('challenges', offer.message, offer.undo);
    setOffer(null);
  }, [offer, narration, won]);

  // One tap on a preset starts it, with no form in between; a mistake is one tap back. Its
  // explainer becomes the description, which stays with the challenge.
  const startPreset = useCallback((preset: ChallengePreset) => {
    const now = Date.now();
    const id = 'c_' + now.toString(36);
    useAppStore.getState().setChallenges([...challengesNow(), {
      id, title: preset.name, icon: preset.icon, color: preset.color, current: 0, target: preset.target, unit: preset.unit,
      deadlineTs: now + preset.durationDays * DAY_MS, urgencyStyle: 'auto', createdAt: now,
      milestones: (preset.milestones || []).map(m => ({ ...m })), links: [], ledger: [],
      cadence: inferChallengeCadence(preset.target, preset.unit), deadState: 'active', description: preset.explainer, presetId: preset.id,
    }]);
    // Counts toward what a first challenge unlocks, like one written by hand.
    useAppStore.getState().incrementTotalChallengesCreated();
    presetsSheet.current?.dismiss();
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setStartedTick(n => n + 1);
    setOffer({ message: tr('Started: {title}', { title: preset.name }), undo: () => useAppStore.getState().setChallenges(challengesNow().filter(c => c.id !== id)) });
  }, []);

  // A draft becomes a real challenge that starts with its work already on the bar.
  const startDraft = useCallback((d: Draft) => {
    const now = Date.now();
    const unit = draftUnit(d);
    const all = challengesNow();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    [130, 260].forEach(ms => setTimeout(() => Haptics.selectionAsync(), ms));
    saveChallenges([...all, {
      id: now.toString(), title: draftTitle(d), icon: DRAFT_ICON[d.kind], color: draftColor(d), current: d.current, target: d.target, unit,
      deadlineTs: new Date(now + d.days * DAY_MS).setHours(23, 59, 59, 999), createdAt: now,
      links: [], ledger: d.current > 0 ? [makeLedgerEntry(d.current, 'manual')] : [], logDates: [],
      cadence: inferChallengeCadence(d.target, unit), deadState: 'active', presetId: draftPresetId(d.kind),
    } as Challenge], true);
    useAppStore.getState().incrementTotalChallengesCreated();
    madeOne(all.length + 1);
    presetsSheet.current?.dismiss();
    setStartedTick(n => n + 1);
  }, [madeOne]);

  // The limit applies to the catalogue's presets only. Challenges a person writes, and the ones
  // drafted from their own work, are not counted. The catalogue is meant to thin out, and running
  // many of someone else's challenges at once is the pattern this app is built against. With two
  // running the picker still opens, its cards are locked, and its top line says why.
  const activePresets = useMemo(() => challenges.filter(c => !!c.presetId && !isDraftPreset(c.presetId) && (c.deadState === 'active' || c.deadState === 'resurrected')).length, [challenges]);
  // Hidden in the picker: running, waiting and won ones. Buried or removed ones can be taken again.
  const takenPresetIds = useMemo(() => new Set(challenges.flatMap(c => (c.presetId && c.deadState !== 'buried' && c.deadState !== 'trash' ? [c.presetId] : []))), [challenges]);

  // Challenges drafted from what he has already done (lib/challengeDrafts.ts).
  const today = useToday();
  const sessions = useAppStore(s => s.deepWorkSessions);
  const tasks = useAppStore(s => s.tasks);
  const drafts = useMemo(() => makeDrafts({ sessions, tasks: tasks as any, habits, challenges, today }), [sessions, tasks, habits, challenges, today]);

  // ── Moving one on ──
  const log = useCallback((id: string, amount: number, source: LedgerSource = 'manual') => {
    const all = challengesNow();
    const challenge = all.find(c => c.id === id);
    if (!challenge) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (amount > 0) useAppStore.getState().autoCheckIntentsForChallenge(id, getFormatDateStr());
    const now = Date.now();
    const next = Math.max(0, Math.min(challenge.target, challenge.current + amount));
    // What was really applied: at 0 or at the target it can be less than `amount`.
    const logged = logProgress(challenge, makeLedgerEntry(next - challenge.current, source));
    const earned: AchievementId[] = [];

    if (challenge.current < challenge.target && next >= challenge.target) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      if (source === 'manual') playSfx('success');
      const wasRisen = !!(challenge.wasResurrected || challenge.deadState === 'resurrected');
      changeOne(id, () => settleChallenge({ ...logged, wasResurrected: wasRisen || undefined }, now), true);
      setOpenId(prev => (prev === id ? null : prev));
      setWon({ ...challenge, current: next });
      if (!isUnlocked('first_blood', useAppStore.getState().achievements)) earned.push('first_blood', 'narrator_noticed');
      if (wasRisen) earned.push('risen');
      if (now - challenge.createdAt >= 90 * DAY_MS) earned.push('the_long_game');
      if (all.some(c => c.deadState === 'achieved' && c.achievedAt && now - c.achievedAt < 7 * DAY_MS)) earned.push('momentum');
    } else {
      if (source === 'manual') playSfx('tap');
      changeOne(id, () => settleChallenge(logged, now));
      if (new Date().getHours() < 4) earned.push('insomniac');
      if (consecutiveDaysEndingToday(logged.logDates ?? []) >= 7) earned.push('obsessive');
    }
    if (earned.length) earn(earned);
  }, [earn]);

  /** The + on a card. Taken back, neither the challenge nor today's plan remembers it. */
  const logFromCard = useCallback((c: Challenge) => {
    const planned = new Set(useAppStore.getState().intents.filter(i => !i.completed && i.sourceType === 'challenge' && i.sourceId === c.id).map(i => i.id));
    log(c.id, 1);
    const now = challengesNow().find(x => x.id === c.id);
    // The last one has its own ceremony.
    if (!now || now.deadState !== 'active' || now.current === c.current) return;
    const ticked = new Set(useAppStore.getState().intents.filter(i => i.completed && planned.has(i.id)).map(i => i.id));
    setOffer({
      message: tr('Logged: {count} {unit}', { count: ratio(now.current, now.target), unit: now.unit }),
      undo: () => {
        changeOne(c.id, takeOneBack);
        if (ticked.size) useAppStore.setState(s => ({ intents: s.intents.map(i => (ticked.has(i.id) ? { ...i, completed: false } : i)) }));
      },
    });
  }, [log]);

  // Going to the graveyard or the trash is not asked about: it can be taken back.
  const putAway = useCallback((id: string, to: 'buried' | 'trash') => {
    const was = challengesNow().find(c => c.id === id);
    if (!was) return;
    if (page.current) { setSinking(was); page.current.leave(); }
    const now = Date.now();
    changeOne(id, c => ({ ...c, deadState: to, ...(to === 'buried' ? { buriedAt: now } : { deletedAt: now }) }), true);
    setOffer({ message: to === 'buried' ? TO_GRAVEYARD : TO_TRASH, undo: () => changeOne(id, c => putBack(c, was), true) });
  }, []);
  const bury = useCallback((c: Challenge) => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    putAway(c.id, 'buried');
    const buried = challengesNow().filter(x => x.deadState === 'buried').length;
    const ids: AchievementId[] = [];
    if (buried === 1) ids.push('initiation');
    if (buried >= 3) ids.push('graveyard_grows');
    if (buried >= 5) ids.push('ghost');
    if (ids.length) earn(ids);
  }, [putAway, earn]);
  const comeBack = useCallback((id: string, deadline: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    changeOne(id, c => bringBack(c, deadline, Date.now()), true);
    earn(['second_chance', 'narrator_noticed']);
  }, [earn]);
  const restore = useCallback((id: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    changeOne(id, c => ({ ...c, deadState: 'active', deletedAt: undefined }), true);
    earn(['archaeologist']);
  }, [earn]);
  const saveLinks = useCallback((id: string, links: ChallengeLink[]) => changeOne(id, c => ({ ...c, links })), []);

  // Stable, so the memoized parts of the page rest while something is logged.
  const notes = useMemo(() => {
    const onOpen = (change: (c: Challenge) => Challenge) => { if (openId) changeOne(openId, change); };
    const entries = (change: (list: NoteEntry[]) => NoteEntry[]) => onOpen(c => ({ ...c, noteEntries: change(c.noteEntries || []) }));
    return {
      onToggleMilestone: (mid: string) => onOpen(c => ({ ...c, milestones: (c.milestones || []).map(m => (m.id === mid ? { ...m, completed: !m.completed } : m)) })),
      onAddNote: (text: string) => entries(list => [{ id: `n_${Date.now().toString(36)}`, text, createdAt: Date.now() }, ...list]),
      onEditNote: (id: string, text: string) => entries(list => list.map(e => (e.id === id ? { ...e, text } : e))),
      onRemoveNote: (id: string) => entries(list => list.filter(e => e.id !== id)),
    };
  }, [openId]);
  const pageClosed = useCallback(() => { setOpenId(null); setSinking(null); }, []);
  const openChallenge = useCallback((c: Challenge, place: Place | null) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSinking(null);
    setOpenedFrom(place);
    setOpenId(c.id);
  }, []);
  const holdChallenge = useCallback((c: Challenge) => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); setActionsFor(c); }, []);
  const linkHabits = useCallback((c: Challenge) => { markDotSeen(FEATURE_IDS.LINKED_HABITS); setLinking(c); }, [markDotSeen]);
  const openLedger = useCallback(() => setLedgerOpen(true), []);
  const openDossier = useCallback(() => setDossierOpen(true), []);
  const openTrash = useCallback(() => trashSheet.current?.present(), []);
  const seeWon = useCallback(() => { if (challengesNow().filter(c => c.deadState === 'achieved').length >= 5) earn(['witness']); }, [earn]);
  const actions = useMemo(() => ({
    onEdit: openEditor,
    onLinkHabits: linkedHabitsUnlocked ? linkHabits : undefined,
    onReopen: (c: Challenge) => {
      if (page.current) { setSinking(c); page.current.leave(); }
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      changeOne(c.id, x => ({ ...takeOneBack(x), deadState: 'active', achievedAt: undefined }), true);
    },
    onTrash: (c: Challenge) => putAway(c.id, 'trash'),
  }), [openEditor, linkedHabitsUnlocked, linkHabits, putAway]);

  const todayLabel = useMemo(() => {
    const d = dayToDate(today);
    if (calSystem !== 'shamsi') return withWeekday(WEEKDAYS[d.getDay()], gregorianDate(d));
    const [, month, day] = g2j(d.getFullYear(), d.getMonth() + 1, d.getDate());
    return withWeekday(WEEKDAYS[d.getDay()], monthDay(SHAMSI_MONTHS_SHORT[month - 1], day));
  }, [calSystem, today]);

  // Read from the store by id, so logging and notes show at once.
  const shown = openId ? sinking ?? challenges.find(c => c.id === openId) : undefined;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <BottomSheetModalProvider>
        <View style={{ flex: 1, backgroundColor: theme.bg, paddingTop: insets.top }}>
          <StatusBar barStyle={theme.isDark ? 'light-content' : 'dark-content'} />

          <View style={{ paddingHorizontal: 24, paddingTop: 30, paddingBottom: 15, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View>
              <Text style={{ fontSize: 36, fontWeight: '900', color: theme.textMain, letterSpacing: -1 }}>{tr('Challenges.')}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 3 }}>
                <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '700' }}>{todayLabel}</Text>
                <TouchableOpacity onPress={toggleCalendar} hitSlop={SLOP}>
                  <Text style={{ fontSize: 9, color: theme.textSub, opacity: 0.5, fontWeight: '900', letterSpacing: 0.5 }}>• {calSystem === 'shamsi' ? tr('SHAMSI') : tr('GREGORIAN')}</Text>
                </TouchableOpacity>
              </View>
            </View>
            {/* Creates one; held, it opens the ready-made ones. */}
            <TouchableOpacity onPress={addNew} onLongPress={openPresets} delayLongPress={350} hitSlop={SLOP} accessibilityRole="button" accessibilityLabel={tr('New challenge')}>
              <Feather name="plus-circle" size={22} color={theme.textMain} />
            </TouchableOpacity>
          </View>

          <ChallengeLists
            challenges={challenges} theme={theme} calSystem={calSystem} sweep={sweep}
            achievements={achievements.filter(a => a.unlockedAt).length}
            ledger={!ledger.shown ? null : !ledger.count ? tr('Tap to set a stake') : ledger.open ? tr('{ledgerUnsettled} to settle', { ledgerUnsettled: ledger.open }) : tr('All settled')}
            unsettled={ledger.open > 0}
            onOpen={openChallenge} onHold={holdChallenge} onLog={logFromCard}
            onLedger={openLedger} onAchievements={openDossier} onTrash={openTrash} onSeeWon={seeWon}
            onPresets={openPresets} onAdd={addNew}
            drafts={drafts} onStartDraft={startDraft} jump={startedTick}
          />

          {editor.opened > 0 ? (
            <ChallengeEditor
              key={editor.opened} visible={editor.visible} challenge={editor.challenge} theme={theme} calSystem={calSystem} bottom={insets.bottom}
              onClose={closeEditor} onPresets={presetsFromEditor} onLinkHabits={linkHabits} onTrash={actions.onTrash} onMade={madeOne}
            />
          ) : null}
          <PresetPickerSheet ref={presetsSheet} theme={theme} takenPresetIds={takenPresetIds} running={activePresets} limit={PRESET_LIMIT} onPick={startPreset} drafts={drafts} onStartDraft={startDraft} onOpenChange={setPresetsOpen} />
          <TrashSheet ref={trashSheet} theme={theme} onOpenChange={setTrashOpen} onClose={() => trashSheet.current?.dismiss()} onRestore={restore} onDelete={setErasing} onPurge={() => setPurging(true)} />

          {shown ? (
            <ChallengePage
              key={shown.id} page={page} from={openedFrom}
              challenge={shown} habits={habits} theme={theme} calSystem={calSystem} bottom={insets.bottom}
              onClosed={pageClosed} onProgress={(delta, source) => log(shown.id, delta, source)}
              {...notes} onBringBack={comeBack} onBury={bury} {...actions}
            />
          ) : null}
          <ChallengeActions challenge={actionsFor} theme={theme} bottom={insets.bottom} onClose={() => setActionsFor(null)} {...actions} />

          <HabitLinkModal visible={!!linking} challenge={linking} habits={habits} theme={theme} insets={insets} onSave={saveLinks} onClose={() => setLinking(null)} />
          <LedgerModal visible={ledgerOpen} theme={theme} insets={insets} onClose={() => setLedgerOpen(false)} />
          <AchievementsScreen visible={dossierOpen} achievements={achievements} theme={theme} onClose={() => setDossierOpen(false)} onTrigger={tell} />

          {won ? <CompletionCeremony visible challenge={won} theme={theme} onDone={() => setWon(null)} onAchievementQueue={earn} /> : null}
          {narration ? <Modal visible animationType="fade" transparent={false}><NarratorCeremony moment={narration} theme={theme} onDone={hush} /></Modal> : null}
          <SoftDeleteOverlay
            visible={!!erasing} title={erasing?.title || ''} subtitle={tr('This cannot be undone.\nThis challenge will not be remembered.')} confirmLabel={tr('ERASE IT.')} cancelLabel={tr('KEEP IT.')} theme={theme}
            onConfirm={() => { saveChallenges(challengesNow().filter(c => c.id !== erasing?.id), true); setErasing(null); }} onCancel={() => setErasing(null)}
          />
          <SoftDeleteOverlay
            visible={purging} title={tr('Purge all trash')} subtitle={tr('Every challenge in the trash will be erased.\nThis cannot be undone.')} confirmLabel={tr('PURGE ALL.')} cancelLabel={tr('KEEP THEM.')} theme={theme}
            onConfirm={() => { saveChallenges(challengesNow().filter(c => c.deadState !== 'trash'), true); setPurging(false); }} onCancel={() => setPurging(false)}
          />
          <UndoToast tab="challenges" theme={theme} bottom={16} />
        </View>
      </BottomSheetModalProvider>
    </GestureHandlerRootView>
  );
}
