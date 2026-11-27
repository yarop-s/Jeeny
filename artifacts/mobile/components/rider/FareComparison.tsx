import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useColors } from '@/hooks/useColors';
import type { FareComparison as Comparison } from '@/src/engine/pricing';
import { Num, dirProps, jod, useCopy } from './kit';

/** A read-only comparison of the same total shown on the destination fare card. */
export function FareComparison({ comparison, onPurple = false }: { comparison: Comparison | null; onPurple?: boolean }) {
  const c = useColors();
  const { t, ar, align } = useCopy();
  if (!comparison) return null;
  const { carJod, differenceJod, percent } = comparison;
  const color = onPurple ? c.white : c.slate;
  const muted = onPurple ? c.onPurpleMuted : c.mutedForeground;
  const label = differenceJod > 0 ? t('scooterSaves') : differenceJod < 0 ? t('scooterCostsMore') : t('equalCarPrice');
  return (
    <View {...dirProps(ar)} testID="fare-comparison" style={[s.block, { direction: ar ? 'rtl' : 'ltr' }]}>
      <View style={s.line}>
        <Text style={[s.text, { color, textAlign: align }]}>{t('carDemo')}</Text>
        <Num testID="car-demo-fare" style={[s.value, { color }]}>{jod(carJod)}</Num>
      </View>
      <View style={s.line}>
        <Text testID="comparison-label" style={[s.text, { color, textAlign: align }]}>{label}</Text>
        <Num testID="comparison-difference" style={[s.value, { color }]}>{`${jod(Math.abs(differenceJod))} · ${Math.abs(percent)}%`}</Num>
      </View>
      <Text testID="car-demo-disclaimer" style={[s.note, { color: muted, textAlign: align }]}>{t('carDemoNote')}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  block: { gap: 2, minWidth: 0 },
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, rowGap: 1 },
  text: { fontSize: 12, lineHeight: 17, flexShrink: 1 },
  value: { fontSize: 12, lineHeight: 17, fontWeight: '700' },
  note: { fontSize: 11, lineHeight: 15 },
});
