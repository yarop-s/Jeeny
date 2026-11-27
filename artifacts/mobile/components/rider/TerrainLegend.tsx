import React, { memo, useMemo } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { TERRAIN_COLORS, terrainMetrics } from '@/src/engine/terrain';
import type { ResolvedJourney } from '@/src/engine/journey';

/** Outside the map: never obscures markers, map controls, or attribution. */
export const TerrainLegend = memo(function TerrainLegend({ route, arabic }: { route: ResolvedJourney; arabic: boolean }) {
  const c = useColors();
  const metrics = useMemo(() => terrainMetrics(route.geometry, route.terrain), [route.geometry, route.terrain]);
  const labels = arabic
    ? ['مستوٍ أو طلعة خفيفة', 'طلعة متوسطة', 'طلعة شديدة', 'نزول']
    : ['Flat / gentle', 'Moderate climb', 'Steep climb', 'Downhill'];
  const bands = ['gentle', 'moderate', 'steep', 'downhill'] as const;
  const thresholds = ['[0%, 3.5%)', '[3.5%, 8%)', '≥8%', '<0%'];
  return (
    <View testID="terrain-legend" style={styles.wrap}>
      <View style={styles.grid}>
        {bands.map((band, i) => <View key={band} style={styles.item}>
          <View style={[styles.swatch, { backgroundColor: TERRAIN_COLORS[band] }]} />
          <Text style={[styles.label, { color: c.slate }]}>{labels[i]}</Text>
          <Text {...(Platform.OS === 'web' ? { dir: 'ltr' } as object : {})} style={[styles.threshold, { color: c.slate }]}>{thresholds[i]}</Text>
        </View>)}
      </View>
      <Text testID="terrain-provenance" style={[styles.note, { color: metrics.known ? c.slateSoft : c.danger, textAlign: arabic ? 'right' : 'left' }]}>
        {metrics.known ? metrics.modeled ? (arabic ? 'تضاريس تجريبية نموذجية؛ ليست قياسات.' : 'Modeled demo terrain; not measured.')
          : (arabic ? 'تقديرات ارتفاع محفوظة؛ ليست معتمدة.' : 'Cached elevation estimates; not certified.')
          : (arabic ? 'رمادي: بيانات الارتفاع غير متاحة أو غير موثوقة؛ لا يمكن تأكيد الأهلية.' : 'Gray: elevation unavailable or unreliable; eligibility cannot be verified.')}
      </Text>
      <Text style={[styles.note, { color: c.slateSoft, textAlign: arabic ? 'right' : 'left' }]}>
        {arabic ? 'ألوان التضاريس تقديرية وتعتمد على بيانات الارتفاع المتاحة أو المحفوظة.' : 'Terrain colors are estimates based on cached or available elevation data.'}
      </Text>
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 3, paddingTop: 5, gap: 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 3 },
  item: { width: '50%', flexDirection: 'row', alignItems: 'center', gap: 4 },
  swatch: { width: 13, height: 4, borderRadius: 2 },
  label: { fontSize: 10, lineHeight: 14, flexShrink: 1 },
  threshold: { writingDirection: 'ltr', fontSize: 9, flexShrink: 0 },
  note: { fontSize: 10, lineHeight: 13 },
});
