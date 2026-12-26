/**
 * The profile and the settings, in one sheet: name, avatar color, how the account is doing, and below
 * them everything the app can be set to (components/Settings.tsx). It all works without an account; with
 * one it syncs like the rest (lib/sync). A color counts as soon as it is tapped, a name when its field or
 * the sheet is left or a setting is touched, so nothing typed is lost by pulling the sheet down.
 */
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { errorText, tr } from '../lib/i18n';
import { AVATAR_PALETTE } from '../lib/palette';
import { profileClosed, useProfileSheet, type ProfileMode } from '../lib/profileSheet';
import { dirIcon, inputAlignFor, inputIsRtl, persianSafeInputStyle } from '../lib/rtl';
import { NAME_LENGTH } from '../lib/sanitize';
import { supabase } from '../lib/supabase';
import { useSyncStatus } from '../lib/sync';
import { useSyncLine } from '../lib/sync/line';
import { getTheme } from '../lib/timelineTheme';
import { Text, TextInput } from '../lib/typography';
import { useAppStore } from '../store/useAppStore';
import { Avatar } from './Avatar';
import { Sheet, SheetScroll, type SheetHandle } from './motion/Sheet';
import { RestoreQuestion, SettingsRows, useBackup } from './Settings';

const COLOR_NAMES = [tr('Slate'), tr('Teal'), tr('Moss'), tr('Ochre'), tr('Clay'), tr('Rose'), tr('Plum'), tr('Graphite')];

export function ProfileHost() {
  const mode = useProfileSheet((s) => s.mode);
  return mode ? <ProfileSheet mode={mode} /> : null;
}

function ProfileSheet({ mode }: { mode: ProfileMode }) {
  const welcome = mode === 'welcome';
  const theme = getTheme(useAppStore((s) => s.themeMode));
  const insets = useSafeAreaInsets();
  const profile = useAppStore((s) => s.profile);
  const setProfile = useAppStore((s) => s.setProfile);
  const { user, otherOwner, state, refused } = useSyncStatus();
  const line = useSyncLine();
  const sheet = useRef<SheetHandle>(null);
  const backup = useBackup();
  const leavingNow = useProfileSheet((s) => s.leaving);
  useEffect(() => { if (leavingNow) sheet.current?.close(); }, [leavingNow]);

  const [typed, setTyped] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false); // signing out
  const [problem, setProblem] = useState<string | null>(null);
  // Google tells the name; it is only offered, until the person says yes.
  const name = typed ?? profile?.name ?? (welcome ? user?.name : undefined) ?? '';
  const color = profile?.color ?? AVATAR_PALETTE[0];

  // Forgotten once it is kept: a restored backup or another phone may bring a newer name.
  const keepTyped = () => { if (typed !== null) { setProfile({ name: typed }); setTyped(null); } };
  const save = () => { setProfile({ name }); sheet.current?.close(); };
  const later = () => { setTyped(null); sheet.current?.close(); };
  const toAccount = () => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); sheet.current?.close(); router.navigate('/account'); };
  const signOut = async () => {
    if (!supabase || leaving) return;
    setLeaving(true);
    setProblem(null);
    const { error } = await supabase.auth.signOut({ scope: 'local' }).catch((e) => ({ error: e }));
    setLeaving(false);
    if (error) setProblem(errorText(error, tr('That did not work.')));
  };

  const label = { color: theme.textSub, fontSize: 10, fontWeight: '900' as const, letterSpacing: 1.5 };
  const statusIcon = !user ? 'user' : otherOwner || state === 'failed' || refused ? 'alert-circle' : state === 'offline' ? 'cloud-off' : state === 'syncing' ? 'refresh-cw' : 'cloud';
  const face = <Avatar name={name || user?.email} color={name || user || profile?.color ? color : undefined} size={64} theme={theme} />;

  return (
    <Sheet
      ref={sheet} visible onClose={() => { keepTyped(); profileClosed(); }} theme={theme} dim={0.65} avoidKeyboard gripGap={20}
      onBack={backup.pending ? backup.cancel : undefined} over={<RestoreQuestion backup={backup} theme={theme} />}
      style={{ paddingHorizontal: 24, paddingBottom: Math.max(insets.bottom, 16) + 12, maxHeight: '92%' }}
      header={(
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, marginBottom: 24 }}>
          {face}
          <View style={{ flex: 1 }}>
            <Text numberOfLines={welcome ? 2 : 1} style={{ color: theme.textMain, fontSize: 20, fontWeight: '900', textAlign: 'left' }}>{welcome ? tr('What should we call you?') : name.trim() || tr('No name yet')}</Text>
            {/* An address runs left to right in Persian too. Both lines stay beside the avatar ('left' is the start). */}
            <Text numberOfLines={welcome ? 2 : 1} style={{ color: theme.textSub, fontSize: 13, fontWeight: '500', marginTop: 3, textAlign: 'left' }}>{welcome ? tr('It shows on your profile. You can change it any time.') : user ? `\u2066${user.email}\u2069` : tr('Not signed in')}</Text>
          </View>
        </View>
      )}
    >
      <SheetScroll showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <Text style={[label, { marginBottom: 8 }]}>{tr('NAME')}</Text>
        <TextInput
          value={name} onChangeText={setTyped} onEndEditing={welcome ? undefined : keepTyped} onSubmitEditing={welcome && name.trim() ? save : undefined}
          maxLength={NAME_LENGTH} returnKeyType="done" autoCapitalize="words" autoCorrect={false} autoComplete="name" textContentType="name"
          accessibilityLabel={tr('NAME')}
          style={[persianSafeInputStyle, { backgroundColor: theme.bg, color: theme.textMain, borderWidth: 1, borderColor: theme.border, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 13, fontSize: 16, fontWeight: '600', marginBottom: 22, textAlign: inputAlignFor(inputIsRtl(name)), writingDirection: inputIsRtl(name) ? 'rtl' : 'ltr' }]}
        />

        <Text style={[label, { marginBottom: 4 }]}>{tr('COLOR')}</Text>
        <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', marginBottom: 18 }}>
          {AVATAR_PALETTE.map((c, i) => (
            <Pressable
              key={c} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setProfile({ color: c }); }}
              accessibilityRole="radio" accessibilityLabel={COLOR_NAMES[i]} accessibilityState={{ checked: c === color }}
              style={{ flex: 1, height: 46, alignItems: 'center', justifyContent: 'center' }}
            >
              <View style={{ width: 34, height: 34, borderRadius: 17, borderWidth: 2, borderColor: c === color ? theme.textMain : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: c }} />
              </View>
            </Pressable>
          ))}
        </View>

        {supabase && !welcome ? (
          <>
            <Text style={[label, { marginBottom: 8 }]}>{tr('ACCOUNT')}</Text>
            <View style={{ backgroundColor: theme.bg, borderRadius: 14, marginBottom: 16 }}>
              <TouchableOpacity onPress={toAccount} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 16 }}>
                <Feather name={statusIcon} size={16} color={statusIcon === 'alert-circle' ? theme.danger : theme.textMain} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: theme.textMain, fontWeight: '700', fontSize: 14 }}>{user ? line : tr('Sign in or create an account')}</Text>
                  {user ? null : <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '500', marginTop: 2 }}>{tr('Keeps your data in your account and brings it to a new phone.')}</Text>}
                </View>
                <Feather name={dirIcon('chevron-right')} size={16} color={theme.textSub} />
              </TouchableOpacity>
              {user ? (
                <TouchableOpacity onPress={signOut} disabled={leaving} accessibilityRole="button" accessibilityState={{ busy: leaving }} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 16, borderTopWidth: 1, borderTopColor: theme.border }}>
                  {leaving ? <ActivityIndicator size={16} color={theme.textMain} /> : <Feather name="log-out" size={16} color={theme.textMain} />}
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: theme.textMain, fontWeight: '700', fontSize: 14 }}>{tr('Sign out')}</Text>
                    <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '500', marginTop: 2 }}>{tr('Signing out leaves everything on this phone.')}</Text>
                  </View>
                </TouchableOpacity>
              ) : null}
            </View>
            {problem ? <Text accessibilityLiveRegion="polite" style={{ color: theme.danger, fontSize: 12, fontWeight: '700', marginBottom: 12, paddingHorizontal: 4 }}>{problem}</Text> : null}
          </>
        ) : null}

        {welcome ? null : (
          <View onTouchStart={keepTyped}>
            <Text accessibilityRole="header" style={{ color: theme.textMain, fontSize: 20, fontWeight: '900', borderTopWidth: 1, borderTopColor: theme.border, marginTop: 8, paddingTop: 24, marginBottom: 20 }}>{tr('Settings')}</Text>
            <SettingsRows theme={theme} backup={backup} />
          </View>
        )}
      </SheetScroll>

      <TouchableOpacity
        onPress={welcome ? save : () => sheet.current?.close()} disabled={welcome && !name.trim()} accessibilityRole="button"
        style={{ backgroundColor: theme.textMain, borderRadius: 14, padding: 16, alignItems: 'center', marginTop: 4, opacity: welcome && !name.trim() ? 0.45 : 1 }}
      >
        <Text style={{ color: theme.bg, fontWeight: '900', fontSize: 15 }}>{welcome ? tr('Save') : tr('Close')}</Text>
      </TouchableOpacity>
      {welcome ? (
        <TouchableOpacity onPress={later} hitSlop={8} accessibilityRole="button" style={{ paddingTop: 16, paddingBottom: 4, alignItems: 'center' }}>
          <Text style={{ color: theme.textSub, fontWeight: '700', fontSize: 14 }}>{tr('Later')}</Text>
        </TouchableOpacity>
      ) : null}
    </Sheet>
  );
}
