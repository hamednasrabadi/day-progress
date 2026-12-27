/**
 * "Did you do it?" once a deadline has passed without a tick, because people forget
 * to tick things off. Used by task promises and by the Pact.
 */
import React from 'react';
import { Modal, TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { tr } from '../lib/i18n';
import { rtlTextStyle } from '../lib/rtl';
import { hexToRgba } from '../lib/timelineTheme';
import { Text } from '../lib/typography';

type SheetTheme = { bg: string; surface: string; border: string; textMain: string; textSub: string; success: string };

export function DeadlineCheck({ visible, theme, color, icon, kicker, title, details = [], question, onYes, onNo, onLater }: {
  visible: boolean; theme: SheetTheme; color: string; icon: keyof typeof Feather.glyphMap;
  kicker: string; title: string; question: string;
  /** What exactly is asked about, a line each, when it is more than the title. */
  details?: string[];
  onYes: () => void; onNo: () => void; onLater: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onLater}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', alignItems: 'center', padding: 24 }}>
        <View style={{ backgroundColor: theme.surface, width: '100%', maxWidth: 360, borderRadius: 24, padding: 24, borderWidth: 1, borderColor: theme.border }}>
          <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: hexToRgba(color, 0.15), justifyContent: 'center', alignItems: 'center', marginBottom: 16 }}>
            <Feather name={icon} size={24} color={color} />
          </View>
          <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 1.5, marginBottom: 8 }}>{kicker}</Text>
          <Text style={[{ color: theme.textMain, fontSize: 19, fontWeight: '900', marginBottom: 10 }, rtlTextStyle(title)]} numberOfLines={3}>{title}</Text>
          {details.map(line => (
            <Text key={line} style={[{ color: theme.textMain, fontSize: 14, fontWeight: '600', lineHeight: 21, marginBottom: 6 }, rtlTextStyle(line)]}>{line}</Text>
          ))}
          <Text style={{ color: theme.textSub, fontSize: 14, lineHeight: 21, marginTop: details.length ? 6 : 0, marginBottom: 22 }}>{question}</Text>
          <TouchableOpacity onPress={onYes} style={{ paddingVertical: 14, borderRadius: 12, alignItems: 'center', backgroundColor: theme.success, marginBottom: 10 }}>
            <Text style={{ color: '#FFF', fontWeight: '900', fontSize: 14 }}>{tr('Yes — I completed it')}</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={onNo} style={{ paddingVertical: 14, borderRadius: 12, alignItems: 'center', backgroundColor: theme.bg, borderWidth: 1, borderColor: theme.border, marginBottom: 6 }}>
            <Text style={{ color: theme.textMain, fontWeight: '800', fontSize: 14 }}>{tr("No — I didn't")}</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={onLater} style={{ paddingVertical: 10, alignItems: 'center' }}>
            <Text style={{ color: theme.textSub, fontWeight: '700', fontSize: 13 }}>{tr('Ask me later')}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}
