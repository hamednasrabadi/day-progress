/** The Notes tab's yes / no question. Render it only while there is one to ask. */
import React from 'react';
import { Modal, TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '../../lib/typography';
import { tr } from '../../lib/i18n';
import { artAccent, hexToRgba, type Theme } from './shared';

export type ConfirmRequest = { title: string; message: string; label: string; isSuccess?: boolean; onConfirm: () => void };

export const ConfirmModal = ({ title, message, label, isSuccess = false, onConfirm, onCancel, theme }: ConfirmRequest & { onCancel: () => void; theme: Theme }) => (
  <Modal visible transparent animationType="fade" onRequestClose={onCancel}>
    <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.7)", justifyContent: "center", alignItems: "center", padding: 24 }}>
      <View style={{ backgroundColor: theme.surface, width: "100%", maxWidth: 340, borderRadius: 24, padding: 24, borderWidth: 1, borderColor: theme.border }}>
        <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: isSuccess ? hexToRgba(artAccent, 0.15) : hexToRgba(theme.danger, 0.15), justifyContent: "center", alignItems: "center", marginBottom: 16 }}>
          <Feather name={isSuccess ? "unlock" : "alert-triangle"} size={24} color={isSuccess ? artAccent : theme.danger} />
        </View>
        <Text style={{ color: theme.textMain, fontSize: 20, fontWeight: "900", marginBottom: 8 }}>{title}</Text>
        <Text style={{ color: theme.textSub, fontSize: 14, lineHeight: 22, marginBottom: 24 }}>{message}</Text>
        <View style={{ flexDirection: "row", gap: 12 }}>
          <TouchableOpacity onPress={onCancel} style={{ flex: 1, paddingVertical: 14, borderRadius: 12, alignItems: "center", backgroundColor: theme.bg, borderWidth: 1, borderColor: theme.border }}>
            <Text style={{ color: theme.textMain, fontWeight: "800", fontSize: 14 }}>{tr('Cancel')}</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={onConfirm} style={{ flex: 1, paddingVertical: 14, borderRadius: 12, alignItems: "center", backgroundColor: isSuccess ? artAccent : theme.danger }}>
            <Text style={{ color: "#FFF", fontWeight: "900", fontSize: 14 }}>{label}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  </Modal>
);
