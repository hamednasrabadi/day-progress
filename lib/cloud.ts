/**
 * Whether this build has accounts, and where they live. The address and the publishable key come from
 * the build (.env.local here, eas.json for builds). Both are public by design and end up in every APK;
 * what protects the data is row level security (supabase/migrations). A file of its own: the first
 * screen asks this, and should not load the whole Supabase client for it.
 */
import { Platform } from 'react-native';

export const CLOUD_URL = process.env.EXPO_PUBLIC_SUPABASE_URL;
export const CLOUD_KEY = process.env.EXPO_PUBLIC_SUPABASE_KEY;

// The static web export runs this file in Node, where storage throws.
export const hasCloud = !!CLOUD_URL && !!CLOUD_KEY && (Platform.OS !== 'web' || typeof window !== 'undefined');
