/**
 * Account: sign in with Google or with a code sent by email, and how the sync is doing. Both lead to
 * the same account when the address is the same. Opened from the profile sheet, and by a link in an account email
 * (dayprogress://account?code=…): Supabase sends one until docs/email-sign-in.md is done.
 */
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, View, type TextInputProps } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GoogleMark } from '../components/GoogleMark';
import { GOOGLE_NOT_SET_UP, hasGoogleSignIn, signInWithGoogle } from '../lib/googleSignIn';
import { ACCOUNT_LINK, supabase } from '../lib/supabase';
import { addThisPhonesData, syncNow, useSyncStatus } from '../lib/sync';
import { useSyncLine } from '../lib/sync/line';
import { errorText, toLatinDigits, tr } from '../lib/i18n';
import { dirIcon } from '../lib/rtl';
import { getTheme, type Theme } from '../lib/timelineTheme';
import { Text, TextInput } from '../lib/typography';
import { useAppStore } from '../store/useAppStore';

type Step = 'signIn' | 'code';
const CODE_LENGTH = 6;
const RESEND_MS = 60000; // Supabase sends one address nothing sooner
const WRONG_CODE = 'wrong_code';

function problemText(error: { code?: string; name?: string; message?: string }): string {
  switch (error.code) {
    case WRONG_CODE: return tr('The code is not right, or it has expired. Check it, or ask for a new one.');
    case 'validation_failed': case 'email_address_invalid': return tr('Check the email address.');
    case 'email_address_not_authorized': return tr('Accounts are not open for this email yet.');
    case 'over_email_send_rate_limit': case 'over_request_rate_limit': return tr('Too many tries. Wait a while, then try again.');
    case 'otp_expired': case 'flow_state_expired': case 'flow_state_not_found': return tr('This link has expired or was already used.');
    // Google's own codes: 10 is a build it does not know (package name or SHA-1), 7 is no connection.
    case GOOGLE_NOT_SET_UP: case '10': return tr('Google sign-in is not set up for this version of the app yet. Use your email for now.');
    case 'PLAY_SERVICES_NOT_AVAILABLE': return tr('Google sign-in needs an up-to-date Google Play services on this phone. You can use your email instead.');
    case '7': return tr('No connection. Try again when you are online.');
    case 'bad_code_verifier': case 'pkce_code_verifier_not_found': return tr('This link was asked for on another phone. Ask for a code here.');
  }
  if (error.name === 'AuthRetryableFetchError' || /network|fetch|abort/i.test(error.message ?? '')) return tr('No connection. Try again when you are online.');
  return errorText(error, tr('That did not work.'));
}

function Field({ label, theme, ...input }: TextInputProps & { label: string; theme: Theme }) {
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '700', marginBottom: 6 }}>{label}</Text>
      {/* Addresses and passwords run left to right in Persian too. */}
      <TextInput
        {...input}
        accessibilityLabel={label}
        autoCapitalize="none"
        autoCorrect={false}
        style={{ backgroundColor: theme.surface, color: theme.textMain, borderWidth: 1, borderColor: theme.border, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 13, fontSize: 16, textAlign: 'left', writingDirection: 'ltr' }}
      />
    </View>
  );
}

function Button({ label, onPress, theme, busy, disabled, quiet, icon }: { label: string; onPress: () => void; theme: Theme; busy?: boolean; disabled?: boolean; quiet?: boolean; icon?: React.ReactNode }) {
  return (
    <Pressable
      onPress={onPress} disabled={busy || disabled} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ busy, disabled: busy || disabled }}
      style={({ pressed }) => ({ minHeight: 50, borderRadius: 14, flexDirection: 'row', gap: 12, alignItems: 'center', justifyContent: 'center', marginTop: 8, backgroundColor: quiet ? 'transparent' : theme.textMain, borderWidth: quiet ? 1 : 0, borderColor: theme.border, opacity: disabled && !busy ? 0.45 : pressed ? 0.7 : 1 })}
    >
      {busy ? <ActivityIndicator color={quiet ? theme.textMain : theme.bg} /> : (
        <>
          {icon}
          <Text style={{ color: quiet ? theme.textMain : theme.bg, fontWeight: '800', fontSize: 15 }}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

export default function AccountScreen() {
  const theme = getTheme(useAppStore((s) => s.themeMode));
  const insets = useSafeAreaInsets();
  const { user, otherOwner, state } = useSyncStatus();
  const line = useSyncLine();
  const link = useLocalSearchParams<{ code?: string; error_code?: string }>();

  const [step, setStep] = useState<Step>('signIn');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sentAt, setSentAt] = useState(0);
  const [now, setNow] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [viaGoogle, setViaGoogle] = useState(false); // the last request, so its spinner and problem show at its button

  /** Runs one request; what it returns or throws is shown as a problem. */
  const run = async (request: () => Promise<{ error: any } | void>, google = false) => {
    if (busy) return false;
    setBusy(true);
    setViaGoogle(google);
    setProblem(null);
    let error: any = null;
    try { error = (await request())?.error; } catch (e) { error = e; }
    setBusy(false);
    if (error) setProblem(problemText(error));
    return !error;
  };
  const go = (next: Step) => { setProblem(null); setCode(''); setStep(next); };

  const wait = Math.max(0, Math.ceil((sentAt + RESEND_MS - now) / 1000));
  useEffect(() => {
    if (step !== 'code' || !wait) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [step, wait]);

  // A link from an email: good for one use, so it is taken out of the address right away.
  const used = useRef<string | undefined>(undefined);
  useEffect(() => {
    const { code, error_code } = link;
    if (!supabase || (!code && !error_code) || used.current === (code ?? error_code)) return;
    used.current = code ?? error_code;
    router.setParams({ code: undefined, error_code: undefined });
    if (!code) { setProblem(problemText({ code: error_code })); return; }
    void run(async () => {
      const { error } = await supabase!.auth.exchangeCodeForSession(code);
      if (!error) setStep('signIn');
      return { error };
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps -- once per link; `run` is new on every render
  }, [link.code, link.error_code]);

  if (!supabase) return <Redirect href="/" />;
  const { auth } = supabase;
  const address = email.trim();

  const google = () => run(signInWithGoogle, true);
  // Without an account for this address, Supabase makes one.
  const sendCode = async () => {
    if (!await run(() => auth.signInWithOtp({ email: address, options: { emailRedirectTo: ACCOUNT_LINK } }))) return;
    setSentAt(Date.now());
    setNow(Date.now());
    go('code');
  };
  const checkCode = async (token: string) => {
    const done = await run(async () => {
      const { error } = await auth.verifyOtp({ email: address, token, type: 'email' });
      return { error: error?.code === 'otp_expired' ? { code: WRONG_CODE } : error };
    });
    if (done) go('signIn'); else setCode('');
  };
  const typeCode = (text: string) => {
    const digits = toLatinDigits(text).replace(/\D/g, '').slice(0, CODE_LENGTH);
    setCode(digits);
    if (digits.length === CODE_LENGTH && digits !== code) void checkCode(digits);
  };
  const signOut = async () => { if (await run(() => auth.signOut({ scope: 'local' }))) go('signIn'); };

  const title = { color: theme.textMain, fontSize: 24, fontWeight: '900' as const, marginBottom: 8 };
  const body = { color: theme.textSub, fontSize: 14, fontWeight: '500' as const, lineHeight: 22, marginBottom: 20 };
  const problemLine = problem ? <Text accessibilityLiveRegion="polite" style={{ color: theme.danger, fontSize: 13, fontWeight: '700', lineHeight: 20, marginTop: 4, marginBottom: 4 }}>{problem}</Text> : null;
  const emailField = <Field label={tr('Email')} theme={theme} value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" textContentType="username" returnKeyType="send" onSubmitEditing={() => { if (address) void sendCode(); }} />;
  const textLink = (label: string, onPress: () => void) => (
    <Pressable onPress={onPress} disabled={busy} hitSlop={8} accessibilityRole="button" style={{ paddingVertical: 12, alignItems: 'center' }}>
      <Text style={{ color: theme.textMain, fontSize: 14, fontWeight: '700' }}>{label}</Text>
    </Pressable>
  );

  const screen = () => {
    if (user === undefined) return <ActivityIndicator color={theme.textSub} style={{ marginTop: 60 }} />;
    if (user && otherOwner) return (
      <>
        <Text style={title}>{tr('This phone was used with another account')}</Text>
        <Text style={body}>{tr('What is on this phone was synced with a different account. If you go on, all of it is added to {email} as well.', { email: `\u2066${user.email}\u2069` })}</Text>
        {problemLine}
        <Button label={tr('Add it to this account')} theme={theme} onPress={addThisPhonesData} />
        <Button label={tr('Sign out')} theme={theme} quiet busy={busy} onPress={signOut} />
      </>
    );
    if (user) return (
      <>
        <Text style={[title, { fontSize: 19 }]}>{user.email}</Text>
        <Text style={body}>{line}</Text>
        <View style={{ backgroundColor: theme.surface, borderRadius: 14, borderWidth: 1, borderColor: theme.border, padding: 16, marginBottom: 12 }}>
          <Text style={{ color: theme.textMain, fontSize: 14, fontWeight: '800', marginBottom: 4 }}>{tr('In your account')}</Text>
          <Text style={{ color: theme.textSub, fontSize: 13, fontWeight: '500', lineHeight: 20, marginBottom: 14 }}>{tr('Tasks and folders, habits, the plan for the day, the Pact, notes, diary, weekly reviews, challenges, deep work, achievements, the ledger and settings.')}</Text>
          <Text style={{ color: theme.textMain, fontSize: 14, fontWeight: '800', marginBottom: 4 }}>{tr('Only on this phone')}</Text>
          <Text style={{ color: theme.textSub, fontSize: 13, fontWeight: '500', lineHeight: 20 }}>{tr('Photos, voice memos, videos and old versions of notes. A backup file has them.')}</Text>
        </View>
        {problemLine}
        <Button label={tr('Sync now')} theme={theme} busy={state === 'syncing'} onPress={syncNow} />
        <Button label={tr('Sign out')} theme={theme} quiet busy={busy} onPress={signOut} />
        <Text style={[body, { fontSize: 12, textAlign: 'center', marginTop: 12 }]}>{tr('Signing out leaves everything on this phone.')}</Text>
      </>
    );
    if (step === 'code') return (
      <>
        <Text style={title}>{tr('Enter the code')}</Text>
        <Text style={body}>{tr('We sent an email to {email}. Type the 6-digit code from it here. It can take a few minutes, and it may be in the spam folder.', { email: `\u2066${address}\u2069` })}</Text>
        <Field label={tr('Code')} theme={theme} value={code} onChangeText={typeCode} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" autoFocus editable={!busy} />
        {problemLine}
        <Button label={tr('Sign in')} theme={theme} busy={busy} disabled={code.length < CODE_LENGTH} onPress={() => checkCode(code)} />
        {wait
          ? <Text style={{ color: theme.textSub, fontSize: 14, fontWeight: '600', textAlign: 'center', paddingVertical: 12 }}>{tr('A new code in {n} seconds', { n: wait })}</Text>
          : textLink(tr('Send a new code'), sendCode)}
        {textLink(tr('Use another email'), () => go('signIn'))}
        <Text style={[body, { fontSize: 12, textAlign: 'center', marginTop: 8 }]}>{tr('If the email has a link and no code, open the link on this phone.')}</Text>
      </>
    );
    return (
      <>
        <Text style={title}>{tr('Sign in')}</Text>
        <Text style={body}>{tr('Your tasks, habits, notes and challenges are kept in your account and come along to a new phone. The app works without one, and offline too.')}</Text>
        {hasGoogleSignIn ? (
          <>
            <Button label={tr('Continue with Google')} theme={theme} icon={<GoogleMark />} busy={busy && viaGoogle} disabled={busy} onPress={google} />
            {viaGoogle && problemLine ? <View style={{ marginTop: 8 }}>{problemLine}</View> : null}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 24, marginBottom: 18 }}>
              <View style={{ flex: 1, height: 1, backgroundColor: theme.border }} />
              <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '700' }}>{tr('or with email')}</Text>
              <View style={{ flex: 1, height: 1, backgroundColor: theme.border }} />
            </View>
          </>
        ) : null}
        {emailField}
        {viaGoogle ? null : problemLine}
        <Button label={tr('Send me a code')} theme={theme} quiet={hasGoogleSignIn} busy={busy && !viaGoogle} disabled={busy || !address} onPress={sendCode} />
        <Text style={[body, { fontSize: 12, textAlign: 'center', marginTop: 12 }]}>{tr('No password. A new address gets a new account, and the same address leads to the same account with Google and with a code.')}</Text>
      </>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg, paddingTop: insets.top }}>
      <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} hitSlop={12} accessibilityRole="button" accessibilityLabel={tr('Close')} style={{ padding: 16, alignSelf: 'flex-start' }}>
        <Feather name={dirIcon('arrow-left')} size={22} color={theme.textMain} />
      </Pressable>
      <KeyboardAwareScrollView bottomOffset={90} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 12, paddingBottom: insets.bottom + 32 }}>
        {screen()}
      </KeyboardAwareScrollView>
    </View>
  );
}
