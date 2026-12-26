import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler } from 'react-native';
import { BottomSheetBackdrop, type BottomSheetModal } from '@gorhom/bottom-sheet';
import { SHEET } from '../../lib/springs';
import type { Theme } from './shared';

/** What every bottom sheet of the Tasks tab shares: its look, and closing with Android's back button. */
export function useSheet(theme: Theme) {
  const ref = useRef<BottomSheetModal>(null);
  const [open, setOpen] = useState(false);
  // The sheet opened last hears the button first, so sheets close one by one.
  useEffect(() => {
    if (!open) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => { ref.current?.dismiss(); return true; });
    return () => back.remove();
  }, [open]);
  const backdropComponent = useCallback((props: any) => <BottomSheetBackdrop {...props} disappearsOnIndex={-1} appearsOnIndex={0} opacity={0.6} />, []);
  const sheetProps = {
    ref, backdropComponent, animationConfigs: SHEET,
    onChange: (index: number) => setOpen(index >= 0),
    backgroundStyle: { backgroundColor: theme.bg, borderRadius: 32 },
    handleIndicatorStyle: { backgroundColor: theme.border, width: 40, height: 5 },
  };
  return { ref, sheetProps };
}
