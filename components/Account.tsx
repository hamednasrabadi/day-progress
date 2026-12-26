/**
 * The account, inside the profile sheet: Google in one tap, or a code sent by email in two short steps that
 * take the sheet's place for a moment. Both lead to the same account when the address is the same.
 * A code that was sent is remembered, so the sheet, or the whole app, may close while the person reads the email.
 */
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { createMMKV } from 'react-native-mmkv';
import { CODE_LENGTH, CODE_LIFE_MS, RESEND_MS, cleanEmail, codeDigits, codeIn, looksLikeEmail } from '../lib/emailCode';
import { GOOGLE_NOT_SET_UP, hasGoogleSignIn, signInWithGoogle } from '../lib/googleSignIn';
import { errorText, tr } from '../lib/i18n';
import { dirIcon } from '../lib/rtl';
import { supabase } from '../lib/supabase';
import { addThisPhonesData, syncNow, useSyncStatus } from '../lib/sync';
import { useSyncLine } from '../lib/sync/line';
import type { Theme } from '../lib/timelineTheme';
import { Text, TextInput } from '../lib/typography';
import { GoogleMark } from './GoogleMark';
import { Group, Row } from './SettingRows';

/** `home` is the profile sheet itself. */
type Step = 'home' | 'email' | 'code';
type Request = 'google' | 'send' | 'check' | 'signOut';
type Sent = { email: string; at: number };

const storage = createMMKV({ id: 'dawn-sign-in' });
const SENT = 'code-sent';
function lastSent(): Sent | null {
  try {
    const sent: Sent = JSON.parse(storage.getString(SENT) ?? 'null');
    return sent && Date.now() - sent.at < CODE_LIFE_MS ? sent : null;
  } catch { return null; }
}

/** An address runs left to right in Persian too. */
const ltr = (address: string) => `\u2066${address}\u2069`;

function problemText(error: { code?: string; name?: string; message?: string }): string {
  switch (error.code) {
    case 'otp_expired': return tr('The code is not right, or it has expired. Check it, or ask for a new one.');
    case 'validation_failed': case 'email_address_invalid': return tr('Check the email address.');
    case 'email_address_not_authorized': return tr('Accounts are not open for this email yet.');
    case 'over_email_send_rate_limit': case 'over_request_rate_limit': return tr('Too many tries. Wait a while, then try again.');
    // Google's own codes: 10 is a build it does not know (package name or SHA-1), 7 is no connection.
    case GOOGLE_NOT_SET_UP: case '10': return tr('Google sign-in is not set up for this version of the app yet. Use your email for now.');
    case 'PLAY_SERVICES_NOT_AVAILABLE': return tr('Google sign-in needs an up-to-date Google Play services on this phone. You can use your email instead.');
    case '7': return tr('No connection. Try again when you are online.');
  }
  if (error.name === 'AuthRetryableFetchError' || /network|fetch|abort/i.test(error.message ?? '')) return tr('No connection. Try again when you are online.');
  return errorText(error, tr('That did not work.'));
}

/** Held by the sheet: the step decides what the whole of it shows. */
export function useAccount() {
  const { user, state } = useSyncStatus();
  const [step, setStep] = useState<Step>('home');
  const [sent, setSent] = useState(lastSent);
  const [email, setEmail] = useState(sent?.email ?? '');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<Request | null>(null);
  const running = useRef(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [sentAgain, setSentAgain] = useState(false);
  // The code was right; the sheet waits for the account's data, so it does not change twice.
  const [arriving, setArriving] = useState(false);
  if (arriving && user && state !== 'syncing') { setArriving(false); setSent(null); setStep('home'); }

  const go = (next: Step) => { setProblem(null); setSentAgain(false); setCode(''); setStep(next); };

  /** Runs one request; what it returns or throws is shown as a problem. Returns the error, or null. */
  const run = async (what: Request, request: () => Promise<{ error: any } | void>): Promise<any> => {
    running.current = true;
    setBusy(what);
    setProblem(null);
    let error: any = null;
    try { error = (await request())?.error ?? null; } catch (e) { error = e; }
    running.current = false;
    setBusy(null);
    if (error) setProblem(problemText(error));
    return error;
  };

  const send = async (address: string, again: boolean) => {
    if (!supabase || running.current) return;
    if (!looksLikeEmail(address)) { setProblem(tr('Check the email address.')); return; }
    // Back from "Change" with the same address: its code is still on the way.
    if (!again && sent?.email === address && Date.now() - sent.at < RESEND_MS) { go('code'); return; }
    // Without an account for this address, Supabase makes one.
    if (await run('send', () => supabase!.auth.signInWithOtp({ email: address }))) return;
    const now = { email: address, at: Date.now() };
    setSent(now);
    setEmail(address);
    storage.set(SENT, JSON.stringify(now));
    go('code');
    setSentAgain(again);
  };
  const check = async (token: string) => {
    if (!supabase || !sent || running.current) return;
    const error = await run('check', () => supabase!.auth.verifyOtp({ email: sent.email, token, type: 'email' }));
    // A wrong code goes, so the next one can be typed right away. Without a connection it stays.
    if (error) { if (error.code === 'otp_expired') setCode(''); return; }
    storage.remove(SENT);
    setArriving(true);
  };
  const typeCode = (text: string) => {
    if (running.current || arriving) return;
    const digits = codeDigits(text);
    if (digits) setProblem(null);
    setCode(digits);
    if (digits.length === CODE_LENGTH && digits !== code) void check(digits);
  };

  return {
    step, email, code, sent, busy, problem, sentAgain, arriving, typeCode,
    typeEmail: (text: string) => { setProblem(null); setEmail(text); },
    sendCode: () => send(cleanEmail(email), false),
    sendAgain: () => { if (sent) void send(sent.email, true); },
    checkCode: () => check(code),
    pasteCode: async () => {
      const found = codeIn(await Clipboard.getStringAsync().catch(() => ''));
      if (found) typeCode(found); else setProblem(tr('There is no 6-digit code in what you copied.'));
    },
    withGoogle: () => { if (!running.current) void run('google', signInWithGoogle); },
    signOut: async () => {
      if (!supabase || running.current) return;
      const address = user?.email;
      // The address stays in the field, for signing in again.
      if (!await run('signOut', () => supabase!.auth.signOut({ scope: 'local' }))) setEmail(address ?? '');
    },
    openEmail: () => go('email'),
    openCode: () => { setEmail(sent?.email ?? email); go('code'); },
    /** One step back; nothing typed is lost. Not while a request is on its way. */
    back: () => { if (!running.current && !arriving) go(step === 'code' ? 'email' : 'home'); },
  };
}
export type Account = ReturnType<typeof useAccount>;

const Problem = ({ theme, children }: { theme: Theme; children: string }) => (
  <Text accessibilityLiveRegion="polite" style={{ color: theme.danger, fontSize: 13, fontWeight: '600', lineHeight: 20, paddingHorizontal: 4 }}>{children}</Text>
);

/** In the sheet: how to sign in, or how the account is doing. */
export function AccountCard({ account, theme }: { account: Account; theme: Theme }) {
  const { user, otherOwner, state, refused } = useSyncStatus();
  const line = useSyncLine();
  if (!supabase) return null;
  const { busy, sent, problem } = account;
  const more = <Feather name={dirIcon('chevron-right')} size={16} color={theme.textSub} />;
  const signOut = <Row key="out" theme={theme} icon="log-out" title={tr('Sign out')} note={tr('Signing out leaves everything on this phone.')} busy={busy === 'signOut'} onPress={account.signOut} />;
  const trouble = state === 'failed' || refused > 0;

  let rows: React.ReactNode;
  let note: string | null = null;
  if (user === undefined) rows = <ActivityIndicator color={theme.textSub} style={{ height: 54 }} />;
  else if (!user) {
    note = tr('Keeps your data in your account and brings it to a new phone.');
    rows = [
      hasGoogleSignIn ? <Row key="google" theme={theme} icon={<GoogleMark />} title={tr('Continue with Google')} busy={busy === 'google'} disabled={!!busy} onPress={account.withGoogle}>{more}</Row> : null,
      sent
        ? <Row key="email" theme={theme} icon="mail" title={tr('Enter the code')} note={tr('Sent to {email}', { email: ltr(sent.email) })} disabled={!!busy} onPress={account.openCode}>{more}</Row>
        : <Row key="email" theme={theme} icon="mail" title={tr('Continue with email')} disabled={!!busy} onPress={account.openEmail}>{more}</Row>,
    ];
  } else if (otherOwner) {
    rows = [
      <Row key="why" theme={theme} icon="alert-circle" iconColor={theme.freeze} title={tr('This phone was used with another account')} note={tr('What is on this phone was synced with a different account. If you go on, all of it is added to {email} as well.', { email: ltr(user.email) })} />,
      <Row key="add" theme={theme} icon="plus" title={tr('Add it to this account')} disabled={!!busy} onPress={addThisPhonesData} />,
      signOut,
    ];
  } else {
    note = tr('Photos, voice memos, videos and old versions of notes stay on this phone only. A backup file has them.');
    rows = [
      <Row key="sync" theme={theme} icon={trouble ? 'alert-circle' : state === 'offline' ? 'cloud-off' : 'cloud'} iconColor={trouble ? theme.danger : undefined} title={line} busy={state === 'syncing'} onPress={() => { void syncNow(); }}>
        {state === 'syncing' ? null : <Text style={{ color: theme.textSub, fontSize: 13, fontWeight: '700' }}>{tr('Sync now')}</Text>}
      </Row>,
      signOut,
    ];
  }
  return (
    <>
      <Group label={tr('ACCOUNT')} note={note} theme={theme}>{rows}</Group>
      {problem ? <View style={{ marginTop: -12, marginBottom: 20 }}><Problem theme={theme}>{problem}</Problem></View> : null}
    </>
  );
}

/** The sheet's header while signing in with a code. */
export function StepHeader({ account, theme }: { account: Account; theme: Theme }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 20 }}>
      <Pressable onPress={account.back} hitSlop={14} accessibilityRole="button" accessibilityLabel={tr('Back')}>
        <Feather name={dirIcon('arrow-left')} size={22} color={theme.textMain} />
      </Pressable>
      <Text accessibilityRole="header" style={{ flex: 1, color: theme.textMain, fontSize: 20, fontWeight: '900', textAlign: 'left' }}>{account.step === 'code' ? tr('Enter the code') : tr('Your email')}</Text>
    </View>
  );
}

function MainButton({ label, onPress, theme, busy, disabled }: { label: string; onPress: () => void; theme: Theme; busy: boolean; disabled: boolean }) {
  return (
    <Pressable
      onPress={onPress} disabled={busy || disabled} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ busy, disabled: busy || disabled }}
      style={({ pressed }) => ({ minHeight: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.textMain, opacity: disabled && !busy ? 0.4 : pressed ? 0.7 : 1 })}
    >
      {busy ? <ActivityIndicator color={theme.bg} /> : <Text style={{ color: theme.bg, fontWeight: '800', fontSize: 15 }}>{label}</Text>}
    </Pressable>
  );
}

export function EmailStep({ account, theme }: { account: Account; theme: Theme }) {
  const { email, busy, problem } = account;
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);
  return (
    <View style={{ gap: 14 }}>
      <Text style={{ color: theme.textSub, fontSize: 14, fontWeight: '500', lineHeight: 22 }}>{tr('We send a 6-digit code to it, so there is no password. A new address gets a new account.')}</Text>
      <View style={{ direction: 'ltr', flexDirection: 'row', alignItems: 'center', backgroundColor: theme.bg, borderWidth: 1, borderColor: problem ? theme.danger : theme.border, borderRadius: 14 }}>
        <TextInput
          ref={input} value={email} onChangeText={account.typeEmail} onSubmitEditing={account.sendCode} submitBehavior="submit" autoFocus
          keyboardType="email-address" autoComplete="email" textContentType="username" autoCapitalize="none" autoCorrect={false} returnKeyType="send"
          placeholder="name@example.com" placeholderTextColor={theme.textSub} accessibilityLabel={tr('Email')}
          style={{ flex: 1, color: theme.textMain, fontSize: 16, fontWeight: '500', paddingHorizontal: 16, paddingVertical: 15, textAlign: 'left', writingDirection: 'ltr' }}
        />
        {email && !busy ? (
          <Pressable onPress={() => { account.typeEmail(''); input.current?.focus(); }} hitSlop={6} accessibilityRole="button" accessibilityLabel={tr('Clear')} style={{ padding: 14 }}>
            <Feather name="x" size={18} color={theme.textSub} />
          </Pressable>
        ) : null}
      </View>
      {problem ? <Problem theme={theme}>{problem}</Problem> : null}
      <MainButton label={tr('Send me a code')} theme={theme} busy={busy === 'send'} disabled={!email.trim()} onPress={account.sendCode} />
    </View>
  );
}

export function CodeStep({ account, theme }: { account: Account; theme: Theme }) {
  const { code, sent, busy, problem, arriving } = account;
  const [now, setNow] = useState(Date.now);
  const wait = Math.max(0, Math.ceil(((sent?.at ?? 0) + RESEND_MS - now) / 1000));
  useEffect(() => {
    if (!wait) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [wait]);
  const idle = !busy && !arriving;
  const status = arriving ? tr('Signed in. Your data is on its way…') : account.sentAgain ? tr('A new code was sent. Only the newest one works.') : null;
  return (
    <View style={{ gap: 14 }}>
      <View style={{ backgroundColor: theme.bg, borderRadius: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 16 }}>
          <Feather name={arriving ? 'check' : 'mail'} size={18} color={arriving ? theme.success : theme.textMain} />
          <View style={{ flex: 1, paddingVertical: 12 }}>
            <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '500' }}>{tr('Sent to')}</Text>
            <Text numberOfLines={1} ellipsizeMode="middle" style={{ color: theme.textMain, fontSize: 15, fontWeight: '600', marginTop: 2, textAlign: 'left' }}>{ltr(sent?.email ?? '')}</Text>
          </View>
          {arriving ? null : (
            <Pressable onPress={account.back} disabled={!idle} accessibilityRole="button" accessibilityLabel={tr('Use another email')} style={{ paddingHorizontal: 16, paddingVertical: 18, opacity: idle ? 1 : 0.4 }}>
              <Text style={{ color: theme.accent, fontSize: 14, fontWeight: '700' }}>{tr('Change')}</Text>
            </Pressable>
          )}
        </View>
      </View>
      {/* It stays open for typing while a code is checked: closing it would take the keyboard away. */}
      <View style={{ direction: 'ltr', backgroundColor: theme.bg, borderWidth: 1, borderColor: problem ? theme.danger : theme.border, borderRadius: 14, justifyContent: 'center' }}>
        <TextInput
          value={code} onChangeText={account.typeCode} autoFocus keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" accessibilityLabel={tr('Code')}
          style={{ color: theme.textMain, fontSize: 26, fontWeight: '700', letterSpacing: 10, paddingLeft: 26, paddingRight: 16, paddingVertical: 14, textAlign: 'center', writingDirection: 'ltr', fontVariant: ['tabular-nums'] }}
        />
        {code || !idle ? null : (
          <Pressable onPress={account.pasteCode} accessibilityRole="button" accessibilityLabel={tr('Paste')} style={{ position: 'absolute', right: 0, top: 0, bottom: 0, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Feather name="clipboard" size={15} color={theme.accent} />
            <Text style={{ color: theme.accent, fontSize: 14, fontWeight: '700' }}>{tr('Paste')}</Text>
          </Pressable>
        )}
      </View>
      {problem ? <Problem theme={theme}>{problem}</Problem>
        : status ? <Text accessibilityLiveRegion="polite" style={{ color: theme.textMain, fontSize: 13, fontWeight: '600', lineHeight: 20, paddingHorizontal: 4 }}>{status}</Text> : null}
      <MainButton label={tr('Sign in')} theme={theme} busy={busy === 'check' || arriving} disabled={!idle || code.length < CODE_LENGTH} onPress={account.checkCode} />
      <View style={{ alignItems: 'center' }}>
        {arriving ? null : busy === 'send' ? <ActivityIndicator color={theme.textSub} style={{ height: 40 }} /> : wait
          ? <Text style={{ color: theme.textSub, fontSize: 14, fontWeight: '600', lineHeight: 40 }}>{tr('A new code in {n} seconds', { n: wait })}</Text>
          : (
            <Pressable onPress={account.sendAgain} disabled={!idle} hitSlop={8} accessibilityRole="button">
              <Text style={{ color: theme.textMain, fontSize: 14, fontWeight: '700', lineHeight: 40 }}>{tr('Send a new code')}</Text>
            </Pressable>
          )}
        <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '500', lineHeight: 18, textAlign: 'center' }}>{tr('It can take a few minutes, and it may be in the spam folder.')}</Text>
      </View>
    </View>
  );
}
