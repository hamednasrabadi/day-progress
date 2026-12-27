/** An invite link (dayprogress://join?code=…): on to the circles in Habits, with the code filled in. */
import { useEffect } from 'react';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { openInvite } from '../lib/circles/invite';
import { closeProfile } from '../lib/profileSheet';

export default function JoinLink() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  useEffect(() => { if (code) { closeProfile(); openInvite(code); } }, [code]);
  return <Redirect href="/habits" />;
}
