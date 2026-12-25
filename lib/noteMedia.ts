/**
 * Photos, voice memos and videos of a note, and the blocks its text is drawn in. The
 * files live in documentDirectory; the note lists them in `imageUris`, `audio` and
 * `videos`. One placed inside the text also has a line of its own there, naming its file:
 *
 *   ![photo](img_123.jpg)      ![voice](audio_123.m4a)      ![video](video_123.mp4)
 *
 * The writer never sees that line: the editor and the reader draw the photo or the
 * player instead. A file without such a line is shown below the text, as in notes
 * from before this existed. Pure, so scripts/verify-notes.mjs can load it from
 * plain Node. Deleting files is lib/noteFiles.ts.
 */
import type { AudioMemo, VideoClip } from '../store/useAppStore';

export type MediaHolder = { imageUris?: string[]; audio?: AudioMemo[]; videos?: VideoClip[]; history?: MediaHolder[] };
export type MediaDoc = { content: string; imageUris: string[]; audio: AudioMemo[]; videos: VideoClip[] };
export type Media =
  | { kind: 'photo'; name: string; uri: string }
  | { kind: 'voice'; name: string; memo: AudioMemo }
  | { kind: 'video'; name: string; clip: VideoClip };
/** Something to write in: a stretch of text, or the words of one checklist item. `start` is the offset of `text` in the content. */
export type WordsBlock = { kind: 'text'; text: string; start: number } | { kind: 'check'; text: string; start: number; checked: boolean };
export type BodyBlock = WordsBlock | { kind: 'media'; media: Media };

const MARKER = /^!\[(photo|voice|video)\]\(([^()\s]+)\)$/;
const CHECK = /^\[([ xX])\] /;

export const mediaName = (uri: string): string => uri.split('/').pop() || uri;
export const isMediaLine = (line: string): boolean => MARKER.test(line);
const lineFor = (media: Media): string => `![${media.kind}](${media.name})`;

/** Every file a note refers to, its old versions included. */
export function mediaUris(note: MediaHolder): string[] {
  return [
    ...(note.imageUris ?? []),
    ...(note.audio ?? []).map((memo) => memo.uri),
    ...(note.videos ?? []).map((clip) => clip.uri),
    ...(note.history ?? []).flatMap(mediaUris),
  ];
}

/** The candidates that none of `holders` refers to any more, so their files can go. */
export function unusedMedia(candidates: Iterable<string>, holders: MediaHolder[]): string[] {
  const inUse = new Set(holders.flatMap(mediaUris).map(mediaName));
  return [...new Set(candidates)].filter((uri) => !inUse.has(mediaName(uri)));
}

function allMedia({ imageUris = [], audio = [], videos = [] }: MediaHolder): Media[] {
  return [
    ...imageUris.map((uri): Media => ({ kind: 'photo', name: mediaName(uri), uri })),
    ...audio.map((memo): Media => ({ kind: 'voice', name: mediaName(memo.uri), memo })),
    ...videos.map((clip): Media => ({ kind: 'video', name: mediaName(clip.uri), clip })),
  ];
}

/** The photo, memo or video a line stands for. Null for text, and for a file the note no longer has. */
export function mediaAt(line: string, note: MediaHolder): Media | null {
  const name = MARKER.exec(line)?.[2];
  return (name && allMedia(note).find((media) => media.name === name)) || null;
}

/** The attachments that have no place in the text. */
export function unplacedMedia(content: string, note: MediaHolder): Media[] {
  const placed = new Set(content.split('\n').map((line) => MARKER.exec(line)?.[2]));
  return allMedia(note).filter((media) => !placed.has(media.name));
}

/** The words alone, for searching, counting, copying and previews. */
export function withoutMedia(content: string): string {
  return content.includes('![') ? content.split('\n').filter((line) => !isMediaLine(line)).join('\n') : content;
}

/**
 * The content as the editor needs it: a line of text before, between and after
 * placed media, so there is always somewhere to put the cursor, and no lines for
 * files that are gone.
 */
export function openBody(content: string, note: MediaHolder): string {
  const lines: string[] = [];
  let afterMedia = true; // the start counts: a leading photo needs a line above it
  for (const line of content.split('\n')) {
    const media = isMediaLine(line);
    if (media && !mediaAt(line, note)) continue;
    if (media && afterMedia) lines.push('');
    lines.push(line);
    afterMedia = media;
  }
  if (afterMedia) lines.push('');
  return lines.join('\n');
}

/**
 * Blocks of an opened body: text, media and checklist items in the order they are
 * read. Every item is a block of its own, because its box is a real one to tap.
 * There is always something to write in on both sides of media.
 */
export function splitBody(content: string, note: MediaHolder): BodyBlock[] {
  const blocks: BodyBlock[] = [];
  let lines: string[] = [];
  let start = 0;
  let at = 0;
  const endText = () => {
    if (lines.length) blocks.push({ kind: 'text', text: lines.join('\n'), start });
    lines = [];
  };
  const endWritable = () => {
    if (!lines.length && blocks[blocks.length - 1]?.kind !== 'check') lines.push('');
    endText();
  };
  for (const line of content.split('\n')) {
    const lineStart = at;
    at += line.length + 1;
    const check = CHECK.exec(line);
    const media = check ? null : mediaAt(line, note);
    if (check) {
      endText();
      blocks.push({ kind: 'check', text: line.slice(check[0].length), start: lineStart + check[0].length, checked: check[1] !== ' ' });
    } else if (media) {
      endWritable();
      blocks.push({ kind: 'media', media });
    } else {
      if (!lines.length) start = lineStart;
      lines.push(line);
      continue;
    }
    start = at;
  }
  endWritable();
  return blocks;
}

/** The content with one block typed into. */
export function replaceBlock(content: string, block: { text: string; start: number }, text: string): string {
  return content.slice(0, block.start) + text + content.slice(block.start + block.text.length);
}

/**
 * Put media into the text at the cursor: on the cursor's own line when it is empty,
 * above the line when the cursor is at its start, below it otherwise, so a sentence
 * is never cut in two. The cursor continues in the text after it.
 */
export function placeMedia(content: string, added: Media[], cursor: number, note: MediaHolder): { content: string; cursor: number } {
  const at = Math.min(cursor, content.length);
  const lines = content.split('\n');
  const index = content.slice(0, at).split('\n').length - 1;
  const empty = !lines[index].trim();
  const atStart = at === 0 || content[at - 1] === '\n';
  const markers = added.map(lineFor);
  lines.splice(empty || atStart ? index : index + 1, empty ? 1 : 0, ...markers);
  const placed = openBody(lines.join('\n'), note);
  const last = markers[markers.length - 1];
  return { content: placed, cursor: placed.indexOf(last) + last.length + 1 };
}

/** Move a placed photo, memo or video over the nearest line of text or media. The same content when it cannot move. */
export function moveMedia(content: string, name: string, direction: 'up' | 'down', note: MediaHolder): string {
  const lines = content.split('\n');
  const from = lines.findIndex((line) => MARKER.exec(line)?.[2] === name);
  if (from < 0) return content;
  const [line] = lines.splice(from, 1);
  const step = direction === 'up' ? -1 : 1;
  let to = direction === 'up' ? from - 1 : from;
  while (lines[to] !== undefined && !lines[to].trim()) to += step;
  if (lines[to] === undefined) return content;
  lines.splice(direction === 'up' ? to : to + 1, 0, line);
  return openBody(lines.join('\n'), note);
}

/** Take a photo, memo or video out of the note, wherever it is shown. */
export function removeMedia<T extends MediaDoc>(doc: T, name: string): T {
  return {
    ...doc,
    imageUris: doc.imageUris.filter((uri) => mediaName(uri) !== name),
    audio: doc.audio.filter((memo) => mediaName(memo.uri) !== name),
    videos: doc.videos.filter((clip) => mediaName(clip.uri) !== name),
    content: doc.content.split('\n').filter((line) => MARKER.exec(line)?.[2] !== name).join('\n'),
  };
}

/** Standard markdown for an exported file, with the media next to it in ../media. */
export function exportBody(content: string, note: MediaHolder): string {
  return content.split('\n').flatMap((line) => {
    if (!isMediaLine(line)) return [line];
    const media = mediaAt(line, note);
    if (!media) return [];
    const label = media.kind === 'voice' ? media.memo.name || media.name : media.name;
    return media.kind === 'photo' ? [`![](../media/${media.name})`] : [`[${label}](../media/${media.name})`];
  }).join('\n');
}
