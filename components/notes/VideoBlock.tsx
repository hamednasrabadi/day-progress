/**
 * A video inside a note. One recorded in the app is a circle with its progress around
 * it; one from the gallery keeps its own shape and the system's controls. Only a still
 * is shown until it is tapped: a phone can decode just a few videos at once.
 */
import React, { useEffect, useState } from 'react';
import { TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useEvent, useEventListener } from 'expo';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import { getThumbnailAsync, type VideoThumbnailsResult } from 'expo-video-thumbnails';
import Svg, { Circle } from 'react-native-svg';
import type { VideoClip } from '../../store/useAppStore';
import { Text } from '../../lib/typography';
import { num, tr } from '../../lib/i18n';
import type { MediaTheme, PlayerState } from './MediaBlock';

const RING = 3;

// Stills are made again after a restart: they live in the cache and are no part of the note.
const stills = new Map<string, Promise<VideoThumbnailsResult | null>>();

function useStill(uri: string): VideoThumbnailsResult | null {
  const [still, setStill] = useState<VideoThumbnailsResult | null>(null);
  useEffect(() => {
    let here = true;
    if (!stills.has(uri)) {
      stills.set(uri, getThumbnailAsync(uri, { time: 0, quality: 0.7 }).catch(() => { stills.delete(uri); return null; }));
    }
    stills.get(uri)?.then((made) => { if (here) setStill(made); });
    return () => { here = false; };
  }, [uri]);
  return still;
}

/** A thin circle that fills clockwise from the top. `size` is its outer width. */
export function Ring({ size, progress, color, track }: { size: number; progress: number; color: string; track: string }) {
  const r = (size - RING) / 2;
  const length = 2 * Math.PI * r;
  const circle = { cx: size / 2, cy: size / 2, r, strokeWidth: RING, fill: 'none' };
  return (
    <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }} pointerEvents="none">
      <Circle {...circle} stroke={track} />
      {progress > 0 ? <Circle {...circle} stroke={color} strokeLinecap="round" strokeDasharray={`${length}`} strokeDashoffset={length * (1 - Math.min(1, progress))} /> : null}
    </Svg>
  );
}

/** Plays from the start as soon as it is there. A tap on the circle pauses it. */
function RoundPlayer({ uri, size, ring, track, onEnd }: { uri: string; size: number; ring: string; track: string; onEnd?: () => void }) {
  const inner = size - RING * 4;
  const player = useVideoPlayer(uri, (p) => { p.timeUpdateEventInterval = 0.1; p.loop = !onEnd; });
  useEffect(() => { player.play(); }, [player]);
  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: true });
  const [progress, setProgress] = useState(0);
  useEventListener(player, 'timeUpdate', ({ currentTime }) => { if (player.duration > 0) setProgress(currentTime / player.duration); });
  useEventListener(player, 'playToEnd', () => onEnd?.());
  return (
    <TouchableOpacity
      activeOpacity={0.9} onPress={() => { if (isPlaying) player.pause(); else player.play(); }}
      accessibilityRole="button" accessibilityLabel={isPlaying ? tr('Pause') : tr('Play')}
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
    >
      <Ring size={size} progress={progress} color={ring} track={track} />
      <View style={{ width: inner, height: inner, borderRadius: inner / 2, overflow: 'hidden' }}>
        {/* A texture is clipped to the circle; Android's default surface is not. */}
        <VideoView player={player} nativeControls={false} contentFit="cover" surfaceType="textureView" style={{ width: inner, height: inner }} />
      </View>
      {isPlaying ? null : <PlayMark />}
    </TouchableOpacity>
  );
}

function FilmPlayer({ uri, onEnd }: { uri: string; onEnd: () => void }) {
  const player = useVideoPlayer(uri);
  useEffect(() => { player.play(); }, [player]);
  useEventListener(player, 'playToEnd', onEnd);
  return <VideoView player={player} nativeControls contentFit="contain" style={{ width: '100%', height: '100%', backgroundColor: '#000' }} />;
}

function PlayMark({ small }: { small?: boolean }) {
  const size = small ? 34 : 52;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', width: size, height: size, borderRadius: size / 2, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' }}>
      <Feather name="play" size={small ? 15 : 22} color="#FFF" style={{ marginLeft: small ? 2 : 3 }} />
    </View>
  );
}

function Duration({ text }: { text: string }) {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', bottom: 8, right: 8, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 8, backgroundColor: 'rgba(0,0,0,0.55)' }}>
      <Text style={{ color: '#FFF', fontSize: 11, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{num(text)}</Text>
    </View>
  );
}

export function VideoBlock({ clip, accent, theme, player, controls, thumb }: {
  clip: VideoClip;
  accent: string;
  theme: MediaTheme;
  /** Shared with the voice memos of the page, so one thing plays at a time. */
  player: PlayerState;
  controls?: React.ReactNode;
  /** The width in a list. There a video from the gallery is only a still, and its entry opens instead. */
  thumb?: number;
}) {
  const still = useStill(clip.uri);
  const [started, setStarted] = useState(false);
  const playing = started && player.activeAudioUri === clip.uri;
  const start = () => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setStarted(true); player.setActiveAudioUri(clip.uri); };
  const end = () => setStarted(false);

  if (clip.round) {
    const size = thumb ?? 220;
    const inner = size - RING * 4;
    return (
      <View>
        <View style={{ alignSelf: thumb ? 'flex-start' : 'center' }}>
          {playing ? <RoundPlayer uri={clip.uri} size={size} ring={accent} track={theme.border} onEnd={end} /> : (
            <TouchableOpacity activeOpacity={0.85} onPress={start} accessibilityRole="button" accessibilityLabel={`${tr('Video note')} ${num(clip.duration)}`} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
              <Ring size={size} progress={0} color={accent} track={theme.border} />
              <Image source={still ? { uri: still.uri } : null} contentFit="cover" style={{ width: inner, height: inner, borderRadius: inner / 2, backgroundColor: theme.border }} />
              <PlayMark small={!!thumb} />
            </TouchableOpacity>
          )}
        </View>
        <Text style={{ alignSelf: thumb ? 'flex-start' : 'center', width: thumb, textAlign: 'center', marginTop: 6, color: theme.textSub, fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{num(clip.duration)}</Text>
        {controls}
      </View>
    );
  }

  const frame = thumb
    ? { width: thumb, height: thumb, borderRadius: 12 }
    // Upright videos are cropped a little, so one does not fill more than the screen.
    : { width: '100%' as const, aspectRatio: still ? Math.min(2.4, Math.max(0.75, still.width / still.height)) : 16 / 9, borderRadius: 14 };
  return (
    <View>
      <View style={[frame, { overflow: 'hidden', backgroundColor: theme.border }]}>
        {playing ? <FilmPlayer uri={clip.uri} onEnd={end} /> : (
          <TouchableOpacity activeOpacity={0.85} disabled={!!thumb} onPress={start} accessibilityRole="button" accessibilityLabel={`${tr('Video')} ${num(clip.duration)}`} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <Image source={still ? { uri: still.uri } : null} contentFit="cover" style={{ position: 'absolute', width: '100%', height: '100%' }} />
            <PlayMark small={!!thumb} />
            <Duration text={clip.duration} />
          </TouchableOpacity>
        )}
      </View>
      {controls}
    </View>
  );
}

/** What was just recorded, over and over until it is kept or taken again. */
export function RoundPreview(props: { uri: string; size: number; ring: string; track: string }) {
  return <RoundPlayer {...props} />;
}
