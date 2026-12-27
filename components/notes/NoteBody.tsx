/**
 * The writing area: formatted text with checkboxes, photos, memos and videos in place.
 * A text input cannot hold any of those, so the text is one input per stretch between
 * them, and one per checklist item. The empty page below belongs to it too: a tap there
 * goes on writing after the last word.
 */
import React, { useEffect, useRef } from 'react';
import { Pressable, ScrollView, TouchableOpacity, View, type StyleProp, type TextStyle } from 'react-native';
import { KeyboardController } from 'react-native-keyboard-controller';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import type { TextInput } from '../../lib/typography';
import { tr } from '../../lib/i18n';
import { inputAlignFor, inputIsRtl, persianSafeInputStyle, rowFor } from '../../lib/rtl';
import { changeEnd } from '../../lib/editorHistory';
import type { Selection } from '../../lib/markdownEdit';
import { lineDirectionText } from '../../lib/notesRichText';
import { moveMedia, replaceBlock, unplacedMedia, type Media } from '../../lib/noteMedia';
import { LiveInput } from './LiveInput';
import { MediaControls, PhotoBlock, VoiceBlock, type MediaTheme, type PlayerState } from './MediaBlock';
import type { ViewedPhotos } from './PhotoViewer';
import type { NotePage } from './useNoteDoc';
import { VideoBlock } from './VideoBlock';

/** The part of a selection that is inside one block. */
const local = (selection: Selection, start: number, length: number): Selection => ({
  start: Math.min(Math.max(selection.start - start, 0), length),
  end: Math.min(Math.max(selection.end - start, 0), length),
});

export function NoteBody({ page, theme, accent, textStyle, minHeight, placeholder, placeholderColor, player, onOpenPhotos }: {
  page: NotePage;
  theme: MediaTheme;
  /** Bullets, links, ticked boxes and the cursor. */
  accent: string;
  textStyle: StyleProp<TextStyle>;
  /** Height of an empty page, so it does not shift on every new line. */
  minHeight: number;
  placeholder: string;
  placeholderColor: string;
  player: PlayerState;
  onOpenPhotos: (photos: ViewedPhotos) => void;
}) {
  const { doc, blocks, placed } = page;
  const inputs = useRef<(React.ComponentRef<typeof TextInput> | null)[]>([]);
  const focused = useRef<number | null>(null);

  const blockAt = (offset: number) => blocks.findIndex((b) => b.kind !== 'media' && offset >= b.start && offset <= b.start + b.text.length);
  const placedIn = placed ? blockAt(placed.end) : -1;
  // `placed` is new for every move; the blocks to look in are the ones it was made for.
  const drawn = useRef(blocks);
  useEffect(() => { drawn.current = blocks; }, [blocks]);
  // When the cursor moves to another stretch of text, an open keyboard follows it.
  useEffect(() => {
    const block = drawn.current[placedIn];
    const input = inputs.current[placedIn];
    if (!placed || !input || !block || block.kind === 'media') return;
    if (focused.current !== placedIn) {
      if (placed.focus || focused.current !== null) input.focus();
    } else if (placed.focus && !KeyboardController.isVisible()) {
      // Closed with the Back button: the input still counts as focused and would ignore focus().
      input.blur();
      input.focus();
    }
    // Commands run before the new text is drawn, so the cursor waits a frame for it.
    const { start, end } = local(placed, block.start, block.text.length);
    requestAnimationFrame(() => inputs.current[placedIn]?.setSelection(start, end));
  }, [placed, placedIn]);
  // Some keyboards report a deleted letter and then the key: that Backspace had its letter.
  const typedAt = useRef(0);

  const act = (move: () => void) => () => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); move(); };
  const openPhoto = (uri: string) => onOpenPhotos({ uris: doc.imageUris, index: doc.imageUris.indexOf(uri) });
  const draw = (media: Media, controls: React.ReactNode) => {
    if (media.kind === 'photo') return <PhotoBlock uri={media.uri} theme={theme} onPress={() => openPhoto(media.uri)} controls={controls} />;
    if (media.kind === 'video') return <VideoBlock clip={media.clip} accent={accent} theme={theme} player={player} controls={controls} />;
    return <VoiceBlock memo={media.memo} theme={theme} player={player} onRename={(name) => page.renameMemo(media.memo.id, name)} controls={controls} />;
  };

  const below = unplacedMedia(doc.content, doc);
  const single = blocks.length === 1;

  return (
    <View style={{ flexGrow: 1 }}>
      {blocks.map((block, i) => {
        if (block.kind === 'media') {
          const { name } = block.media;
          const can = (direction: 'up' | 'down') => (moveMedia(doc.content, name, direction, doc) === doc.content ? undefined : act(() => page.moveMedia(name, direction)));
          return (
            <View key={name} style={{ marginVertical: 4 }}>
              {draw(block.media, <MediaControls theme={theme} onUp={can('up')} onDown={can('down')} onRemove={act(() => page.removeMedia(name))} />)}
            </View>
          );
        }
        const { start, text } = block;
        const check = block.kind === 'check';
        // An item is one paragraph, so it can follow its own direction, box included.
        const rtl = check && inputIsRtl(lineDirectionText(text));
        return (
          // One key and one shape for text and items: turning a line into an item keeps
          // its input, and with it the keyboard.
          <View key={`words-${i}`} style={check ? { flexDirection: rowFor(rtl), alignItems: 'flex-start', gap: 12 } : null}>
            {check ? (
              <TouchableOpacity
                onPress={act(() => page.toggleCheck(block))} hitSlop={{ top: 6, bottom: 6, left: 10, right: 6 }}
                accessibilityRole="checkbox" accessibilityState={{ checked: block.checked }} accessibilityLabel={text || tr('Checklist')}
                style={{ height: 34, justifyContent: 'center' }}
              >
                <Feather name={block.checked ? 'check-square' : 'square'} size={20} color={block.checked ? accent : theme.textSub} />
              </TouchableOpacity>
            ) : null}
            {/* Text gets no writingDirection / textAlign on purpose: an input has ONE base
                direction, so any choice makes every paragraph jump when it flips. Persian
                still flows right-to-left inside each line, and the reader aligns every
                paragraph by its own direction. */}
            <LiveInput
              ref={(input) => { inputs.current[i] = input; }}
              text={text} theme={{ textMain: check && block.checked ? theme.textSub : theme.textMain, textSub: theme.textSub, accent }}
              multiline scrollEnabled={false}
              style={[
                textStyle, { textAlignVertical: 'top', paddingVertical: 2, paddingHorizontal: 0 }, persianSafeInputStyle,
                check
                  ? { flex: 1, color: block.checked ? theme.textSub : theme.textMain, textAlign: inputAlignFor(rtl), writingDirection: rtl ? 'rtl' : 'ltr', textDecorationLine: block.checked ? 'line-through' : 'none' }
                  : { minHeight: single && !below.length ? minHeight : undefined },
              ]}
              placeholder={i === 0 && !doc.content.trim() ? placeholder : undefined} placeholderTextColor={placeholderColor}
              selectionColor={accent}
              // Enter in an item makes the next one; the item itself never holds a line break.
              submitBehavior={check ? 'submit' : 'newline'} onSubmitEditing={check ? page.breakItem : undefined}
              onChangeText={(next) => { typedAt.current = Date.now(); page.typeContent(replaceBlock(doc.content, block, next), start + changeEnd(text, next)); }}
              onKeyPress={({ nativeEvent: { key } }) => {
                if (key === 'Backspace') { if (Date.now() - typedAt.current > 60) page.backspace(i); } else if (!check) page.pressKey(key, page.selection);
              }}
              onFocus={() => { focused.current = i; }}
              onBlur={() => { if (focused.current === i) focused.current = null; }}
              onSelectionChange={(e) => {
                // Inputs that are not being written in report their cursor too.
                if (focused.current !== null && focused.current !== i) return;
                const { start: from, end: to } = e.nativeEvent.selection;
                page.setSelection({ start: start + from, end: start + to });
              }}
            />
          </View>
        );
      })}

      {below.length > 0 && (
        <View style={{ gap: 10, marginTop: 12 }}>
          {below.map((media) => (media.kind !== 'photo'
            ? <View key={media.name}>{draw(media, <MediaControls theme={theme} onUp={act(() => page.placeAtEnd(media))} onRemove={act(() => page.removeMedia(media.name))} />)}</View>
            : null))}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" contentContainerStyle={{ gap: 10 }}>
            {below.map((media) => (media.kind === 'photo'
              ? (
                <View key={media.name} style={{ width: 120 }}>
                  <TouchableOpacity activeOpacity={0.85} onPress={() => openPhoto(media.uri)} accessibilityRole="imagebutton" accessibilityLabel={tr('Photo')}>
                    <Image source={{ uri: media.uri }} contentFit="cover" style={{ width: 120, height: 120, borderRadius: 14, backgroundColor: theme.border }} />
                  </TouchableOpacity>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <TouchableOpacity onPress={act(() => page.placeAtEnd(media))} accessibilityRole="button" accessibilityLabel={tr('Move into the text')} style={{ width: 44, height: 36, alignItems: 'center', justifyContent: 'center' }}><Feather name="corner-left-up" size={16} color={theme.textSub} /></TouchableOpacity>
                    <TouchableOpacity onPress={act(() => page.removeMedia(media.name))} accessibilityRole="button" accessibilityLabel={tr('Remove')} style={{ width: 44, height: 36, alignItems: 'center', justifyContent: 'center' }}><Feather name="x" size={18} color={theme.textSub} /></TouchableOpacity>
                  </View>
                </View>
              ) : null))}
          </ScrollView>
        </View>
      )}
      <Pressable onPress={page.focusEnd} accessibilityRole="button" accessibilityLabel={tr('Keep writing')} style={{ flexGrow: 1, minHeight: 120 }} />
    </View>
  );
}
