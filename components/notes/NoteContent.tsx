/** A whole note to read: the text with its photos, memos and videos in place, the rest below. */
import React from 'react';
import { mediaAt, unplacedMedia, type MediaHolder } from '../../lib/noteMedia';
import { MarkdownContent } from './MarkdownContent';
import { PhotoBlock, VoiceBlock, type PlayerState } from './MediaBlock';
import { NoteAttachments } from './NoteAttachments';
import type { ViewedPhotos } from './PhotoViewer';
import type { Theme } from './shared';
import { VideoBlock } from './VideoBlock';

export function NoteContent({ note, accent, theme, player, onOpenPhotos, onToggleCheckbox, onPressText }: {
  note: MediaHolder & { content: string };
  accent: string;
  theme: Theme;
  player: PlayerState;
  onOpenPhotos: (photos: ViewedPhotos) => void;
  onToggleCheckbox?: (lineIndex: number) => void;
  /** Gets the place in the content that was tapped. */
  onPressText?: (offset: number) => void;
}) {
  const uris = note.imageUris ?? [];
  const openPhoto = (uri: string) => onOpenPhotos({ uris, index: uris.indexOf(uri) });
  return (
    <>
      <MarkdownContent
        text={note.content} accent={accent} color={theme.focusText} theme={theme} onToggleCheckbox={onToggleCheckbox} onPressText={onPressText}
        renderMediaLine={(line) => {
          const media = mediaAt(line, note);
          if (!media) return null; // its file is gone
          if (media.kind === 'photo') return <PhotoBlock uri={media.uri} theme={theme} onPress={() => openPhoto(media.uri)} />;
          if (media.kind === 'video') return <VideoBlock clip={media.clip} accent={accent} theme={theme} player={player} />;
          return <VoiceBlock memo={media.memo} theme={theme} player={player} />;
        }}
      />
      <NoteAttachments media={unplacedMedia(note.content, note)} accent={accent} theme={theme} player={player} onOpenPhoto={openPhoto} />
    </>
  );
}
