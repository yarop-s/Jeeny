import React, { useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CircleCheck, Disc3, Gauge, HardDrive, MessageSquareWarning, Mountain, OctagonAlert, X } from 'lucide-react-native';
import { useColors } from '@/hooks/useColors';
import { Button, Pill, dirProps, tapFeedback, useCopy } from './kit';
import type { CopyKey } from './kit';
import { REPORT_CATEGORIES, useRiderX } from './contract';
import type { ReportCategory } from './contract';

const ICONS = { 'steep-hill': Mountain, 'weak-scooter': Gauge, brakes: OctagonAlert, 'flat-tire': Disc3, other: MessageSquareWarning } as const;

/** Post-trip problem report. Saves locally only; staff resolution happens elsewhere. */
export function ReportModal({ tripId, onClose, reducedMotion }: { tripId: string | null; onClose: () => void; reducedMotion: boolean }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { t, ar, align } = useCopy();
  const { submitTripReport } = useRiderX();
  const [cat, setCat] = useState<ReportCategory | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [failed, setFailed] = useState(false);
  const close = () => { setCat(null); setDone(false); setFailed(false); onClose(); };
  const submit = async () => {
    if (!tripId || !cat || busy) return;
    setBusy(true); setFailed(false);
    try {
      const ok = submitTripReport ? await submitTripReport(tripId, cat) : false;
      if (ok) setDone(true); else setFailed(true);
    } catch { setFailed(true); } finally { setBusy(false); }
  };
  return (
    <Modal visible={tripId !== null} transparent animationType={reducedMotion ? 'none' : 'slide'} statusBarTranslucent onRequestClose={close}>
      <View style={[st.backdrop, { backgroundColor: c.scrim }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel={t('close')} />
        <View {...dirProps(ar)} style={[st.sheet, { backgroundColor: c.background, paddingBottom: Math.max(16, (Platform.OS === 'web' ? 34 : insets.bottom) + 8) }, Platform.OS !== 'web' && { direction: ar ? 'rtl' : 'ltr' }]} testID="report-modal">
          <View style={[st.handle, { backgroundColor: c.border }]} />
          <View style={st.head}>
            <Text accessibilityRole="header" style={[st.title, { color: c.slate, textAlign: align }]}>{done ? t('reportSaved') : t('reportTitle')}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={t('close')} testID="report-close" hitSlop={10} onPress={close} style={[st.close, { backgroundColor: c.secondary }]}>
              <X size={18} color={c.slate} />
            </Pressable>
          </View>
          {done ? (
            <View style={[st.done, { backgroundColor: c.card, borderColor: c.border }]} testID="report-confirmation" accessibilityLiveRegion="polite">
              <CircleCheck size={28} color={c.success} />
              <Text style={[st.doneTitle, { color: c.slate }]}>{cat ? t(`cat-${cat}` as CopyKey) : ''}</Text>
              <Pill tone="warning">{`${t('reportStatus')}: ${t('underReview')}`}</Pill>
              <View style={st.localRow}>
                <HardDrive size={14} color={c.mutedForeground} />
                <Text style={[st.small, { color: c.slateSoft, textAlign: 'center' }]}>{t('localOnly')}</Text>
              </View>
              <Text style={[st.small, { color: c.mutedForeground, textAlign: 'center' }]}>{t('noCredit')}</Text>
              <Button testID="report-done" label={t('done')} onPress={close} style={st.full} />
            </View>
          ) : (
            <>
              <View style={st.grid} accessibilityRole="radiogroup">
                {REPORT_CATEGORIES.map((k) => {
                  const Icon = ICONS[k];
                  const on = cat === k;
                  return (
                    <Pressable
                      key={k}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: on }}
                      testID={`report-cat-${k}`}
                      onPress={() => { tapFeedback(); setCat(k); }}
                      style={[st.opt, { backgroundColor: on ? c.purple : c.card, borderColor: on ? c.purple : c.border }]}
                    >
                      <Icon size={18} color={on ? c.white : c.purple} />
                      <Text numberOfLines={1} style={[st.optText, { color: on ? c.white : c.slate }]}>{t(`cat-${k}` as CopyKey)}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <Text style={[st.small, { color: c.mutedForeground, textAlign: align }]}>{t('localOnly')}</Text>
              {failed ? <Text accessibilityRole="alert" style={[st.small, { color: c.danger, fontWeight: '700', textAlign: align }]}>{t('actionFailed')}</Text> : null}
              <Button testID="report-submit" label={t('submit')} disabled={!cat || busy || !submitTripReport} onPress={() => void submit()} />
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

const st = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 16, paddingTop: 8, gap: 12, maxWidth: 560, width: '100%', alignSelf: 'center' },
  handle: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { fontSize: 20, fontWeight: '800', flex: 1 },
  close: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  opt: { width: '48.5%', flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 50, borderRadius: 16, borderWidth: 1.5, paddingHorizontal: 12 },
  optText: { fontSize: 14.5, fontWeight: '700', flexShrink: 1 },
  small: { fontSize: 12.5, lineHeight: 17 },
  done: { alignItems: 'center', gap: 8, borderRadius: 20, borderWidth: 1, padding: 16 },
  doneTitle: { fontSize: 17, fontWeight: '800' },
  localRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8 },
  full: { alignSelf: 'stretch', marginTop: 4 },
});
