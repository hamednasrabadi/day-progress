/** Full-screen photos with zoom and swipe. */
import React from 'react';
import { Modal, TouchableOpacity } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import ImageViewer from 'react-native-image-zoom-viewer';
import { Text } from '../../lib/typography';
import { ratio } from '../../lib/i18n';

export type ViewedPhotos = { uris: string[]; index: number };

export function PhotoViewer({ photos, onClose }: { photos: ViewedPhotos | null; onClose: () => void }) {
  return (
    <Modal visible={!!photos} transparent animationType="fade" onRequestClose={onClose}>
      {photos && (
        <ImageViewer imageUrls={photos.uris.map((uri) => ({ url: uri }))} index={photos.index} enableSwipeDown={true}
          // The library's own long-press menu is English only and its "save" calls an API React Native removed.
          saveToLocalByLongPress={false}
          renderIndicator={(i, total) => <Text pointerEvents="none" style={{ position: "absolute", top: 38, left: 0, right: 0, zIndex: 13, textAlign: "center", color: "#FFF", fontSize: 16 }}>{ratio(i ?? 1, total ?? 1)}</Text>}
          onSwipeDown={onClose}
          renderHeader={() => ( <TouchableOpacity style={{ position: "absolute", top: 50, right: 20, zIndex: 10, padding: 15, backgroundColor: "rgba(255,255,255,0.2)", borderRadius: 100 }} onPress={onClose}><Feather name="x" size={24} color="#FFF" /></TouchableOpacity> )}
        />
      )}
    </Modal>
  );
}
