/** An invite link (dayprogress://join?code=…, for a circle of Tasks with &in=tasks): on to the circles in that tab, with the code filled in. */
import { useEffect } from 'react';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { openInvite } from '../lib/circles/invite';
import { closeProfile } from '../lib/profileSheet';

export default function JoinLink() {
  const { code, in: tab } = useLocalSearchParams<{ code?: string; in?: string }>();
  const kind = tab === 'tasks' ? 'tasks' : 'habit';
  useEffect(() => { if (code) { closeProfile(); openInvite(code, kind); } }, [code, kind]);
  return <Redirect href={kind === 'tasks' ? '/todo' : '/habits'} />;
}
