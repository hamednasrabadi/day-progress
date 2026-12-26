/**
 * The profile and the settings, in one sheet: the name, the account (components/Account.tsx) and everything the
 * app can be set to (components/Settings.tsx). It all works without an account; with one it syncs like the rest
 * (lib/sync). Signing in with a code takes the sheet over for two short steps, then gives it back.
 * A name counts when its field or the sheet is left or anything else is touched, so nothing typed is lost.
 */
import React, { useEffect, useRef, useState } from 'react';
import { TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { tr } from '../lib/i18n';
import { profileClosed, useProfileSheet, type ProfileMode } from '../lib/profileSheet';
import { inputAlignFor, inputIsRtl, persianSafeInputStyle } from '../lib/rtl';
import { NAME_LENGTH } from '../lib/sanitize';
import { useSyncStatus } from '../lib/sync';
import { getTheme } from '../lib/timelineTheme';
import { Text, TextInput } from '../lib/typography';
import { useAppStore } from '../store/useAppStore';
import { AccountCard, CodeStep, EmailStep, StepHeader, useAccount } from './Account';
import { Avatar } from './Avatar';
import { Sheet, SheetScroll, type SheetHandle } from './motion/Sheet';
import { GroupLabel } from './SettingRows';
import { RestoreQuestion, SettingsRows, useBackup } from './Settings';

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
  const user = useSyncStatus((s) => s.user);
  const sheet = useRef<SheetHandle>(null);
  const backup = useBackup();
  const account = useAccount();
  const step = welcome ? 'home' : account.step;
  const leavingNow = useProfileSheet((s) => s.leaving);
  useEffect(() => { if (leavingNow) sheet.current?.close(); }, [leavingNow]);

  const [typed, setTyped] = useState<string | null>(null);
  // Google tells the name; it is only offered, until the person says yes.
  const name = typed ?? profile?.name ?? (welcome ? user?.name : undefined) ?? '';

  // Forgotten once it is kept: a restored backup or another phone may bring a newer name.
  const keepTyped = () => { if (typed !== null) { setProfile({ name: typed }); setTyped(null); } };
  const save = () => { setProfile({ name }); sheet.current?.close(); };
  const later = () => { setTyped(null); sheet.current?.close(); };

  return (
    <Sheet
      ref={sheet} visible onClose={() => { keepTyped(); profileClosed(); }} theme={theme} dim={0.65} avoidKeyboard gripGap={20}
      onBack={backup.pending ? backup.cancel : step !== 'home' ? account.back : undefined} over={<RestoreQuestion backup={backup} theme={theme} />}
      style={{ paddingHorizontal: 24, paddingBottom: Math.max(insets.bottom, 16) + 12, maxHeight: '92%' }}
      header={step !== 'home' ? <StepHeader account={account} theme={theme} /> : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 20 }}>
          <Avatar name={name || user?.email} size={56} theme={theme} />
          <View style={{ flex: 1 }}>
            <Text numberOfLines={welcome ? 2 : 1} style={{ color: theme.textMain, fontSize: 20, fontWeight: '900', textAlign: 'left' }}>{welcome ? tr('What should we call you?') : name.trim() || tr('No name yet')}</Text>
            {/* An address runs left to right in Persian too. Both lines stay beside the avatar ('left' is the start). */}
            <Text numberOfLines={welcome ? 2 : 1} style={{ color: theme.textSub, fontSize: 13, fontWeight: '500', marginTop: 3, textAlign: 'left' }}>{welcome ? tr('It shows on your profile. You can change it any time.') : user ? `\u2066${user.email}\u2069` : tr('Not signed in')}</Text>
          </View>
        </View>
      )}
    >
      <SheetScroll showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {step === 'email' ? <EmailStep account={account} theme={theme} /> : step === 'code' ? <CodeStep account={account} theme={theme} /> : (
          <>
            <GroupLabel theme={theme}>{tr('NAME')}</GroupLabel>
            <TextInput
              value={name} onChangeText={setTyped} onEndEditing={welcome ? undefined : keepTyped} onSubmitEditing={welcome && name.trim() ? save : undefined}
              maxLength={NAME_LENGTH} returnKeyType="done" autoCapitalize="words" autoCorrect={false} autoComplete="name" textContentType="name"
              accessibilityLabel={tr('NAME')}
              style={[persianSafeInputStyle, { backgroundColor: theme.bg, color: theme.textMain, borderWidth: 1, borderColor: theme.border, borderRadius: 14, paddingHorizontal: 16, paddingVertical: 14, fontSize: 16, fontWeight: '600', marginBottom: 24, textAlign: inputAlignFor(inputIsRtl(name)), writingDirection: inputIsRtl(name) ? 'rtl' : 'ltr' }]}
            />
            {welcome ? null : (
              <View onTouchStart={keepTyped}>
                <AccountCard account={account} theme={theme} />
                <SettingsRows theme={theme} exportAll={backup.exportAll} pick={backup.pick} note={backup.note} />
              </View>
            )}
          </>
        )}
      </SheetScroll>

      {step !== 'home' ? null : (
        <TouchableOpacity
          onPress={welcome ? save : () => sheet.current?.close()} disabled={welcome && !name.trim()} accessibilityRole="button"
          style={{ backgroundColor: theme.textMain, borderRadius: 14, padding: 16, alignItems: 'center', marginTop: 4, opacity: welcome && !name.trim() ? 0.45 : 1 }}
        >
          <Text style={{ color: theme.bg, fontWeight: '900', fontSize: 15 }}>{welcome ? tr('Save') : tr('Close')}</Text>
        </TouchableOpacity>
      )}
      {welcome ? (
        <TouchableOpacity onPress={later} hitSlop={8} accessibilityRole="button" style={{ paddingTop: 16, paddingBottom: 4, alignItems: 'center' }}>
          <Text style={{ color: theme.textSub, fontWeight: '700', fontSize: 14 }}>{tr('Later')}</Text>
        </TouchableOpacity>
      ) : null}
    </Sheet>
  );
}
