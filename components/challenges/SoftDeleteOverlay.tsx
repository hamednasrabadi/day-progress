/** Asked before something is erased for good. */
import React from 'react';
import { Modal, StatusBar, TouchableOpacity, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { tr } from '../../lib/i18n';
import { isRtl } from '../../lib/rtl';
import { hexToRgba, type Theme } from '../../lib/timelineTheme';
import { Text } from '../../lib/typography';
import { L1_COLOR } from './text';

export const SoftDeleteOverlay = ({ visible, title, subtitle, confirmLabel, cancelLabel, onConfirm, onCancel, theme }: { visible: boolean; title: string; subtitle?: string; confirmLabel: string; cancelLabel: string; onConfirm: () => void; onCancel: () => void; theme: Theme; }) => {
  const isDark = theme.isDark;
  // A transparent RN Modal — NOT a zIndex overlay. A plain absolute view rendered at the
  // screen root sat BENEATH the detail / edit / trash Modals (each presents in its own
  // native window, which no zIndex can beat), so the confirmation was invisible until you
  // backed out of those. As a Modal it always presents on top of whatever triggered it.
  // animationType="fade" keeps the soft fade the old Animated.View had.
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onCancel}>
      <View style={{ flex: 1, backgroundColor: isDark ? 'rgba(0,0,0,0.93)' : 'rgba(255,255,255,0.94)', justifyContent: 'center', alignItems: 'center', padding: 44 }}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <Text style={{ fontSize: 10, fontWeight: '900', letterSpacing: 2, color: theme.textSub, marginBottom: 22 }}>{tr('HOLD ON')}</Text>
      <Text
        style={{
          fontSize: 19, fontWeight: '800', color: theme.textMain,
          textAlign: 'center', letterSpacing: -0.3,
          marginBottom: subtitle ? 10 : 34,
          writingDirection: isRtl(title) ? 'rtl' : 'ltr',
        }}
      >
        {title}
      </Text>
      {subtitle && <Text style={{ fontSize: 13, color: theme.textSub, fontWeight: '500', textAlign: 'center', lineHeight: 20, marginBottom: 34 }}>{subtitle}</Text>}
      <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy); onConfirm(); }} style={{ marginBottom: 18, paddingHorizontal: 34, paddingVertical: 14, borderWidth: 1, borderColor: hexToRgba(L1_COLOR, 0.4), borderRadius: 12 }}><Text style={{ color: L1_COLOR, fontSize: 13, fontWeight: '800', letterSpacing: 1 }}>{confirmLabel}</Text></TouchableOpacity>
      <TouchableOpacity onPress={onCancel} hitSlop={{ top: 15, bottom: 15, left: 30, right: 30 }}><Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '700' }}>{cancelLabel}</Text></TouchableOpacity>
      </View>
    </Modal>
  );
};
