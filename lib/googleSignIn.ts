/**
 * Google sign-in: the account sheet of the phone gives an ID token, Supabase turns it into a session.
 * The web client ID comes from the build, like the Supabase address, and is public too. A build
 * without it has no Google button. How to register the IDs: docs/google-sign-in.md.
 */
import { Platform } from 'react-native';
import { GoogleSignin, isSuccessResponse } from '@react-native-google-signin/google-signin';
import { supabase } from './supabase';

const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;

// Android only: an iPhone build needs a client ID and an address scheme of its own.
export const hasGoogleSignIn = Platform.OS === 'android' && !!webClientId;

/** What components/Account.tsx explains: something is missing in Google Cloud, in Supabase or in this build. */
export const GOOGLE_NOT_SET_UP = 'google_not_set_up';

/** Closing the sheet is not an error. Everything else is thrown or returned as `error`. */
export async function signInWithGoogle(): Promise<{ error: unknown } | void> {
  if (!supabase || !hasGoogleSignIn) return { error: { code: GOOGLE_NOT_SET_UP } };
  GoogleSignin.configure({ webClientId });
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  const answer = await GoogleSignin.signIn();
  if (!isSuccessResponse(answer)) return;
  // Only the token is needed. Google forgets the choice, so the next time it asks which account again.
  await GoogleSignin.signOut().catch(() => {});
  const token = answer.data.idToken;
  if (!token) return { error: { code: GOOGLE_NOT_SET_UP } };
  const { error } = await supabase.auth.signInWithIdToken({ provider: 'google', token });
  // 400: the provider is off in Supabase, or it does not know this client ID.
  return { error: error?.status === 400 ? { code: GOOGLE_NOT_SET_UP, message: error.message } : error };
}
