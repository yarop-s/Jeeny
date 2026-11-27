import React, { useEffect, useRef, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Info, X } from 'lucide-react-native';
import { useColors } from '@/hooks/useColors';
import type { FareComparison as Comparison } from '@/src/engine/pricing';
import { Num, dirProps, jod, useCopy } from './kit';

interface Props {
  comparison: Comparison | null;
  /** Active scooter total after discounts; shown even when no car comparison exists. */
  scooterTotal?: number | null;
  /** Small tags such as -40% next to the scooter fare. */
  tags?: string[];
  /** Extra lines for the info sheet (flex fees etc.). */
  details?: string[];
  /** Replaces the fare when the route is calculating or unavailable. */
  status?: string | null;
  onPurple?: boolean;
}

/** Integrated purple-card fare hierarchy. The car remains a read-only estimate. */
export function FareComparison({ comparison, scooterTotal = null, tags = [], details = [], status = null }: Props) {
  const c = useColors();
  const { t, ar, align } = useCopy();
  const [info, setInfo] = useState(false);
  const infoBtn = useRef<React.ComponentRef<typeof View>>(null);
  if (!comparison && scooterTotal == null && !status) return null;
  const positive = !!comparison && comparison.percent > 0;
  const neutralLabel = comparison && comparison.differenceJod < 0 ? t('carCheaper') : t('samePrice');
  return (
    <View {...dirProps(ar)} testID="fare-comparison" style={s.block}>
      <View style={s.fareLine}>
      <View style={s.cell} accessibilityLabel={t('yourScooter')}>
        {status ? (
          <Text numberOfLines={1} style={[s.status, { color: c.onPurpleMuted, textAlign: align }]}>{status}</Text>
        ) : (
          <View style={s.valueRow}>
            <Num testID="quoted-fare" style={[s.value, { color: c.white }]}>{jod(scooterTotal ?? 0)}</Num>
          </View>
        )}
      </View>
      {comparison ? (
          <View testID="comparison-savings-pill" style={[s.saveCell, { backgroundColor: positive ? c.savingsMint : c.onPurpleSurface }]}>
            <Text testID="comparison-label" numberOfLines={1} style={[s.label, { color: positive ? c.savingsInk : c.onPurpleMuted }]}>{positive ? t('youSave') : neutralLabel}</Text>
            <Num testID="comparison-difference" style={[s.badge, { color: positive ? c.savingsInk : c.onPurpleMuted }]}>{`${Math.abs(comparison.percent)}%`}</Num>
          </View>
      ) : null}
      <Pressable accessibilityRole="button" accessibilityLabel={t('fareInfo')} ref={infoBtn} testID="comparison-info" hitSlop={10} onPress={() => setInfo(true)} style={s.info}>
        <Info size={16} color={c.onPurpleMuted} />
      </Pressable>
      </View>
      {comparison ? (
        <View testID="car-estimate-line" style={s.carLine}>
          <Text style={[s.carText, { color: c.onPurpleMuted }]}>{t('carEstimate')}</Text>
          <Num testID="car-demo-fare" style={[s.carText, { color: c.onPurpleMuted }]}>{jod(comparison.carJod)}</Num>
        </View>
      ) : null}
      <InfoSheet visible={info} onClose={() => setInfo(false)} title={t('fareInfo')} returnFocus={infoBtn} closeTestID="comparison-info-close">
        <Text testID="car-demo-disclaimer" style={[s.note, { color: c.slateSoft, textAlign: align }]}>{t('carDemoNote')}</Text>
        {tags.length ? <Num style={[s.note, { color: c.purple }]}>{tags.join(' · ')}</Num> : null}
        {details.map((d) => <Text key={d} style={[s.note, { color: c.slateSoft, textAlign: align }]}>{d}</Text>)}
      </InfoSheet>
    </View>
  );
}

/** Small accessible dialog: focuses close on open, Escape/back dismiss, focus returns to the opener (web). */
export function InfoSheet({ visible, onClose, title, returnFocus, closeTestID, children }: {
  visible: boolean; onClose: () => void; title: string; returnFocus?: React.RefObject<React.ComponentRef<typeof View> | null>; closeTestID: string; children: React.ReactNode;
}) {
  const c = useColors();
  const { t, ar, align } = useCopy();
  const closeBtn = useRef<React.ComponentRef<typeof View>>(null);
  const dialog = useRef<React.ComponentRef<typeof View>>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (Platform.OS !== 'web' || !visible || typeof document === 'undefined') return;
    const timer = setTimeout(() => (closeBtn.current as unknown as HTMLElement | null)?.focus?.(), 60);
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape' && !ev.defaultPrevented) { ev.preventDefault(); closeRef.current(); }
      else if (ev.key === 'Tab') {
        const nodes = (dialog.current as unknown as HTMLElement | null)?.querySelectorAll<HTMLElement>('[tabindex="0"]:not([aria-disabled="true"]),button:not(:disabled)');
        if (!nodes?.length) return;
        const list = Array.from(nodes);
        const index = list.indexOf(document.activeElement as HTMLElement);
        ev.preventDefault();
        list[(index + (ev.shiftKey ? -1 : 1) + list.length) % list.length]?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    const opener = returnFocus;
    return () => {
      clearTimeout(timer);
      document.removeEventListener('keydown', onKey);
      setTimeout(() => (opener?.current as unknown as HTMLElement | null)?.focus?.(), 0);
    };
  }, [visible, returnFocus]);
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable accessibilityLabel={t('close')} style={[s.scrim, { backgroundColor: c.scrim }]} onPress={onClose}>
        <Pressable ref={dialog} {...dirProps(ar)} accessibilityLabel={title} accessibilityViewIsModal accessibilityRole={'dialog' as never} onPress={() => undefined} style={[s.sheet, { backgroundColor: c.card }]}>
          <View style={s.sheetHead}>
            <Text accessibilityRole="header" style={[s.sheetTitle, { color: c.slate, textAlign: align }]}>{title}</Text>
            <Pressable ref={closeBtn} accessibilityRole="button" accessibilityLabel={t('close')} testID={closeTestID} onPress={onClose} style={[s.close, { backgroundColor: c.secondary }]}>
              <X size={16} color={c.slate} />
            </Pressable>
          </View>
          {children}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const s = StyleSheet.create({
  block: { gap: 2, minHeight: 46 },
  fareLine: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cell: { flex: 1, minWidth: 0, gap: 1 },
  saveCell: { flexDirection: 'row', alignItems: 'center', borderRadius: 14, paddingHorizontal: 9, paddingVertical: 5, gap: 5 },
  label: { fontSize: 11.5, fontWeight: '600' },
  valueRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  value: { fontSize: 27, lineHeight: 32, fontWeight: '800', letterSpacing: -0.3 },
  carLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  carText: { fontSize: 12.5, lineHeight: 17 },
  status: { fontSize: 13, fontWeight: '600' },
  tag: { fontSize: 10.5, fontWeight: '800', borderRadius: 5, overflow: 'hidden', paddingHorizontal: 4 },
  badge: { fontSize: 14, fontWeight: '800' },
  info: { width: 28, height: 36, alignItems: 'center', justifyContent: 'center' },
  scrim: { flex: 1, justifyContent: 'center', padding: 24 },
  sheet: { borderRadius: 22, padding: 18, gap: 10 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sheetTitle: { flex: 1, fontSize: 16, fontWeight: '800' },
  close: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  note: { fontSize: 13.5, lineHeight: 20 },
});
