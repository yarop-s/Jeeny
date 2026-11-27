import React, { useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Info, MapPinned, X } from 'lucide-react-native';
import { useColors } from '@/hooks/useColors';
import type { FareQuote } from '@/src/engine/pricing';
import { Button, Num, dirProps, jod, useCopy } from './kit';
import type { FareQuoteX } from './contract';
import { totalOf } from './contract';

/** Line-by-line scooter fare breakdown. No hidden fees: every component is shown. */
export function FareLines({ quote, dense }: { quote: FareQuote; dense?: boolean }) {
  const c = useColors();
  const { t, align } = useCopy();
  const q = quote as FareQuoteX;
  const usage = Math.max(0, q.standardFareJod - q.unlockFeeJod);
  const hasSplit = q.passDiscountJod != null || q.walkDiscountJod != null;
  const legacyDisc = Math.max(0, q.standardFareJod - q.fareJod);
  const pick = q.pickupFlexFeeJod ?? 0;
  const drop = q.dropoffFlexFeeJod ?? 0;
  return (
    <View style={[s.lines, dense && { gap: 4 }]}>
      <Line label={t('unlock')} value={jod(q.unlockFeeJod)} />
      <Line label={`${t('usage')} · ${q.distanceKm.toFixed(2)} km · ${q.minutes.toFixed(1)} min`} value={jod(usage)} />
      {hasSplit ? (
        <>
          {q.passDiscountJod ? <Line label={t('passDisc')} value={`−${jod(q.passDiscountJod)}`} tone="good" /> : null}
          {q.walkDiscountJod ? <Line label={t('walkDisc')} value={`−${jod(q.walkDiscountJod)}`} tone="good" /> : null}
        </>
      ) : legacyDisc > 0 ? <Line label={q.passDiscount ? t('passDisc') : t('walkDisc')} value={`−${jod(legacyDisc)}`} tone="good" /> : null}
      {pick > 0 ? <Line label={t('pickupFee')} value={`+${jod(pick)}`} tone="fee" /> : null}
      {drop > 0 ? <Line label={t('dropoffFee')} value={`+${jod(drop)}`} tone="fee" /> : null}
      <View style={[s.div, { backgroundColor: c.border }]} />
      <View style={s.line}>
        <Text style={[s.totalLabel, { color: c.slate, textAlign: align }]}>{t('finalTotal')}</Text>
        <Num testID="fee-final-total" style={[s.total, { color: c.slate }]}>{jod(totalOf(q))}</Num>
      </View>
    </View>
  );
}

function Line({ label, value, tone }: { label: string; value: string; tone?: 'good' | 'fee' }) {
  const c = useColors();
  const { align } = useCopy();
  const color = tone === 'good' ? c.success : tone === 'fee' ? c.magenta : c.slate;
  return (
    <View style={s.line}>
      <Text numberOfLines={1} style={[s.label, { color: c.slateSoft, textAlign: align }]}>{label}</Text>
      <Num style={[s.value, { color }]}>{value}</Num>
    </View>
  );
}

/** Explains which point (if any) triggered a flexibility fee. */
export function FareCause({ quote }: { quote: FareQuote }) {
  const c = useColors();
  const { t, align } = useCopy();
  const q = quote as FareQuoteX;
  const causes = [(q.pickupFlexFeeJod ?? 0) > 0 ? t('feeCausePickup') : null, (q.dropoffFlexFeeJod ?? 0) > 0 ? t('feeCauseDrop') : null].filter(Boolean) as string[];
  return (
    <View style={[s.cause, { backgroundColor: causes.length ? c.magentaSoft : c.secondary }]}>
      <MapPinned size={15} color={causes.length ? c.magenta : c.purple} />
      <View style={s.flex}>
        <Text style={[s.causeText, { color: c.slate, textAlign: align }]}>{causes.length ? causes.join(' ') : t('feeNone')}</Text>
        <Text style={[s.small, { color: c.mutedForeground, textAlign: align }]}>{t('feeDemo')}</Text>
      </View>
    </View>
  );
}

export interface FeeCompare { oldTotal: number; newTotal: number; delta: number }

/** Compact, non-scrolling confirmation step for every charge. */
export function FeeModal({
  visible, title, quote, compare, note, confirmLabel, walletJod, onConfirm, onClose, cancelLabel, reducedMotion, paid,
}: {
  visible: boolean; title: string; quote: FareQuote | null; compare?: FeeCompare; note?: string; confirmLabel: string;
  walletJod: number; onConfirm: () => Promise<boolean> | boolean; onClose: () => void; cancelLabel?: string; reducedMotion: boolean;
  paid?: number;
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { t, ar, align } = useCopy();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  if (!quote) return null;
  const charge = compare ? Math.max(0, compare.delta) : paid != null ? Math.max(0, totalOf(quote) - paid) : totalOf(quote);
  const short = walletJod + 1e-9 < charge;
  const close = () => { setFailed(false); onClose(); };
  const go = async () => {
    if (busy || short) return;
    setBusy(true); setFailed(false);
    try { if (!(await onConfirm())) setFailed(true); } catch { setFailed(true); } finally { setBusy(false); }
  };
  return (
    <Modal visible={visible} transparent animationType={reducedMotion ? 'none' : 'slide'} statusBarTranslucent onRequestClose={close}>
      <View style={[s.backdrop, { backgroundColor: c.scrim }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel={t('close')} />
        <View {...dirProps(ar)} style={[s.sheet, { backgroundColor: c.background, paddingBottom: Math.max(16, (Platform.OS === 'web' ? 34 : insets.bottom) + 8) }, Platform.OS !== 'web' && { direction: ar ? 'rtl' : 'ltr' }]} testID="fee-modal">
          <View style={[s.handle, { backgroundColor: c.border }]} />
          <View style={s.head}>
            <Text accessibilityRole="header" style={[s.title, { color: c.slate, textAlign: align }]}>{title}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={t('close')} testID="fee-close" hitSlop={10} onPress={close} style={[s.close, { backgroundColor: c.secondary }]}>
              <X size={18} color={c.slate} />
            </Pressable>
          </View>
          {compare ? (
            <View style={[s.compare, { backgroundColor: c.purpleSoft }]}>
              <Cell label={t('oldTotal')} value={jod(compare.oldTotal)} />
              <Cell label={t('newTotal')} value={jod(compare.newTotal)} strong />
              <Cell label={compare.delta >= 0 ? t('extraCharge') : t('refundBack')} value={jod(Math.abs(compare.delta))} accent />
            </View>
          ) : null}
          <View style={[s.card, { backgroundColor: c.card, borderColor: c.border }]}>
            <FareLines quote={quote} dense={!!compare} />
            {paid != null ? (
              <View style={[s.paidRow, { borderColor: c.border }]}>
                <Text style={[s.label, { color: c.slateSoft, textAlign: align }]}>{t('alreadyPaid')} <Num>{jod(paid)}</Num></Text>
                <Text style={[s.value, { color: c.magenta }]}>{t('remaining')} <Num>{jod(charge)}</Num></Text>
              </View>
            ) : null}
          </View>
          <FareCause quote={quote} />
          {note ? (
            <View style={s.noteRow}><Info size={13} color={c.mutedForeground} /><Text style={[s.small, s.flex, { color: c.mutedForeground, textAlign: align }]}>{note}</Text></View>
          ) : null}
          {short ? <Text accessibilityRole="alert" style={[s.err, { color: c.danger, textAlign: align }]}>{t('balanceLow')}</Text> : null}
          {failed ? <Text accessibilityRole="alert" style={[s.err, { color: c.danger, textAlign: align }]}>{t('actionFailed')}</Text> : null}
          <View style={s.row}>
            <Button variant="outline" testID="fee-cancel" label={cancelLabel ?? t('cancel')} onPress={close} style={s.cancel} />
            <Button testID="fee-confirm" label={confirmLabel} disabled={busy || short} onPress={() => void go()} style={s.flex} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

function Cell({ label, value, strong, accent }: { label: string; value: string; strong?: boolean; accent?: boolean }) {
  const c = useColors();
  return (
    <View style={s.cell}>
      <Text numberOfLines={1} style={[s.small, { color: c.slateSoft }]}>{label}</Text>
      <Num style={{ fontSize: strong ? 17 : 15, fontWeight: '800', color: accent ? c.magenta : c.slate }}>{value}</Num>
    </View>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  backdrop: { flex: 1, justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 16, paddingTop: 8, gap: 10, maxWidth: 560, width: '100%', alignSelf: 'center' },
  handle: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { fontSize: 20, fontWeight: '800', letterSpacing: -0.4, flex: 1 },
  close: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  card: { borderRadius: 18, borderWidth: 1, padding: 12, gap: 8 },
  lines: { gap: 6 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  label: { fontSize: 13.5, flex: 1 },
  value: { fontSize: 14, fontWeight: '700' },
  div: { height: 1, marginVertical: 2 },
  totalLabel: { fontSize: 15, fontWeight: '800', flex: 1 },
  total: { fontSize: 22, fontWeight: '800', letterSpacing: -0.4 },
  paidRow: { borderTopWidth: 1, paddingTop: 8, flexDirection: 'row', alignItems: 'center', gap: 8 },
  cause: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, borderRadius: 14, padding: 10 },
  causeText: { fontSize: 13, fontWeight: '600', lineHeight: 18 },
  small: { fontSize: 12, lineHeight: 16 },
  noteRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  err: { fontSize: 13, fontWeight: '700' },
  row: { flexDirection: 'row', gap: 10 },
  cancel: { minWidth: 110 },
  compare: { flexDirection: 'row', borderRadius: 16, padding: 10, gap: 8 },
  cell: { flex: 1, gap: 2 },
});
