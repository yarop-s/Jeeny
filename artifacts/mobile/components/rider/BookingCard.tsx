import React, { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { CalendarClock, TriangleAlert, Zap } from 'lucide-react-native';
import { useColors } from '@/hooks/useColors';
import { bookingCandidates, useRider } from '@/src/state/RiderContext';
import type { Booking } from '@/src/state/RiderContext';
import { formatBookingTime } from '@/src/engine/scheduling';
import { Button, Num, dirProps, jod, useCopy } from './kit';
import type { RideModel } from './model';
import { InfoSheet } from './FareComparison';

/** Shared upcoming-booking card used by Route and My Trips. */
export function BookingCard({ booking, model, notify }: { booking: Booking; model: RideModel; notify: (m: string) => void }) {
  const c = useColors();
  const { t, ar, align } = useCopy();
  const { state, cancelBooking, startBooking, reassignBooking } = useRider();
  const [working, setWorking] = useState(false);
  const [details, setDetails] = useState(false);
  const detailsButton = useRef<React.ComponentRef<typeof View>>(null);
  const candidates = bookingCandidates(state, booking);
  const reservedOk = candidates.some((s) => s.id === booking.reservedScooterId);
  const alternatives = candidates.filter((s) => s.id !== booking.reservedScooterId);
  const when = booking.scheduledAt == null ? t('timeNotRecorded') : formatBookingTime(booking, state.language);
  const km = booking.distanceKm ?? booking.journey?.distanceKm;

  const run = async (fn: () => Promise<boolean>, ok: string, fail: string) => {
    if (working) return;
    setWorking(true);
    try { notify((await fn()) ? ok : fail); } finally { setWorking(false); }
  };

  return (
    <View {...dirProps(ar)} style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]} testID="booking-card">
      <View style={styles.row}>
        <View style={[styles.icon, { backgroundColor: c.purpleSoft }]}><CalendarClock size={18} color={c.purple} /></View>
        <View style={styles.flex}>
          <Text style={[styles.title, { color: c.slate, textAlign: align }]}>{t('upcoming')}</Text>
          <Num testID="booking-time" style={[styles.meta, { color: c.purple, fontWeight: '700' }]}>{when}</Num>
        </View>
        <Num testID="booking-fare" style={[styles.fare, { color: c.slate }]}>{jod(booking.fareJod)}</Num>
      </View>
      <View style={[styles.facts, { backgroundColor: c.secondary }]}>
        <Fact label={t('route')} value={booking.routeId === 'A' ? t('routeA') : t('routeB')} />
        <Fact label={t('distance')} value={typeof km === 'number' ? `${km.toFixed(2)} km` : '—'} />
        <Fact label={t('assignedUnit')} value={booking.reservedScooterId} />
      </View>
      <Text style={[styles.small, { color: c.mutedForeground, textAlign: align }]}>{t('prepaidSim')} · {t('demoStart')}</Text>
      {!reservedOk ? (
        <Pressable ref={detailsButton} accessibilityRole="button" accessibilityLabel={t('unitUnavailable')} testID="booking-availability" onPress={() => setDetails(true)} style={[styles.warn, { backgroundColor: c.dangerSoft }]}>
          <TriangleAlert size={16} color={c.danger} />
          <Text style={[styles.meta, { color: c.danger, textAlign: align }]}>{t('unitUnavailableShort')}</Text>
        </Pressable>
      ) : null}
      <InfoSheet visible={details} onClose={() => setDetails(false)} returnFocus={detailsButton} title={t('assignedUnit')} closeTestID="booking-availability-close">
        <ScrollView style={{ maxHeight: 320 }} contentContainerStyle={{ gap: 8 }}>
          <View style={styles.row}>
            <TriangleAlert size={16} color={c.danger} />
            <Text style={[styles.meta, styles.flex, { color: c.danger, textAlign: align }]}>{alternatives.length ? t('unitUnavailable') : t('noAlternatives')}</Text>
          </View>
          {alternatives.length ? (
            <View style={styles.wrap}>
              {alternatives.map((s) => (
                <Pressable
                  key={s.id}
                  accessibilityRole="button"
                  testID={`reassign-${s.id}`}
                  disabled={working || model.busy}
                  onPress={() => void run(async () => {
                    const ok = await reassignBooking(booking.id, s.id);
                    if (ok) setDetails(false);
                    return ok;
                  }, t('reassigned'), t('startFailed'))}
                  style={[styles.alt, { borderColor: c.purple, backgroundColor: c.card, opacity: working || model.busy ? 0.5 : 1 }]}
                >
                  <Text style={[styles.altText, { color: c.purple }]}>{t('switchTo')} <Num>{`${s.name} · ${s.id}`}</Num></Text>
                </Pressable>
              ))}
            </View>
          ) : null}
        </ScrollView>
      </InfoSheet>
      <View style={styles.row}>
        <Button compact variant="outline" testID="cancel-reservation" label={t('cancelBooking')} disabled={working} onPress={() => void run(() => cancelBooking(booking.id), t('refund'), t('startFailed'))} style={styles.flex} />
        <Button
          compact
          testID="start-prepaid-ride"
          label={t('startDemo')}
          icon={<Zap size={15} color="#FFFFFF" />}
          disabled={!reservedOk || model.busy || working}
          onPress={() => void run(() => startBooking(booking.id, booking.reservedScooterId), t('activeRide'), t('startFailed'))}
          style={styles.flex}
        />
      </View>
    </View>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  const c = useColors();
  return (
    <View style={styles.fact}>
      <Text style={[styles.factLabel, { color: c.mutedForeground }]} numberOfLines={1}>{label}</Text>
      <Num style={[styles.factValue, { color: c.slate }]}>{value}</Num>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 20, borderWidth: 1, padding: 12, gap: 9 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  flex: { flex: 1, minWidth: 0 },
  icon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 14.5, fontWeight: '700' },
  meta: { fontSize: 12.5, lineHeight: 17 },
  small: { fontSize: 11.5, lineHeight: 16 },
  fare: { fontSize: 18, fontWeight: '800' },
  facts: { flexDirection: 'row', borderRadius: 14, padding: 8, gap: 6 },
  fact: { flex: 1, gap: 1 },
  factLabel: { fontSize: 10.5, fontWeight: '600' },
  factValue: { fontSize: 13, fontWeight: '700' },
  warn: { borderRadius: 14, padding: 10, gap: 8, flexDirection: 'row', alignItems: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  alt: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 10, minHeight: 38, justifyContent: 'center' },
  altText: { fontSize: 13, fontWeight: '700' },
});
