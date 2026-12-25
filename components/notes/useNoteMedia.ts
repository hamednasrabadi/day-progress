/**
 * Photos and voice for a page being written: picking, recording, and cleaning up
 * files the saved note does not use. Shared by the note editor and the diary page.
 */
import { useRef } from 'react';
import * as ImagePicker from 'expo-image-picker';
import type { AudioMemo } from '../../store/useAppStore';
import { tr } from '../../lib/i18n';
import { deleteUnusedMedia, keepMediaFile } from '../../lib/noteFiles';
import { storedDuration } from './shared';
import type { NotePage } from './useNoteDoc';
import { useVoiceRecorder } from './useVoiceRecorder';

/** `files`: everything the note referred to when the page opened. `beforePicker`: the camera can get the app killed. */
export function useNoteMedia(page: NotePage, files: () => string[], beforePicker: () => void) {
  const recorder = useVoiceRecorder();
  const touched = useRef<Set<string> | null>(null);
  const touchedFiles = () => (touched.current ??= new Set(files()));
  const closed = useRef(false);

  const takeRecording = async (): Promise<AudioMemo | null> => {
    const take = await recorder.stop();
    if (!take) return null;
    touchedFiles().add(take.uri);
    return { id: `a_${Date.now()}`, uri: take.uri, duration: storedDuration(take.seconds), name: tr('Voice Memo {count}', { count: page.doc.audio.length + 1 }) };
  };

  return {
    recordingSeconds: recorder.isRecording ? recorder.seconds : null,

    toggleRecording: async () => {
      if (!recorder.isRecording) { recorder.start(); return; }
      const memo = await takeRecording();
      if (memo) page.addMedia({ audio: [memo] });
    },

    addPhotos: async (from: 'library' | 'camera') => {
      try {
        const { status } = from === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (status !== 'granted') return;
        beforePicker();
        const result = from === 'camera'
          ? await ImagePicker.launchCameraAsync({ quality: 0.8 })
          : await ImagePicker.launchImageLibraryAsync({ allowsMultipleSelection: true, quality: 0.8 });
        if (result.canceled || closed.current) return;
        const added: string[] = [];
        for (const asset of result.assets) added.push(await keepMediaFile(asset.uri, 'img', 'jpg'));
        added.forEach((uri) => touchedFiles().add(uri));
        page.addMedia({ imageUris: added });
      } catch (e) { console.warn('[notes] failed to add a photo', e); }
    },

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
