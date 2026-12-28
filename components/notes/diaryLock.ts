/** The lock in front of the diary and the locked notes: the phone's own finger, face or PIN. */
import * as LocalAuthentication from 'expo-local-authentication';
import { tr } from '../../lib/i18n';

export const hasPhoneLock = async () => await LocalAuthentication.hasHardwareAsync() && await LocalAuthentication.isEnrolledAsync();

/** Asks for a finger, a face or the phone's PIN. */
export async function askForDiary(): Promise<'allowed' | 'refused' | 'no lock'> {
  // No hardware/enrollment: silently skip the gate. A "set up Face ID first"
  // warning here would be friction for a first-time tap.
  if (!await hasPhoneLock()) return 'no lock';
  // Device-PIN as fallback, so users without Face/Touch ID can still get in.
  const { success } = await LocalAuthentication.authenticateAsync({ promptMessage: tr('Unlock diary'), disableDeviceFallback: false });
  return success ? 'allowed' : 'refused';
}
