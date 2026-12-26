/**
 * Notes export — bundles entries (regular + diary) into a single zip the
 * user can save anywhere: Files, Drive, email-to-self.
 *
 * Format:
 *   notes-and-diary-2026-05-01.zip
 *   ├── README.md          (overview, entry index, format notes)
 *   ├── entries/
 *   │   ├── 2026-05-01--diary--my-day.md
 *   │   ├── 2026-04-30--note--meeting-notes.md
 *   │   └── ...
 *   └── media/
 *       ├── img_1234.jpg   (originals copied byte-for-byte)
 *       └── audio_5678.m4a
 *
 * Each .md file carries YAML-style frontmatter (date, type, title, mood,
 * etc.) followed by the markdown body. Media files referenced by an entry
 * are linked in frontmatter, and in the text where they were placed, using
 * `../media/filename` so the markdown is portable — open in Obsidian's "open vault" mode and it just works.
 *
 * jszip generates the archive in-memory as base64, then we write that to
 * documentDirectory and hand it off to Sharing. No native zip lib needed,
 * no special permissions.
 */

import { documentDirectory, writeAsStringAsync, readAsStringAsync, EncodingType } from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import JSZip from 'jszip';
import type { Note } from '../store/useAppStore';
import { isStillSealed } from './capsule';
import { entryDateOf, entryTime } from './diaryDate';
import { videosForZip } from './noteFiles';
import { exportBody } from './noteMedia';
import { rootOf } from './notePages';
import { errorText, tr } from './i18n';

function pad(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

function isoDate(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function isoDateTime(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function escapeYaml(s: string): string {
  return `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

// Filename-safe slug from a title — drops everything that isn't alphanumeric
// or Persian/Arabic/Hebrew, collapses runs, lowercases. Falls back to a
// short hash of the id when the result is empty so zip filenames stay unique.
function slugify(s: string, fallbackId: string): string {
  const slug = (s || '')
    .toLowerCase()
    .replace(/[^a-z0-9֐-׿؀-ۿݐ-ݿ]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  if (slug) return slug;
  return `entry-${fallbackId.slice(-6)}`;
}

/** `within`: the note this one is a page of. */
function renderNoteMarkdown(note: Note, within?: Note): string {
  const isDiary = note.kind === 'diary';
  const dateMs = isDiary ? entryDateOf(note) : note.createdAt;
  const timeMs = isDiary ? entryTime(note) : note.createdAt;
  const lines: string[] = [];

  lines.push('---');
  lines.push(`date: ${isoDate(dateMs)}`);
  if (timeMs !== null) lines.push(`time: ${isoDateTime(timeMs)}`);
  lines.push(`type: ${isDiary ? 'diary' : 'note'}`);
  if (note.title) lines.push(`title: ${escapeYaml(note.title)}`);
  if (note.group) lines.push(`group: ${escapeYaml(note.group)}`);
  if (within) lines.push(`page_of: ${escapeYaml(within.title || isoDate(within.createdAt))}`);
  if (isDiary && note.mood) lines.push(`mood: ${escapeYaml(note.mood)}`);
  if (isDiary && note.stickers?.length) lines.push(`stickers: [${note.stickers.map(escapeYaml).join(', ')}]`);
  if (note.isPinned) lines.push('pinned: true');
  if (note.isLocked) lines.push('locked: true');
  if (note.isSealed) {
    lines.push('sealed: true');
    if (note.unlockDateStr) lines.push(`unlocks: ${note.unlockDateStr}`);
    else if (note.unlockDate) lines.push(`unlocks: ${isoDate(note.unlockDate)}`);
  }
  if (note.imageUris && note.imageUris.length > 0) {
    lines.push(`images: [${note.imageUris.map(u => escapeYaml(`../media/${u.split('/').pop() || u}`)).join(', ')}]`);
  }
  if (note.audio && note.audio.length > 0) {
    lines.push(`audio: [${note.audio.map(m => escapeYaml(`../media/${m.uri.split('/').pop() || ''}`)).join(', ')}]`);
  }
  if (note.videos && note.videos.length > 0) {
    lines.push(`videos: [${note.videos.map(v => escapeYaml(`../media/${v.uri.split('/').pop() || ''}`)).join(', ')}]`);
  }
  lines.push('---');
  lines.push('');
  if (note.title) {
    lines.push(`# ${note.title}`);
    lines.push('');
  }
  lines.push(exportBody(note.content || '', note));
  lines.push('');

  return lines.join('\n');
}

function renderReadme(notes: Note[], scope: ExportScope, sealedHidden: number, videosLeftOut: number): string {
  const total = notes.length;
  const diaryCount = notes.filter(n => n.kind === 'diary').length;
  const noteCount = total - diaryCount;
  const mediaTotal = notes.reduce(
    (sum, n) => sum + (n.imageUris?.length ?? 0) + (n.audio?.length ?? 0) + (n.videos?.length ?? 0),
    0
  );

  return [
    `# Export — ${isoDate(Date.now())}`,
    '',
    `- Total entries: **${total}**`,
    scope === 'all' ? `- Notes: ${noteCount} · Diary entries: ${diaryCount}` : `- ${scope === 'diary' ? 'Diary' : 'Notes'}: ${total}`,
    `- Media files: **${mediaTotal}**`,
    // Say it out loud rather than silently shrinking the export — the user
    // should know the capsules exist and will ride along once unlocked.
    ...(sealedHidden > 0 ? [`- Sealed capsules not included (still locked): **${sealedHidden}** — export again after they unlock.`] : []),
    ...(videosLeftOut > 0 ? [`- Videos too big for this file: **${videosLeftOut}** — they are still in the app.`] : []),
    '',
    '## Format',
    '',
    'Each entry lives in `entries/` as a markdown file with YAML frontmatter (date, type, title, mood, etc.). Media files referenced by entries are bundled in `media/`; entries link to them via relative paths (`../media/filename`).',
    '',
    'This format imports cleanly into:',
    '- **Obsidian** — open the export folder as a vault.',
    '- **Bear**, **Notion**, **Logseq** — drag-and-drop import.',
    '- **Plain text editors** — every file is just markdown.',
    '',
    'Your data is yours. Nothing here is locked behind a proprietary format.',
    '',
  ].join('\n');
}

export type ExportScope = 'all' | 'diary' | 'notes';

/**
 * Build and share a zip archive of the given notes. Returns
 * `{ ok: true }` on successful share-sheet handoff, `{ ok: false, reason }`
 * on unrecoverable failure. User dismissing the share sheet is treated as
 * success — they did the action.
 */
export async function exportNotesAsBundle(notes: Note[], scope: ExportScope = 'all'): Promise<{ ok: true; videosLeftOut: number } | { ok: false; reason: string }> {
  try {
    const canShare = await Sharing.isAvailableAsync();
    if (!canShare) return { ok: false, reason: tr('Sharing is not available on this device.') };

    const inScope = notes.filter(n => {
      if (n.status === 'trash' || rootOf(notes, n).status === 'trash') return false;
      if (scope === 'diary') return n.kind === 'diary';
      if (scope === 'notes') return n.kind !== 'diary';
      return true;
    });
    // A still-sealed capsule stays sealed in exports too — the one-tap zip
    // must not be a side door that reads a time capsule before its date (or
    // an event capsule before its challenge completes). Counted, not silent:
    // the bundle README states how many were held back.
    const sealedHidden = inScope.filter(n => isStillSealed(n)).length;
    const filtered = inScope.filter(n => !isStillSealed(n));
    const dateOf = (n: Note) => (n.kind === 'diary' ? entryDateOf(n) : n.createdAt);
    filtered.sort((a, b) => dateOf(b) - dateOf(a));

    const zip = new JSZip();
    const videos = await videosForZip(filtered.flatMap(n => n.videos ?? []));
    zip.file('README.md', renderReadme(filtered, scope, sealedHidden, videos.leftOut));

    // Track media filenames we've already added so duplicates across
    // entries (same image attached to multiple notes — possible with
    // copy-paste) don't double up.
    const seenMedia = new Set<string>();
    const entriesFolder = zip.folder('entries');
    const mediaFolder = zip.folder('media');

    for (const note of filtered) {
      const dateStr = isoDate(dateOf(note));
      const slug = slugify(note.title || '', note.id);
      const typeLabel = note.kind === 'diary' ? 'diary' : 'note';
      const filename = `${dateStr}--${typeLabel}--${slug}.md`;
      entriesFolder?.file(filename, renderNoteMarkdown(note, rootOf(notes, note) === note ? undefined : rootOf(notes, note)));

      // Pull media bytes and stuff them into media/ as base64. expo-file-system
      // returns base64 strings directly; jszip accepts base64 with the right
      // option flag.
      const mediaUris: string[] = [
        ...(note.imageUris || []),
        ...((note.audio || []).map(m => m.uri)),
        ...((note.videos || []).map(v => v.uri).filter(uri => videos.uris.includes(uri))),
      ];
      for (const uri of mediaUris) {
        const filename = uri.split('/').pop() || '';
        if (!filename || seenMedia.has(filename)) continue;
        try {
          const b64 = await readAsStringAsync(uri, { encoding: EncodingType.Base64 });
          mediaFolder?.file(filename, b64, { base64: true });
          seenMedia.add(filename);
        } catch (e) {
          // Missing media file — skip silently. The entry's frontmatter
          // still references it; better to ship an export that's mostly
          // complete than to abort the whole thing because one stale URI.
          console.warn('[notesExport] failed to read media', uri, e);
        }
      }
    }

    // jszip generates base64 we can hand directly to writeAsStringAsync
    // with Base64 encoding. Avoids an intermediate Blob/ArrayBuffer step
    // (RN's environment makes those awkward).
    const zipBase64 = await zip.generateAsync({ type: 'base64' });
    const stamp = isoDate(Date.now());
    const archiveName = scope === 'diary'
      ? `diary-${stamp}.zip`
      : scope === 'notes'
        ? `notes-${stamp}.zip`
        : `notes-and-diary-${stamp}.zip`;
    const path = `${documentDirectory}${archiveName}`;
    await writeAsStringAsync(path, zipBase64, { encoding: EncodingType.Base64 });
    await Sharing.shareAsync(path, {
      mimeType: 'application/zip',
      dialogTitle: scope === 'diary' ? tr('Export diary') : scope === 'notes' ? tr('Export notes') : tr('Export notes + diary'),
      UTI: 'public.zip-archive',
    });
    return { ok: true, videosLeftOut: videos.leftOut };
  } catch (e: any) {
    return { ok: false, reason: errorText(e, tr('Export failed.')) };
  }
}

// Back-compat alias — the older markdown-only export. Kept exported so
// nothing referencing it explodes; it now delegates to the bundled zip.
export const exportNotesAsMarkdown = exportNotesAsBundle;
