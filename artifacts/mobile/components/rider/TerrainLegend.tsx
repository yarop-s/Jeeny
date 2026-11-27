import React, { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { TERRAIN_COLORS } from '@/src/engine/terrain';
import { dirProps, useCopy } from './kit';

const ITEMS = [['gentle', 'gentleClimb'], ['moderate', 'moderateClimb'], ['steep', 'steepClimb']] as const;

/** Outside the map: exactly three terrain bands on one line, in the active language. */
export const TerrainLegend = memo(function TerrainLegend() {
  const c = useColors();
  const { t, ar } = useCopy();
  return (
    <View {...dirProps(ar)} testID="terrain-legend" style={styles.wrap}>
      {ITEMS.map(([band, key]) => (
        <View key={band} testID={`terrain-legend-${band}`} style={styles.item}>
          <View testID={`terrain-dot-${band}`} style={[styles.swatch, { backgroundColor: TERRAIN_COLORS[band] }]} />
          <Text numberOfLines={1} style={[styles.label, { color: c.slateSoft, writingDirection: ar ? 'rtl' : 'ltr' }]}>{t(key)}</Text>
        </View>
      ))}
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'nowrap', alignItems: 'center', justifyContent: 'center', height: 22, gap: 14 },
  item: { flexDirection: 'row', alignItems: 'center', flexShrink: 1, gap: 5 },
  swatch: { width: 8, height: 8, borderRadius: 4, flexShrink: 0 },
  label: { fontSize: 12, fontWeight: '600', flexShrink: 1 },
});
