/**
 * Keeps the page being written on disk: shortly after typing stops, and at once
 * when the app leaves the screen (`keepNow` is for the camera, which can get the
 * app killed). A page that is back to how it started has no draft.
 */
import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { storage } from '../../store/useAppStore';
import { dropDraft, keepDraft } from '../../lib/noteDraft';
import { isEmpty, type NoteFields, type NoteTarget } from '../../lib/noteFields';

const PAUSE = 800;

export function useDraft(target: NoteTarget, fields: NoteFields, changed: boolean) {
  const latest = useRef({ fields, changed });
  const finished = useRef(false);

  const keepNow = useCallback(() => {
    if (finished.current) return;
    const page = latest.current;
    if (page.changed && !isEmpty(page.fields)) keepDraft(storage, { target, fields: page.fields, savedAt: Date.now() });
    else dropDraft(storage, target.id);
  }, [target]);

  useEffect(() => {
    latest.current = { fields, changed };
    const timer = setTimeout(keepNow, PAUSE);
    return () => clearTimeout(timer);
  }, [fields, changed, keepNow]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => { if (state !== 'active') keepNow(); });
    return () => sub.remove();
  }, [keepNow]);

  /** The page was saved or thrown away: forget the draft and write no more. */
  const finish = useCallback(() => {
    finished.current = true;
    dropDraft(storage, target.id);
  }, [target]);

  return { keepNow, finish };
}
