import React, { useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, Minus, Plus, X } from 'lucide-react-native';
import { useColors } from '@/hooks/useColors';
import { localTimeZone, parseLocalSchedule } from '@/src/engine/scheduling';
import type { FareQuote } from '@/src/engine/pricing';
import { FareCause, FareLines } from './FeeModal';
import { Button, Num, dirProps, jod, tapFeedback, useCopy } from './kit';

const pad = (n: number) => String(n).padStart(2, '0');
const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MONTHS_AR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const DAYS_EN = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const DAYS_AR = ['أحد', 'اثن', 'ثلا', 'أرب', 'خمي', 'جمع', 'سبت'];

export interface ScheduleSummary { routeLabel: string; distance: string; minutes: string; fareJod: number; quote?: FareQuote }

/** Secondary full-screen date/time picker. Saves only on explicit confirmation. */
export function ScheduleModal({ visible, onClose, onConfirm, summary, reducedMotion, disabled }: {
  visible: boolean; onClose: () => void; onConfirm: (atMs: number) => Promise<boolean>;
  summary: ScheduleSummary; reducedMotion: boolean; disabled?: boolean;
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { t, ar, align } = useCopy();
  const start = new Date(Math.ceil((Date.now() + 60 * 60 * 1000) / 300_000) * 300_000);
  const [view, setView] = useState({ y: start.getFullYear(), m: start.getMonth() });
  const [day, setDay] = useState({ y: start.getFullYear(), m: start.getMonth(), d: start.getDate() });
  const [hour, setHour] = useState(start.getHours());
  const [minute, setMinute] = useState(start.getMinutes());
  const [review, setReview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  const dateStr = `${day.y}-${pad(day.m + 1)}-${pad(day.d)}`;
  const timeStr = `${pad(hour)}:${pad(minute)}`;
  const at = parseLocalSchedule(dateStr, timeStr);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const first = new Date(view.y, view.m, 1).getDay();
  const count = new Date(view.y, view.m + 1, 0).getDate();
  const cells: (number | null)[] = [...Array(first).fill(null), ...Array.from({ length: count }, (_, i) => i + 1)];
  const canPrev = view.y > today.getFullYear() || (view.y === today.getFullYear() && view.m > today.getMonth());
  const shift = (d: number) => setView(({ y, m }) => { const n = new Date(y, m + d, 1); return { y: n.getFullYear(), m: n.getMonth() }; });
  const Back = ar ? ArrowRight : ArrowLeft;
  const close = () => { setReview(false); setFailed(false); onClose(); };
  const confirm = async () => {
    if (saving) return;
    const fresh = parseLocalSchedule(dateStr, timeStr, Date.now());
    if (fresh === null) { setReview(false); return; }
    setFailed(false);
    setSaving(true);
    try {
      if (await onConfirm(fresh)) { setReview(false); onClose(); }
      else setFailed(true);
    } catch {
      setFailed(true);
    } finally { setSaving(false); }
  };
  const monthName = (ar ? MONTHS_AR : MONTHS_EN)[view.m];
  const whenText = `${dateStr} · ${timeStr}`;

  return (
    <Modal visible={visible} animationType={reducedMotion ? 'none' : 'slide'} onRequestClose={close} presentationStyle="fullScreen">
      <View {...dirProps(ar)} style={[styles.root, { backgroundColor: c.background, paddingTop: (Platform.OS === 'web' ? 67 : insets.top) + 6, paddingBottom: (Platform.OS === 'web' ? 34 : insets.bottom) + 12 }, Platform.OS !== 'web' && { direction: ar ? 'rtl' : 'ltr' }]}>
        <View style={styles.head}>
          <Pressable accessibilityRole="button" accessibilityLabel={review ? t('edit') : t('close')} testID="schedule-back" onPress={() => (review ? setReview(false) : close())} style={[styles.round, { backgroundColor: c.secondary }]}>
            {review ? <Back size={18} color={c.slate} /> : <X size={18} color={c.slate} />}
          </Pressable>
          <Text accessibilityRole="header" style={[styles.title, { color: c.slate, textAlign: align }]}>{review ? t('reviewBooking') : t('scheduleTitle')}</Text>
        </View>
        <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
          {!review ? (
            <>
              <View style={[styles.panel, { backgroundColor: c.card, borderColor: c.border }]}>
                <View style={styles.monthRow}>
                  <Pressable accessibilityRole="button" accessibilityLabel="Previous month" testID="month-prev" disabled={!canPrev} onPress={() => shift(-1)} style={[styles.round, { backgroundColor: c.secondary, opacity: canPrev ? 1 : 0.35 }]}>
                    {ar ? <ChevronRight size={18} color={c.purple} /> : <ChevronLeft size={18} color={c.purple} />}
                  </Pressable>
                  <Text style={[styles.month, { color: c.slate }]}>{monthName} <Num>{view.y}</Num></Text>
                  <Pressable accessibilityRole="button" accessibilityLabel="Next month" testID="month-next" onPress={() => shift(1)} style={[styles.round, { backgroundColor: c.secondary }]}>
                    {ar ? <ChevronLeft size={18} color={c.purple} /> : <ChevronRight size={18} color={c.purple} />}
                  </Pressable>
                </View>
                <View style={styles.grid}>
                  {(ar ? DAYS_AR : DAYS_EN).map((d) => <Text key={d} style={[styles.cell, styles.dow, { color: c.mutedForeground }]}>{d}</Text>)}
                  {cells.map((d, i) => {
                    if (d === null) return <View key={`e${i}`} style={styles.cell} />;
                    const past = new Date(view.y, view.m, d) < today;
                    const sel = day.y === view.y && day.m === view.m && day.d === d;
                    return (
                      <Pressable
                        key={d}
                        accessibilityRole="button"
                        accessibilityState={{ selected: sel, disabled: past }}
                        testID={`day-${d}`}
                        disabled={past}
                        onPress={() => { tapFeedback(); setDay({ y: view.y, m: view.m, d }); }}
                        style={[styles.cell, styles.dayBtn, sel && { backgroundColor: c.purple }]}
                      >
                        <Num style={[styles.dayText, { color: sel ? c.white : past ? c.border : c.slate }]}>{d}</Num>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
              <View style={[styles.panel, styles.timeRow, { backgroundColor: c.card, borderColor: c.border }]}>
                <Stepper label={t('hour')} value={pad(hour)} testID="hour" onMinus={() => setHour((h) => (h + 23) % 24)} onPlus={() => setHour((h) => (h + 1) % 24)} />
                <Text style={[styles.colon, { color: c.slate }]}>:</Text>
                <Stepper label={t('minute')} value={pad(minute)} testID="minute" onMinus={() => setMinute((m) => (m + 59) % 60)} onPlus={() => setMinute((m) => (m + 1) % 60)} />
              </View>
              <View style={[styles.selected, { backgroundColor: c.purpleSoft }]}>
                <Num testID="schedule-selected" style={[styles.selText, { color: c.purple }]}>{whenText}</Num>
                <Text style={[styles.small, { color: c.slateSoft }]}>{t('timeZone')}: <Num>{localTimeZone(at ?? Date.now())}</Num></Text>
              </View>
              {at === null ? <Text accessibilityRole="alert" testID="schedule-error" style={[styles.err, { color: c.danger, textAlign: align }]}>{t('pastTime')}</Text> : null}
            </>
          ) : (
            <View style={[styles.panel, { backgroundColor: c.card, borderColor: c.border, gap: 10 }]} testID="schedule-review">
              <Line label={t('route')} value={summary.routeLabel} />
              <Line label={t('date')} value={dateStr} />
              <Line label={t('time')} value={timeStr} />
              <Line label={t('timeZone')} value={localTimeZone(at ?? Date.now())} />
              <Line label={t('distance')} value={`${summary.distance} · ${summary.minutes}`} />
              <View style={[styles.div, { backgroundColor: c.border }]} />
              {summary.quote ? <><FareLines quote={summary.quote} dense /><FareCause quote={summary.quote} /></> : <Line label={t('fare')} value={jod(summary.fareJod)} strong />}
              <Text style={[styles.small, { color: c.mutedForeground, textAlign: align }]}>{t('prepaidSim')}</Text>
            </View>
          )}
        </ScrollView>
        {review && failed ? <Text accessibilityRole="alert" testID="schedule-submit-error" style={[styles.err, { color: c.danger, textAlign: align }]}>{t('reserveFailed')}</Text> : null}
        {!review ? (
          <Button testID="schedule-review-open" label={t('reviewBooking')} disabled={at === null} onPress={() => { setFailed(false); setReview(true); }} />
        ) : (
          <Button testID="schedule-confirm" label={t('confirmPay')} disabled={at === null || saving || disabled} onPress={() => void confirm()} />
        )}
      </View>
    </Modal>
  );
}

function Stepper({ label, value, onMinus, onPlus, testID }: { label: string; value: string; onMinus: () => void; onPlus: () => void; testID: string }) {
  const c = useColors();
  return (
    <View style={styles.stepper}>
      <Text style={[styles.small, { color: c.mutedForeground }]}>{label}</Text>
      <View style={styles.stepRow}>
        <Pressable accessibilityRole="button" accessibilityLabel={`${label} -`} testID={`${testID}-minus`} onPress={() => { tapFeedback(); onMinus(); }} style={[styles.round, { backgroundColor: c.secondary }]}><Minus size={16} color={c.purple} /></Pressable>
        <Num testID={`${testID}-value`} style={[styles.stepVal, { color: c.slate }]}>{value}</Num>
        <Pressable accessibilityRole="button" accessibilityLabel={`${label} +`} testID={`${testID}-plus`} onPress={() => { tapFeedback(); onPlus(); }} style={[styles.round, { backgroundColor: c.secondary }]}><Plus size={16} color={c.purple} /></Pressable>
      </View>
    </View>
  );
}

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  const c = useColors();
  return (
    <View style={styles.line}>
      <Text style={[styles.small, { color: c.slateSoft, flex: 1 }]}>{label}</Text>
      <Num style={{ color: c.slate, fontSize: strong ? 20 : 14, fontWeight: strong ? '800' : '700' }}>{value}</Num>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: 16, gap: 10, maxWidth: 520, width: '100%', alignSelf: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { fontSize: 20, fontWeight: '800', flex: 1 },
  body: { gap: 10, paddingBottom: 8 },
  round: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  panel: { borderRadius: 20, borderWidth: 1, padding: 12 },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  month: { fontSize: 16, fontWeight: '800' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, height: 40, alignItems: 'center', justifyContent: 'center' },
  dow: { textAlign: 'center', lineHeight: 40, fontSize: 11, fontWeight: '700' },
  dayBtn: { borderRadius: 12 },
  dayText: { fontSize: 14.5, fontWeight: '700' },
  timeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16 },
  stepper: { alignItems: 'center', gap: 4 },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stepVal: { fontSize: 28, fontWeight: '800', minWidth: 44, textAlign: 'center' },
  colon: { fontSize: 28, fontWeight: '800', marginTop: 16 },
  selected: { borderRadius: 16, padding: 12, gap: 2, alignItems: 'center' },
  selText: { fontSize: 18, fontWeight: '800' },
  small: { fontSize: 12, lineHeight: 17 },
  err: { fontSize: 13, fontWeight: '700' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  div: { height: 1 },
});
