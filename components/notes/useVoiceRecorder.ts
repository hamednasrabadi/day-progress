/**
 * One voice recording at a time. The microphone is released on stop, on cancel
 * and when the component using the hook goes away, so a recording can never
 * outlive its page or end up in another note.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Audio } from 'expo-av';
import { keepMediaFile } from '../../lib/noteFiles';

export type FinishedRecording = { uri: string; seconds: number };

async function release(recording: Audio.Recording): Promise<number> {
  let millis = 0;
  try {
    const status = await recording.getStatusAsync();
    millis = status.durationMillis ?? 0;
    await recording.stopAndUnloadAsync();
  } catch { /* already stopped by the system */ }
  // Back to normal playback: iOS otherwise keeps playing through the earpiece.
  Audio.setAudioModeAsync({ allowsRecordingIOS: false, playsInSilentModeIOS: true }).catch(() => {});
  return millis;
}

export function useVoiceRecorder() {
  const active = useRef<Audio.Recording | null>(null);
  const starting = useRef(false);
  const gone = useRef(false);
  const [isRecording, setIsRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    if (!isRecording) return;
    const startedAt = Date.now();
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - startedAt) / 1000)), 500);
    return () => clearInterval(timer);
  }, [isRecording]);

  const start = useCallback(async () => {
    if (active.current || starting.current) return;
    starting.current = true;
    const open = async () => {
      const { status } = await Audio.requestPermissionsAsync();
      if (status !== 'granted' || gone.current) return;
      await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true });
      const { recording } = await Audio.Recording.createAsync(Audio.RecordingOptionsPresets.HIGH_QUALITY);
      // The page can close while the permission prompt or the microphone is still opening.
      if (gone.current) { await release(recording); return; }
      active.current = recording;
      setSeconds(0);
      setIsRecording(true);
    };
    await open().catch((e) => console.warn('[notes] recording failed to start', e));
    starting.current = false;
  }, []);

  /** Stop and keep the recording. Null when nothing was being recorded. */
  const stop = useCallback(async (): Promise<FinishedRecording | null> => {
    const recording = active.current;
    if (!recording) return null;
    active.current = null;
    setIsRecording(false);
    const millis = await release(recording);
    const temporary = recording.getURI();
    if (!temporary) return null;
    try {
      return { uri: await keepMediaFile(temporary, 'audio', 'm4a'), seconds: Math.round(millis / 1000) };
    } catch (e) {
      console.warn('[notes] failed to keep the recording', e);
      return null;
    }
  }, []);

  /** Stop and throw the recording away. */
  const cancel = useCallback(() => {
    const recording = active.current;
    active.current = null;
    setIsRecording(false);
    if (recording) release(recording);
  }, []);

  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      if (active.current) release(active.current);
      active.current = null;
    };
  }, []);

  return { isRecording, seconds, start, stop, cancel };
}
