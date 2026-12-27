/**
 * A long list inside a bottom sheet (BottomSheetModal): only the rows near the screen exist, and the
 * sheet still follows the finger when the list is at its top. A sheet makes it only while it is open.
 */
import React from 'react';
import { useBottomSheetScrollableCreator } from '@gorhom/bottom-sheet';
import { FlashList, type FlashListProps } from '@shopify/flash-list';

export function SheetList<Row>(props: Omit<FlashListProps<Row>, 'renderScrollComponent'>) {
  const renderScrollComponent = useBottomSheetScrollableCreator();
  return <FlashList showsVerticalScrollIndicator={false} {...props} renderScrollComponent={renderScrollComponent} />;
}
