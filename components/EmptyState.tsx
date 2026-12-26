/**
 * What an empty place shows. Every place has a drawing of its own, in one line style,
 * and the same small sun is somewhere in each: over the open field of a free day, as
 * the seal on a letter, going down behind the graveyard.
 */
import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';
import { Text } from '../lib/typography';

export type SceneName =
  | 'field' | 'shelf' | 'sprout' | 'bench' | 'steps'
  | 'list' | 'bin' | 'box' | 'folder' | 'hourglass'
  | 'page' | 'padlock' | 'letter' | 'openLetter' | 'lens' | 'layers' | 'book'
  | 'circle' | 'flag' | 'medal' | 'summit' | 'headstone' | 'scales' | 'links';

/** `d`: the drawing on a 160 x 100 field. `sun`: its centre and size; `cut` hides what is below that line; `front` puts it over the drawing. */
type Scene = { d: string; sun: [x: number, y: number, r: number]; rays?: boolean; cut?: number; faint?: string; front?: boolean };

const GROUND = 'M14 84H146';
const SCENES: Record<SceneName, Scene> = {
  // Habits
  field: { d: 'M10 74H150M34 90h18M70 86h26M112 92h14', sun: [80, 74, 17], rays: true, cut: 74 },
  shelf: { d: 'M26 76H134M38 76v12M122 76v12M46 76V60h16v16M98 76V60h16v16', sun: [80, 65, 10] },
  sprout: { d: `${GROUND}M80 84V58M80 68c-3-10-11-14-21-13 1 9 9 15 21 13M80 62c2-9 9-13 18-12-1 8-8 13-18 12`, sun: [116, 30, 9], rays: true },
  bench: { d: `${GROUND}M48 62h64M44 50h72M54 62v22M106 62v22M54 50v12M106 50v12`, sun: [124, 28, 9] },
  steps: { d: 'M22 86h24V72h24V58h24V44h24V30h20', sun: [128, 18, 8] },
  // Tasks
  list: { d: 'M54 16h52a5 5 0 0 1 5 5v62a5 5 0 0 1-5 5H54a5 5 0 0 1-5-5V21a5 5 0 0 1 5-5M76 34h24M76 52h24M76 70h16M60 34l2.500 2.500 4.500-5M60 52l2.500 2.500 4.500-5', sun: [63, 70, 5] },
  bin: { d: `${GROUND}M60 44l5 40h30l5-40M54 44h52M74 54l1.500 20M86 54l-1.500 20M74 44v-6h12v6`, sun: [124, 74, 10], cut: 84 },
  box: { d: `${GROUND}M50 52h60v32H50zM50 52l-12-12M110 52l12-12M72 64h16`, sun: [80, 52, 15], rays: true, cut: 52 },
  folder: { d: 'M42 82V32a5 5 0 0 1 5-5h20l8 9h38a5 5 0 0 1 5 5v7M42 82l13-34h72l-13 34z', sun: [98, 38, 11], cut: 48, front: true },
  hourglass: { d: 'M58 14h44M58 88h44M63 14v10c0 14 17 18 17 27s-17 13-17 27v10M97 14v10c0 14-17 18-17 27s17 13 17 27v10', sun: [80, 79, 7] },
  // Notes
  page: { d: 'M50 14h42l18 18v56H50zM92 14v18h18M62 48h20', faint: 'M62 60h34M62 72h26', sun: [92, 48, 4.5] },
  padlock: { d: 'M54 46h52v40H54zM64 46V34a16 16 0 0 1 32 0v12M80 68v8', sun: [80, 62, 6] },
  letter: { d: 'M36 26h88v58H36zM36 28l44 32 44-32', sun: [80, 60, 9], front: true },
  openLetter: { d: 'M36 44v42h88V44M36 44l44 30 44-30M36 44l20-15M124 44l-20-15', faint: 'M56 58V14h48v44', sun: [80, 32, 8], rays: true },
  lens: { d: 'M68 24a24 24 0 1 0 0 48 24 24 0 1 0 0-48M86 66l22 21', sun: [124, 26, 9] },
  layers: { d: 'M62 34h46v52H62z', faint: 'M54 78V26h46M46 70V18h46', sun: [85, 60, 8] },
  book: { d: 'M80 44c-12-8-28-9-46-6v42c18-3 34-2 46 6 12-8 28-9 46-6V38c-18-3-34-2-46 6zM80 44v42', sun: [80, 39, 14], rays: true, cut: 39 },
  // Circles: five around one sun
  circle: { d: 'M80 10a7 7 0 1 0 0 14 7 7 0 1 0 0-14M114 35a7 7 0 1 0 0 14 7 7 0 1 0 0-14M101 75a7 7 0 1 0 0 14 7 7 0 1 0 0-14M59 75a7 7 0 1 0 0 14 7 7 0 1 0 0-14M46 35a7 7 0 1 0 0 14 7 7 0 1 0 0-14', faint: 'M90 19Q102 23 109 34M115 52Q114 65 107 73M91 84Q80 88 69 84M53 73Q46 65 45 52M51 34Q58 23 70 19', sun: [80, 52, 11], rays: true },
  // Challenges
  flag: { d: 'M8 86c30 0 38-34 72-34s42 34 72 34M80 52V16l24 8-24 9', faint: 'M30 86c18-4 26-14 36-22', sun: [122, 34, 9] },
  medal: { d: 'M62 12l12 28M98 12L86 40M74 12l6 14 6-14', faint: 'M80 40a22 22 0 1 0 0 44 22 22 0 1 0 0-44', sun: [80, 62, 9] },
  summit: { d: 'M12 86l36-44 18 21 26-37 56 60zM81 42l7 6 6-5 8 6', sun: [92, 13, 7] },
  headstone: { d: 'M10 80H150M50 80V50a15 15 0 0 1 30 0v30M59 54h12M40 88h16M92 88h22', sun: [116, 84, 14], rays: true, cut: 80 },
  scales: { d: 'M80 32v54M62 86h36M40 32h80M40 32L28 60h24zM120 32l-12 28h24zM28 60a12 7 0 0 0 24 0M108 60a12 7 0 0 0 24 0', sun: [80, 22, 8] },
  links: { d: 'M70 38H54a14 14 0 0 0 0 28h16M90 38h16a14 14 0 0 1 0 28H90', sun: [80, 52, 6] },
};

const RAYS = [0, 45, 90, 135, 180, 225, 270, 315];

export function EmptyScene({ name, ink, sun = '#F59E0B', size = 168 }: { name: SceneName; ink: string; sun?: string; size?: number }) {
  const { d, faint, cut, rays, front, sun: [x, y, r] } = SCENES[name];
  const line = { stroke: ink, strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' } as const;
  // Where the sun meets a horizon, only the part above it is drawn.
  const drop = cut === undefined ? r : cut - y;
  const half = Math.sqrt(Math.max(0, r * r - drop * drop));
  const disc = drop >= r
    ? <Circle cx={x} cy={y} r={r} fill={sun} />
    : <Path d={`M${x - half} ${y + drop}A${r} ${r} 0 ${drop > 0 ? 1 : 0} 1 ${x + half} ${y + drop}Z`} fill={sun} />;
  return (
    <Svg width={size} height={(size * 100) / 160} viewBox="0 0 160 100" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {front ? null : disc}
      {rays ? (
        <G stroke={sun} strokeWidth={2} strokeLinecap="round" opacity={0.7}>
          {RAYS.map((deg) => {
            const [dx, dy] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
            const near = r + 6;
            if (cut !== undefined && y + dy * near > cut - 2) return null;
            return <Path key={deg} d={`M${x + dx * near} ${y + dy * near}L${x + dx * (near + 5)} ${y + dy * (near + 5)}`} />;
          })}
        </G>
      ) : null}
      {faint ? <Path d={faint} {...line} opacity={0.3} strokeDasharray="1 6" /> : null}
      <Path d={d} {...line} opacity={0.55} />
      {front ? disc : null}
    </Svg>
  );
}

type EmptyTheme = { textMain: string; textSub: string; bg: string };

export function EmptyState({ scene, title, body, theme, compact = false, action, children }: {
  scene: SceneName; title: string; body?: string; theme: EmptyTheme;
  /** Smaller, for a spot inside a list or a sheet. */
  compact?: boolean;
  action?: { label: string; onPress: () => void };
  children?: React.ReactNode;
}) {
  return (
    <View style={{ alignItems: 'center', paddingHorizontal: 28, paddingTop: compact ? 18 : 52, paddingBottom: compact ? 18 : 48 }}>
      <EmptyScene name={scene} ink={theme.textSub} size={compact ? 112 : 168} />
      <Text style={{ color: theme.textMain, fontSize: compact ? 14 : 18, fontWeight: '900', letterSpacing: -0.3, textAlign: 'center', marginTop: compact ? 12 : 22 }}>{title}</Text>
      {body ? <Text style={{ color: theme.textSub, fontSize: compact ? 12 : 13.5, fontWeight: '600', lineHeight: compact ? 18 : 21, textAlign: 'center', marginTop: 7, maxWidth: 290 }}>{body}</Text> : null}
      {action ? (
        <TouchableOpacity onPress={action.onPress} activeOpacity={0.85} style={{ marginTop: 24, paddingHorizontal: 22, paddingVertical: 13, borderRadius: 13, backgroundColor: theme.textMain }}>
          <Text style={{ color: theme.bg, fontSize: 13, fontWeight: '900', letterSpacing: 0.3 }}>{action.label}</Text>
        </TouchableOpacity>
      ) : null}
      {children}
    </View>
  );
}
