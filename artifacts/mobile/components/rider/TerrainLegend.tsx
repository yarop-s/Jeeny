import React, { memo } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { TERRAIN_COLORS } from '@/src/engine/terrain';

const ITEMS = [
  ['gentle', 'طلعة خفيفة'],
  ['moderate', 'طلعة متوسطة'],
  ['steep', 'طلعة شديدة'],
] as const;

/** Outside the map: never obscures markers, map controls, or attribution. */
export const TerrainLegend = memo(function TerrainLegend() {
  const c = useColors();
  return (
    <View {...(Platform.OS === 'web' ? { dir: 'rtl' } as object : {})} testID="terrain-legend" style={[styles.wrap, Platform.OS !== 'web' && { direction: 'rtl' }]}>
      {ITEMS.map(([band, label]) => (
        <View key={band} testID={`terrain-legend-${band}`} style={styles.item}>
          <View testID={`terrain-dot-${band}`} style={[styles.swatch, { backgroundColor: TERRAIN_COLORS[band] }]} />
          <Text numberOfLines={1} style={[styles.label, { color: c.slate }]}>{label}</Text>
        </View>
      ))}
    </View>
  );
});

const styles = StyleSheet.create({
  // Arabic reading order and dot placement stay consistent in both app languages.
  wrap: { flexDirection: 'row', flexWrap: 'nowrap', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 3, paddingTop: 5, gap: 8 },
  item: { flexDirection: 'row', alignItems: 'center', flexShrink: 0, gap: 4 },
  swatch: { width: 6, height: 6, borderRadius: 3, flexShrink: 0 },
  label: { fontSize: 12, lineHeight: 20, writingDirection: 'rtl', textAlign: 'right', flexShrink: 0 },
});
