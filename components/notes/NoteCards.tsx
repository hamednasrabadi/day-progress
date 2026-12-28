/** A note and a sealed letter as they stand in the list: a tap opens, a swipe archives or throws away. */
import React, { useMemo } from 'react';
import { Animated as RNAnimated, TouchableOpacity, View } from 'react-native';
import { Swipeable } from 'react-native-gesture-handler';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import { getUnlockMoment, isStillSealed } from '../../lib/capsule';
import { tr } from '../../lib/i18n';
import { PHYSICAL_LEFT, PHYSICAL_RIGHT } from '../../lib/rtl';
import { Text } from '../../lib/typography';
import { useMinute } from '../../lib/useMinute';
import type { CalendarSystem, Note, NoteStatus } from '../../store/useAppStore';
import { NoteCardFace } from './NoteCardFace';
import { artAccent, hexToRgba, type Theme } from './shared';

type CardProps = {
  note: Note; theme: Theme;
  onStatusChange: (id: string, status: NoteStatus) => void;
  onDeleteForever: (id: string) => void;
};

// eslint-disable-next-line react/display-name -- Swipeable render callback, not a component
const makeLeftActions = (theme: Theme, status: NoteStatus) => (p: any, d: RNAnimated.AnimatedInterpolation<any>) => {
  const action = status === "active" ? "archive" : "corner-up-left";
  const scale = d.interpolate({ inputRange: [0, 100], outputRange: [0.5, 1], extrapolate: "clamp" });
  return (
    <View style={{ justifyContent: "center", width: "100%", borderRadius: 16, backgroundColor: theme.textMain, paddingHorizontal: 24, alignItems: PHYSICAL_LEFT, marginBottom: 12 }}>
      <RNAnimated.View style={{ transform: [{ scale }] }}><Feather name={action} size={24} color={theme.bg} /></RNAnimated.View>
    </View>
  );
};

// eslint-disable-next-line react/display-name -- Swipeable render callback, not a component
const makeRightActions = (theme: Theme, status: NoteStatus) => (p: any, d: RNAnimated.AnimatedInterpolation<any>) => {
  const isTrash = status === "trash";
  const scale = d.interpolate({ inputRange: [-100, 0], outputRange: [1, 0.5], extrapolate: "clamp" });
  return (
    <View style={{ justifyContent: "center", width: "100%", borderRadius: 16, backgroundColor: theme.danger, paddingHorizontal: 24, alignItems: PHYSICAL_RIGHT, marginBottom: 12 }}>
      <RNAnimated.View style={{ transform: [{ scale }] }}><Feather name={isTrash ? "x-circle" : "trash-2"} size={24} color="#FFF" /></RNAnimated.View>
    </View>
  );
};

export const CapsuleCard = React.memo(function CapsuleCard({ note, theme, onOpenCapsule, onStatusChange, onDeleteForever }: CardProps & { onOpenCapsule: (note: Note) => void }) {
  const renderLeft = useMemo(() => makeLeftActions(theme, note.status), [theme, note.status]);
  const renderRight = useMemo(() => makeRightActions(theme, note.status), [theme, note.status]);

  // Two unlock modes:
  //   1. Date-locked  — capsule has unlockDate, opens when clock passes it.
  //   2. Event-locked — capsule has unlockOnChallengeId, stays sealed until the
  //      Challenges tab flips isSealed=false + stamps unlockDate on completion.
  // Once unlocked (either mode), unlockDate is in the past and isSealed is false.
  const eventLocked = !!note.unlockOnChallengeId && !note.unlockDate && !note.unlockDateStr;
  const unlockMoment = getUnlockMoment(note);
  const now = useMinute();
  const isLocked = isStillSealed(note, now);
  const isReady = !isLocked && note.status === 'active';
  const daysLeft = Math.ceil((unlockMoment - now) / 86400000);

  // Progress Bar Logic — only meaningful for date-locked capsules.
  const totalDuration = unlockMoment - note.createdAt;
  const passedDuration = now - note.createdAt;
  const progressPercent = totalDuration > 0 ? Math.max(0, Math.min(1, passedDuration / totalDuration)) * 100 : 0;

  const bgColor = isReady ? artAccent : isLocked ? theme.surface : theme.bg;
  const titleColor = isReady ? '#FFFFFF' : theme.textMain;
  const subColor = isReady ? 'rgba(255,255,255,0.7)' : theme.textSub;
  const displayTitle = tr('Anonymous Memory');
  // Event-locked capsules show a dedicated subtitle instead of a date countdown
  // since there's no clock to count toward — only the challenge. Date-locked:
  // when daysLeft hits 0 we're past the calendar boundary but possibly still
  // locked (unlockDate is at midnight, the user could be reading at 11pm the
  // night before — getDaysUntil rounds up so it shows "1 day" until midnight,
  // then drops to 0 once unlockDate is in the past). Showing "0 days remaining"
  // when the card is still locked reads as a bug; "Unlocks today" tells the
  // user the lock is hours-from-now, not days.
  const subtitleText = isReady
    ? tr('Ready for extraction')
    : eventLocked
      ? tr('Awaiting completion')
      : daysLeft <= 0
        ? tr('Unlocks today')
        : daysLeft === 1
          ? tr('1 day remaining')
          : tr('{daysLeft} days remaining', { daysLeft });

  return (
    <View style={{ marginBottom: 12 }}>
      <Swipeable activeOffsetX={[-40, 40]} renderLeftActions={renderLeft} renderRightActions={renderRight} onSwipeableOpen={(dir) => {
        if (dir === "left") onStatusChange(note.id, note.status === "active" ? "archived" : "active");
        else if (dir === "right") { if (note.status === "trash") onDeleteForever(note.id); else onStatusChange(note.id, "trash"); }
      }}>
        <TouchableOpacity activeOpacity={isLocked ? 0.9 : 0.7} onPress={() => {
            if (isStillSealed(note)) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
            else onOpenCapsule(note);
        }} style={{ backgroundColor: bgColor, borderRadius: 32, borderWidth: isLocked ? 1 : 0, borderColor: theme.border, paddingVertical: 24, paddingHorizontal: 20 }}>
          
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View style={{ flex: 1, paddingRight: 16 }}>
              <Text style={{ color: titleColor, fontSize: 20, fontWeight: '900', letterSpacing: -0.5, marginBottom: 4 }} numberOfLines={1}>
                {isLocked ? tr('Sealed Object') : displayTitle}
              </Text>
              <Text style={{ color: subColor, fontSize: 14, fontWeight: '700' }}>
                  {subtitleText}
              </Text>
            </View>
            <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: isReady ? 'rgba(255,255,255,0.2)' : theme.bg, justifyContent: 'center', alignItems: 'center' }}>
              <Feather name={isReady ? 'zap' : 'lock'} size={20} color={isReady ? '#FFF' : theme.textMain} />
            </View>
          </View>
          
          {/* Progress Bar for date-locked State only — event-locked capsules
              have no time arc, so we render a quiet hairline instead. */}
          {isLocked && !eventLocked && (
            <View style={{ height: 4, backgroundColor: theme.bg, borderRadius: 2, marginTop: 20, overflow: 'hidden' }}>
              <View style={{ width: `${progressPercent}%`, height: '100%', backgroundColor: theme.textSub, borderRadius: 2 }} />
            </View>
          )}
          {isLocked && eventLocked && (
            <View style={{ height: 1, backgroundColor: theme.border, marginTop: 20 }} />
          )}

        </TouchableOpacity>
      </Swipeable>
    </View>
  );
});

const HighlightText = ({ text, highlight, style, theme }: { text: string; highlight: string; style: any; theme: Theme }) => {
  if (!highlight || highlight.length < 2) return <Text style={style}>{text}</Text>;
  const parts = text.split(new RegExp(`(${highlight.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi'));
  return (
    <Text style={style}>
      {parts.map((part, i) =>
        part.toLowerCase() === highlight.toLowerCase()
          ? <Text key={i} style={{ backgroundColor: hexToRgba(artAccent, 0.3), color: theme.textMain, borderRadius: 2 }}>{part}</Text>
          : part
      )}
    </Text>
  );
};

export const NoteCard = React.memo(function NoteCard({ note, theme, calSystem, onOpen, onStatusChange, onPin, onDeleteForever, searchQuery, pageCount, hit }: CardProps & {
  calSystem: CalendarSystem; onOpen: (note: Note) => void; onPin: (id: string) => void; searchQuery: string; pageCount: number;
  /** The page of this note where the search found its words. */
  hit?: Note;
}) {
  const renderLeft = useMemo(() => makeLeftActions(theme, note.status), [theme, note.status]);
  const renderRight = useMemo(() => makeRightActions(theme, note.status), [theme, note.status]);

  return (
    <View style={{ marginBottom: 12 }}>
      <Swipeable activeOffsetX={[-40, 40]} renderLeftActions={renderLeft} renderRightActions={renderRight} onSwipeableOpen={(dir) => {
        if (dir === "left") onStatusChange(note.id, note.status === "active" ? "archived" : "active");
        else if (dir === "right") { if (note.status === "trash") onDeleteForever(note.id); else onStatusChange(note.id, "trash"); }
      }}>
        <TouchableOpacity activeOpacity={0.7} onPress={() => onOpen(hit ?? note)} onLongPress={() => onPin(note.id)} delayLongPress={400}>
          <NoteCardFace note={note} hit={hit} pageCount={pageCount} theme={theme} calSystem={calSystem}
            mark={searchQuery ? (text, style) => <HighlightText text={text} highlight={searchQuery} theme={theme} style={style} /> : undefined} />
        </TouchableOpacity>
      </Swipeable>
    </View>
  );
}, (prev, next) => {
  return (
    prev.note.id === next.note.id &&
    prev.note.content === next.note.content &&
    prev.note.title === next.note.title &&
    prev.note.updatedAt === next.note.updatedAt &&
    prev.note.color === next.note.color &&
    prev.note.isPinned === next.note.isPinned &&
    prev.note.isLocked === next.note.isLocked &&
    prev.note.group === next.note.group &&
    prev.note.status === next.note.status &&
    prev.note.imageUris === next.note.imageUris &&
    prev.note.audio === next.note.audio &&
    prev.note.videos === next.note.videos &&
    prev.pageCount === next.pageCount &&
    prev.hit === next.hit &&
    prev.theme === next.theme &&
    prev.calSystem === next.calSystem &&
    prev.searchQuery === next.searchQuery
  );
});
