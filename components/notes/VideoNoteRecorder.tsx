/**
 * Records a video note: a circle, up to a minute, in the page's own colors. It is shown
 * once more before it goes into the note. The file is a normal upright video; the circle
 * is only how Dawn draws it.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Linking, Modal, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions, useMicrophonePermissions, type CameraType } from 'expo-camera';
import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import Svg, { Path } from 'react-native-svg';
import { Text } from '../../lib/typography';
import { tr } from '../../lib/i18n';
import type { MediaTheme } from './MediaBlock';
import { formatSeconds } from './shared';
import { Ring, RoundPreview } from './VideoBlock';

const LONGEST = 60;
const RECORD = '#E5484D';

export type VideoTake = { uri: string; seconds: number };

export function VideoNoteRecorder({ visible, theme, accent, onKeep, onClose }: {
  visible: boolean; theme: MediaTheme; accent: string; onKeep: (take: VideoTake) => void; onClose: () => void;
}) {
  return (
    <Modal visible={visible} animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      {visible ? <Recorder theme={theme} accent={accent} onKeep={onKeep} onClose={onClose} /> : null}
    </Modal>
  );
}

function Recorder({ theme, accent, onKeep, onClose }: { theme: MediaTheme; accent: string; onKeep: (take: VideoTake) => void; onClose: () => void }) {
  const { width, height } = useWindowDimensions();
  const size = Math.round(Math.min(width - 48, height * 0.5, 360));
  const [cameraAccess, askCamera] = useCameraPermissions();
  const [microphoneAccess, askMicrophone] = useMicrophonePermissions();
  const allowed = !!cameraAccess?.granted && !!microphoneAccess?.granted;
  const refused = (cameraAccess && !cameraAccess.granted && !cameraAccess.canAskAgain) || (microphoneAccess && !microphoneAccess.granted && !microphoneAccess.canAskAgain);
  // Asked once, one after the other: Android drops a second question while the first is open.
  const asked = useRef(false);
  useEffect(() => {
    if (asked.current || !cameraAccess || !microphoneAccess) return;
    asked.current = true;
    (async () => {
      if (!cameraAccess.granted) await askCamera();
      if (!microphoneAccess.granted) await askMicrophone();
    })().catch((e) => console.warn('[notes] camera permission failed', e));
  }, [cameraAccess, microphoneAccess, askCamera, askMicrophone]);

  const camera = useRef<CameraView>(null);
  const [facing, setFacing] = useState<CameraType>('front');
  const [ready, setReady] = useState(false);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [take, setTake] = useState<VideoTake | null>(null);
  const gone = useRef(false);
  useEffect(() => { gone.current = false; return () => { gone.current = true; }; }, []);
  useEffect(() => {
    if (startedAt === null) return;
    const timer = setInterval(() => setElapsed((Date.now() - startedAt) / 1000), 100);
    return () => clearInterval(timer);
  }, [startedAt]);

  const record = async () => {
    if (!camera.current || !ready || startedAt !== null) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const from = Date.now();
    setElapsed(0);
    setStartedAt(from);
    try {
      const video = await camera.current.recordAsync({ maxDuration: LONGEST });
      if (video && !gone.current) setTake({ uri: video.uri, seconds: Math.min(LONGEST, Math.max(1, Math.round((Date.now() - from) / 1000))) });
    } catch (e) {
      // Stopped before the first picture was written: there is nothing to keep.
      console.warn('[notes] video note failed', e);
    }
    if (!gone.current) setStartedAt(null);
  };
  const stop = () => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); camera.current?.stopRecording(); };

  const button = (icon: 'x' | 'refresh-cw' | 'rotate-ccw', label: string, onPress: () => void, shown = true) => (
    <TouchableOpacity onPress={onPress} disabled={!shown} accessibilityRole="button" accessibilityLabel={label} style={{ width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, opacity: shown ? 1 : 0 }}>
      <Feather name={icon} size={20} color={theme.textMain} />
    </TouchableOpacity>
  );

  const picture = size - 12;
  const half = size / 2;
  const hole = picture / 2;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg, alignItems: 'center', justifyContent: 'center', gap: 28 }}>
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        {take ? <RoundPreview uri={take.uri} size={size} ring={accent} track={theme.border} /> : (
          <>
            {allowed ? (
              <CameraView
                ref={camera} mode="video" facing={facing} mirror videoQuality="480p" videoBitrate={1_500_000}
                onCameraReady={() => setReady(true)} style={{ width: picture, height: picture }}
              />
            ) : <View style={{ width: picture, height: picture, backgroundColor: theme.border }} />}
            {/* Android draws the camera on a surface of its own that ignores rounded corners,
                so the circle is a hole in the page. */}
            <Svg width={size} height={size} style={{ position: 'absolute' }} pointerEvents="none">
              <Path fill={theme.bg} fillRule="evenodd" d={`M0 0H${size}V${size}H0Z M${half - hole} ${half}a${hole} ${hole} 0 1 0 ${picture} 0a${hole} ${hole} 0 1 0 ${-picture} 0Z`} />
            </Svg>
            <Ring size={size} progress={startedAt === null ? 0 : elapsed / LONGEST} color={RECORD} track={theme.border} />
          </>
        )}
      </View>

      <Text style={{ color: theme.textMain, fontSize: 20, fontWeight: '800', fontVariant: ['tabular-nums'] }}>
        {formatSeconds(take ? take.seconds : startedAt === null ? 0 : Math.floor(elapsed))}
      </Text>

      {refused && !allowed ? (
        <View style={{ paddingHorizontal: 36, alignItems: 'center', gap: 14 }}>
          <Text style={{ color: theme.textSub, fontSize: 14, lineHeight: 22, textAlign: 'center' }}>{tr('A video note needs the camera and the microphone. You can allow both in the phone settings.')}</Text>
          <TouchableOpacity onPress={() => Linking.openSettings()} style={{ paddingHorizontal: 20, paddingVertical: 11, borderRadius: 100, backgroundColor: theme.textMain }}>
            <Text style={{ color: theme.bg, fontSize: 14, fontWeight: '800' }}>{tr('Open settings')}</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 32 }}>
        {button('x', tr('Close'), onClose)}
        {take ? (
          <TouchableOpacity onPress={() => onKeep(take)} accessibilityRole="button" accessibilityLabel={tr('Add to the note')} style={{ width: 76, height: 76, borderRadius: 38, alignItems: 'center', justifyContent: 'center', backgroundColor: accent }}>
            <Feather name="check" size={30} color="#FFF" />
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            onPress={startedAt === null ? record : stop} disabled={!allowed || !ready} accessibilityRole="button" accessibilityLabel={startedAt === null ? tr('Record a video note') : tr('Stop recording')}
            style={{ width: 76, height: 76, borderRadius: 38, borderWidth: 4, borderColor: theme.textMain, alignItems: 'center', justifyContent: 'center', opacity: allowed && ready ? 1 : 0.35 }}
          >
            <View style={startedAt === null ? { width: 58, height: 58, borderRadius: 29, backgroundColor: RECORD } : { width: 28, height: 28, borderRadius: 7, backgroundColor: RECORD }} />
          </TouchableOpacity>
        )}
        {take
          ? button('rotate-ccw', tr('Record again'), () => { setTake(null); setReady(false); setElapsed(0); })
          // Turning the camera around ends a recording on Android.
          : button('refresh-cw', tr('Turn the camera around'), () => { setReady(false); setFacing((f) => (f === 'front' ? 'back' : 'front')); }, startedAt === null && allowed)}
      </View>
    </SafeAreaView>
  );
}
