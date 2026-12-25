/**
 * The writing area: text with photos and memos in place. A text input cannot hold a
 * picture, so the text is one input per stretch between media. A note without
 * placed media is a single input.
 */
import React, { useEffect, useRef } from 'react';
import { ScrollView, TouchableOpacity, View, type StyleProp, type TextStyle } from 'react-native';
import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { TextInput } from '../../lib/typography';
import { tr } from '../../lib/i18n';
import { persianSafeInputStyle } from '../../lib/rtl';
import { changeEnd } from '../../lib/editorHistory';
import type { Selection } from '../../lib/markdownEdit';
import { moveMedia, replaceBlock, unplacedMedia, type Media } from '../../lib/noteMedia';
import { MediaControls, PhotoBlock, VoiceBlock, type MediaTheme, type PlayerState } from './MediaBlock';
import type { ViewedPhotos } from './PhotoViewer';
import type { NotePage } from './useNoteDoc';

export function NoteBody({ page, theme, textStyle, minHeight, placeholder, placeholderColor, selectionColor, autoFocus, player, onOpenPhotos }: {
  page: NotePage;
  theme: MediaTheme;
  textStyle: StyleProp<TextStyle>;
  /** Height of an empty page, so it does not shift on every new line. */
  minHeight: number;
  placeholder: string;
  placeholderColor: string;
  selectionColor?: string;
  autoFocus?: boolean;
  player: PlayerState;
  onOpenPhotos: (photos: ViewedPhotos) => void;
}) {
  const { doc, blocks, placed } = page;
  const inputs = useRef<(React.ComponentRef<typeof TextInput> | null)[]>([]);
  const focused = useRef<number | null>(null);

  const blockAt = (offset: number) => blocks.findIndex((b) => b.kind === 'text' && offset >= b.start && offset <= b.start + b.text.length);
  const local = (selection: Selection, start: number, length: number): Selection => ({
    start: Math.min(Math.max(selection.start - start, 0), length),
    end: Math.min(Math.max(selection.end - start, 0), length),
  });
  const placedIn = placed ? blockAt(placed.end) : -1;
  // When the cursor moves to another stretch of text, an open keyboard follows it.
  useEffect(() => {
    if (!placed || placedIn < 0 || focused.current === placedIn) return;
    if (placed.focus || focused.current !== null) inputs.current[placedIn]?.focus();
  }, [placed, placedIn]);

  const act = (move: () => void) => () => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); move(); };
  const openPhoto = (uri: string) => onOpenPhotos({ uris: doc.imageUris, index: doc.imageUris.indexOf(uri) });
  const draw = (media: Media, controls: React.ReactNode) => (media.kind === 'photo'
    ? <PhotoBlock uri={media.uri} theme={theme} onPress={() => openPhoto(media.uri)} controls={controls} />
    : <VoiceBlock memo={media.memo} theme={theme} player={player} onRename={(name) => page.renameMemo(media.memo.id, name)} controls={controls} />);

  const below = unplacedMedia(doc.content, doc);
  const single = blocks.length === 1;

  return (
    <View>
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
        const last = i === blocks.length - 1;
        return (
          // No writingDirection / textAlign on purpose: an input has ONE base direction,
          // so any choice makes every paragraph jump when it flips. Persian still flows
          // right-to-left inside each line, and the reader aligns every paragraph by its
          // own direction.
          <TextInput
            key={`text-${i}`}
            ref={(input) => { inputs.current[i] = input; }}
            multiline scrollEnabled={false} autoFocus={autoFocus && last}
            style={[textStyle, { textAlignVertical: 'top', minHeight: single && !below.length ? minHeight : last ? 120 : undefined }, persianSafeInputStyle]}
            placeholder={i === 0 && !doc.content.trim() ? placeholder : undefined} placeholderTextColor={placeholderColor}
            selectionColor={selectionColor}
            value={text}
            onChangeText={(next) => page.typeContent(replaceBlock(doc.content, block, next), start + changeEnd(text, next))}
            onKeyPress={(e) => page.pressKey(e.nativeEvent.key, page.selection)}
            selection={placed && placedIn === i ? local(placed, start, text.length) : undefined}
            onFocus={() => { focused.current = i; }}
            onBlur={() => { if (focused.current === i) focused.current = null; }}
            onSelectionChange={(e) => {
              // Inputs that are not being written in report their cursor too.
              if (focused.current !== null && focused.current !== i) return;
              const { start: from, end: to } = e.nativeEvent.selection;
              page.setSelection({ start: start + from, end: start + to });
            }}
          />
        );
      })}

      {below.length > 0 && (
        <View style={{ gap: 10, marginTop: 12 }}>
          {below.map((media) => (media.kind === 'voice'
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
    </View>
  );
}
