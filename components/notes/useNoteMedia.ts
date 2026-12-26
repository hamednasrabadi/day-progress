/**
 * Photos, voice and videos for a page being written: picking, recording, and cleaning up
 * files the saved note does not use. Shared by the note editor and the diary page.
 */
import { useRef, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import type { AudioMemo } from '../../store/useAppStore';
import { tr } from '../../lib/i18n';
import { deleteUnusedMedia, keepMediaFile } from '../../lib/noteFiles';
import { storedDuration } from './shared';
import type { NotePage } from './useNoteDoc';
import type { VideoTake } from './VideoNoteRecorder';
import { useVoiceRecorder } from './useVoiceRecorder';

const secondsOf = (video: ImagePicker.ImagePickerAsset) => Math.round((video.duration ?? 0) / 1000);
async function keepPhotos(assets: ImagePicker.ImagePickerAsset[]): Promise<string[]> {
  const kept: string[] = [];
  for (const asset of assets) kept.push(await keepMediaFile(asset.uri, 'img', 'jpg'));
  return kept;
}
const askAccess = (from: 'library' | 'camera') => (from === 'camera' ? ImagePicker.requestCameraPermissionsAsync() : ImagePicker.requestMediaLibraryPermissionsAsync());
const openPicker = (from: 'library' | 'camera') => (from === 'camera'
  ? ImagePicker.launchCameraAsync({ quality: 0.8 })
  : ImagePicker.launchImageLibraryAsync({ allowsMultipleSelection: true, quality: 0.8 }));

/** `files`: everything the note referred to when the page opened. `beforePicker`: the camera can get the app killed. */
export function useNoteMedia(page: NotePage, files: () => string[], beforePicker: () => void) {
  const recorder = useVoiceRecorder();
  const touched = useRef<Set<string> | null>(null);
  const touchedFiles = () => { if (!touched.current) touched.current = new Set(files()); return touched.current; };
  const closed = useRef(false);
  // The circle recorder is open.
  const [filming, setFilming] = useState(false);

  const keepVideo = async (from: string, seconds: number, round: boolean) => {
    const uri = await keepMediaFile(from, 'video', /\.(mp4|mov|m4v|webm|3gp|mkv)$/i.exec(from)?.[1].toLowerCase() ?? 'mp4');
    touchedFiles().add(uri);
    page.addMedia({ videos: [{ id: `v_${Date.now()}`, uri, duration: storedDuration(seconds), ...(round && { round }) }] });
  };

  const takeRecording = async (): Promise<AudioMemo | null> => {
    const take = await recorder.stop();
    if (!take) return null;
    touchedFiles().add(take.uri);
    return { id: `a_${Date.now()}`, uri: take.uri, duration: storedDuration(take.seconds), name: tr('Voice Memo {count}', { count: page.doc.audio.length + 1 }) };
  };

  const finishMemo = async () => {
    const memo = await takeRecording();
    if (memo) page.addMedia({ audio: [memo] });
  };

  return {
    recordingSeconds: recorder.isRecording ? recorder.seconds : null,

    toggleRecording: async () => {
      if (!recorder.isRecording) { recorder.start(); return; }
      await finishMemo();
    },

    filming,
    /** Open the circle recorder. A running voice memo is finished first: there is one microphone. */
    film: async () => { await finishMemo(); setFilming(true); },
    closeFilming: () => setFilming(false),
    addVideoNote: async (take: VideoTake) => {
      setFilming(false);
      try { await keepVideo(take.uri, take.seconds, true); } catch (e) { console.warn('[notes] failed to keep the video note', e); }
    },

    addVideo: async () => {
      try {
        const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (status !== 'granted') return;
        beforePicker();
        const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['videos'] });
        if (result.canceled) return;
        if (closed.current) return;
        const [video] = result.assets;
        await keepVideo(video.uri, secondsOf(video), false);
      } catch (e) { console.warn('[notes] failed to add a video', e); }
    },

    addPhotos: async (from: 'library' | 'camera') => {
      try {
        const { status } = await askAccess(from);
        if (status !== 'granted') return;
        beforePicker();
        const result = await openPicker(from);
        if (result.canceled) return;
        if (closed.current) return;
        const added = await keepPhotos(result.assets);
        added.forEach((uri) => touchedFiles().add(uri));
        page.addMedia({ imageUris: added });
      } catch (e) { console.warn('[notes] failed to add a photo', e); }
    },

    /** Stop a running voice memo without keeping it. */
    dropRecording: () => recorder.cancel(),

    /** The page to save. A recording that is still running belongs to it. */
    finalDoc: async () => page.docWith(await takeRecording()),

    /** After saving or discarding: stop the microphone and delete the files nothing uses. */
    cleanUp: () => {
      closed.current = true;
      recorder.cancel();
      deleteUnusedMedia(touchedFiles());
    },
  };
}
