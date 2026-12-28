/**
 * PresetPickerSheet: the curated challenges, as the cards they will become.
 *
 * One tap on a card starts it: the sheet closes and the challenge is on the Running list, where
 * the host offers to undo it. Two presets can run at the same time; with two running the cards
 * are locked and the line at the top says why. Challenges drafted from the person's own work
 * sit above the catalogue and do not count toward the two.
 *
 * Filtering: presets with an active or achieved challenge are hidden; buried and trashed ones
 * stay and can be taken again. Categories whose presets are all taken drop out of the strip.
 *
 * Gesture detail: the category strip is a gesture-handler ScrollView, which cooperates with the
 * sheet's vertical drag; a plain ScrollView or BottomSheetScrollView(horizontal) fights it.
 */

import React, { forwardRef, useMemo, useState } from 'react';
import { View, TouchableOpacity } from 'react-native';
import { Text } from '../../lib/typography';
import { ScrollView as GHScrollView } from 'react-native-gesture-handler';
import { BottomSheetModal, BottomSheetBackdrop, BottomSheetScrollView } from '@gorhom/bottom-sheet';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import { CHALLENGE_PRESETS, PRESET_CATEGORIES, PresetCategory, ChallengePreset } from '../../lib/challengePresets';
import type { Draft } from '../../lib/challengeDrafts';
import { DOT, num, ratio, tr } from '../../lib/i18n';
import { isRtl, textAlignFor } from '../../lib/rtl';
import { SHEET } from '../../lib/springs';
import { GlidePills } from '../motion/GlidePills';
import { EmptyState } from '../EmptyState';
import { Drafts } from './ChallengeDrafts';

type Theme = {
  bg: string;
  surface: string;
  border: string;
  textMain: string;
  textSub: string;
  isDark?: boolean;
};

type Props = {
  theme: Theme;
  takenPresetIds: Set<string>;
  /** Presets running now, and how many may run together. */
  running: number;
  limit: number;
  /** Starts the preset. */
  onPick: (preset: ChallengePreset) => void;
  /** Challenges drafted from the person's own work, and what starts one. */
  drafts: Draft[];
  onStartDraft: (d: Draft) => void;
  onOpenChange: (open: boolean) => void;
};

function hexToRgba(hex: string, a: number) {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${a})`;
}

const difficultyLabel = (d: ChallengePreset['difficulty']) => (d === 'light' ? tr('LIGHT') : d === 'moderate' ? tr('MODERATE') : tr('BRUTAL'));

/** A preset drawn as the challenge it becomes: the same tint, an empty bar, one button on the edge. */
function PresetCard({ preset, theme, locked, onPick }: { preset: ChallengePreset; theme: Theme; locked: boolean; onPick: (p: ChallengePreset) => void }) {
  const rtl = isRtl(preset.name);
  const days = preset.durationDays === 1 ? tr('1 day') : tr('{durationDays} days', { durationDays: preset.durationDays });
  return (
    <TouchableOpacity
      onPress={() => { if (locked) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning); else onPick(preset); }}
      activeOpacity={locked ? 1 : 0.85} accessibilityRole="button" accessibilityState={{ disabled: locked }}
      accessibilityLabel={`${preset.name}. ${preset.blurb}`}
      style={{ minHeight: 88, borderRadius: 16, backgroundColor: hexToRgba(preset.color, theme.isDark ? 0.1 : 0.08), flexDirection: 'row', alignItems: 'center', paddingVertical: 14, paddingLeft: 18, paddingRight: 14, gap: 12, marginBottom: 10, opacity: locked ? 0.4 : 1 }}
    >
      <View style={{ flex: 1 }}>
        <Text numberOfLines={2} style={{ color: theme.textMain, fontSize: 16, fontWeight: '800', letterSpacing: -0.2, textAlign: textAlignFor(rtl), writingDirection: rtl ? 'rtl' : 'ltr' }}>{preset.name}</Text>
        <Text numberOfLines={2} style={{ color: hexToRgba(theme.textMain, 0.7), fontSize: 12, fontWeight: '600', lineHeight: 17, marginTop: 4, textAlign: textAlignFor(rtl), writingDirection: rtl ? 'rtl' : 'ltr' }}>{preset.blurb}</Text>
        <Text numberOfLines={1} style={{ color: hexToRgba(theme.textMain, 0.55), fontSize: 11, fontWeight: '700', marginTop: 6 }}>
          {`${num(preset.target)} ${preset.unit}${DOT}${days}${DOT}`}
          <Text style={{ color: preset.difficulty === 'brutal' ? '#DC2626' : hexToRgba(theme.textMain, 0.55), fontSize: 10, fontWeight: '900', letterSpacing: 0.6 }}>{difficultyLabel(preset.difficulty)}</Text>
        </Text>
      </View>
      <View style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.isDark ? hexToRgba(theme.textMain, 0.1) : hexToRgba(theme.surface, 0.8) }}>
        <Feather name="plus" size={20} color={theme.textMain} />
      </View>
    </TouchableOpacity>
  );
}

export const PresetPickerSheet = forwardRef<BottomSheetModal, Props>(({ theme, takenPresetIds, running, limit, onPick, drafts, onStartDraft, onOpenChange }, ref) => {
  // Filter the master list once per render so chip-counts and visible cards always agree.
  const availablePresets = useMemo(() => CHALLENGE_PRESETS.filter(p => !takenPresetIds.has(p.id)), [takenPresetIds]);
  // Categories that still have at least one un-taken preset.
  const activeCategories = useMemo(
    () => PRESET_CATEGORIES.filter(cat => availablePresets.some(p => p.category === cat.id)),
    [availablePresets]
  );
  const [activeCat, setActiveCat] = useState<PresetCategory>('body');
  // If the last selected category drops out, fall back to the first available one.
  const effectiveCat = useMemo(
    () => (activeCategories.some(c => c.id === activeCat) ? activeCat : (activeCategories[0]?.id ?? 'body')),
    [activeCat, activeCategories]
  );
  const visiblePresets = useMemo(() => availablePresets.filter(p => p.category === effectiveCat), [availablePresets, effectiveCat]);
  const locked = running >= limit;

  const renderBackdrop = (props: any) => (
    <BottomSheetBackdrop {...props} disappearsOnIndex={-1} appearsOnIndex={0} opacity={0.6} />
  );

  return (
    <BottomSheetModal
      ref={ref}
      animationConfigs={SHEET}
      snapPoints={['92%']}
      backdropComponent={renderBackdrop}
      backgroundStyle={{ backgroundColor: theme.surface, borderRadius: 32 }}
      handleIndicatorStyle={{ backgroundColor: theme.border, width: 40, height: 5 }}
      onChange={index => onOpenChange(index >= 0)}
    >
      <View style={{ paddingHorizontal: 24, paddingTop: 8, paddingBottom: 6 }}>
        <Text style={{ fontSize: 28, fontWeight: '900', color: theme.textMain, letterSpacing: -1 }}>{tr('Presets.')}</Text>
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 24, paddingBottom: 12 }}>
        <Text numberOfLines={2} style={{ flex: 1, color: locked ? theme.textMain : theme.textSub, fontSize: 12.5, fontWeight: '700' }}>
          {locked ? tr('Two presets are going. Finish or drop one.') : tr('Presets running')}
        </Text>
        <Text style={{ color: theme.textSub, fontSize: 12.5, fontWeight: '700', marginStart: 12 }}>{ratio(running, limit)}</Text>
      </View>

      {availablePresets.length === 0 && !drafts.length ? (
        // Every preset has been taken or completed: the catalogue is supposed to thin out.
        <EmptyState scene="summit" title={tr('Catalogue cleared.')} body={tr('Every preset is either active or already won. Build a custom challenge from the + button.')} theme={theme as any} />
      ) : (
        <BottomSheetScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 60 }}>
          <Drafts
            drafts={drafts} theme={theme as any} first
            onStart={d => { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); onStartDraft(d); }}
          />
          {availablePresets.length ? (
            <>
              <View style={{ marginHorizontal: -20, height: 48, marginTop: drafts.length ? 6 : 0 }}>
                <GHScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, alignItems: 'center' }}>
                  <GlidePills
                    ids={activeCategories.map(c => c.id)} value={effectiveCat}
                    onPress={id => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setActiveCat(id); }}
                    style={{ gap: 8 }} chip={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 100, borderWidth: 1 }} off={{ borderColor: theme.border }} on={theme.textMain}
                  >
                    {(id, on) => <Text style={{ color: on ? theme.bg : theme.textMain, fontSize: 12, fontWeight: '800', letterSpacing: 0.3 }}>{activeCategories.find(c => c.id === id)?.label}</Text>}
                  </GlidePills>
                </GHScrollView>
              </View>
              {visiblePresets.map(preset => <PresetCard key={preset.id} preset={preset} theme={theme} locked={locked} onPick={onPick} />)}
            </>
          ) : null}
          <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '600', textAlign: 'center', marginTop: 14, opacity: 0.5, paddingHorizontal: 30, lineHeight: 17 }}>
            {tr('Won presets disappear from this list. Failed and removed ones return.')}
          </Text>
        </BottomSheetScrollView>
      )}
    </BottomSheetModal>
  );
});

PresetPickerSheet.displayName = 'PresetPickerSheet';
