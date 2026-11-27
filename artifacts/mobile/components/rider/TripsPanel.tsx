import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ChevronDown, PiggyBank, Route as RouteIcon } from 'lucide-react-native';
import { useColors } from '@/hooks/useColors';
import { tripEstimatedSavings, useRider } from '@/src/state/RiderContext';
import type { CompletedTrip } from '@/src/state/RiderContext';
import type { PlaceId } from '@/src/engine/journey';
import { Num, Pill, dirProps, jod, tapFeedback, useCopy } from './kit';
import type { RideModel } from './model';
import { BookingCard } from './BookingCard';

export function TripsPanel({ model, openPassport, notify }: { model: RideModel; openPassport: (id: string) => void; notify: (m: string) => void }) {
  const c = useColors();
  const { t, ar, align } = useCopy();
  const { state } = useRider();
  const { activeBooking } = model;

  let total = 0;
  let counted = 0;
  let skipped = 0;
  state.trips.forEach((trip) => {
    if (trip.feedback === 'broken') return;
    const s = tripEstimatedSavings(trip);
    if (s === null) skipped += 1;
    else { total += s; counted += 1; }
  });

  return (
    <View {...dirProps(ar)} style={styles.wrap} testID="trips-panel">
      <View style={[styles.savingsCard, { backgroundColor: c.purple }]}>
        <View style={styles.row}>
          <PiggyBank size={20} color={c.white} />
          <Text style={[styles.savingsLabel, { color: c.onPurpleMuted, textAlign: align }]}>{t('estSavings')}</Text>
        </View>
        <Num testID="cumulative-savings" style={[styles.savingsValue, { color: c.white }]}>{jod(total)}</Num>
        <Text style={[styles.note, { color: c.onPurpleMuted, textAlign: align }]}>
          <Num>{counted}</Num> {ar ? 'رحلة' : counted === 1 ? 'ride' : 'rides'}{skipped ? <> · <Num>{skipped}</Num> {t('skippedTrips')}</> : null}
        </Text>
        <Text style={[styles.note, { color: c.onPurpleMuted, textAlign: align }]}>{t('estSavingsNote')}</Text>
      </View>

      {activeBooking ? <BookingCard booking={activeBooking} model={model} notify={notify} /> : null}

      {state.trips.length === 0 && !activeBooking ? (
        <View style={[styles.empty, { backgroundColor: c.card, borderColor: c.border }]}>
          <View style={[styles.emptyIcon, { backgroundColor: c.purpleSoft }]}><RouteIcon size={22} color={c.purple} /></View>
          <Text style={[styles.itemTitle, { color: c.slate }]}>{t('noTrips')}</Text>
          <Text style={[styles.meta, { color: c.mutedForeground }]}>{t('noTripsSub')}</Text>
        </View>
      ) : null}

      {state.trips.map((trip) => <TripRow key={trip.id} trip={trip} openPassport={openPassport} />)}
    </View>
  );
}

function TripRow({ trip, openPassport }: { trip: CompletedTrip; openPassport: (id: string) => void }) {
  const c = useColors();
  const { t, ar, align, placeName } = useCopy();
  const [open, setOpen] = useState(false);
  const { state } = useRider();
  const report = state.incidents.find((incident) => incident.rideId === trip.requestId && incident.kind === 'hidden-hill');
  const reportLabel = trip.incidentApproved ? t('reportApproved') : report?.status === 'rejected' ? t('reportRejected') : t('pendingReview');
  const dest: PlaceId = (trip.destinationId ?? trip.destinationZone) as PlaceId;
  const date = new Date(trip.completedAt);
  const dateText = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  const tone = trip.feedback === 'broken' ? 'danger' : trip.feedback === 'weak' ? 'warning' : 'success';
  return (
    <View style={[styles.item, styles.col, { backgroundColor: c.card, borderColor: c.border }]} testID={`trip-${trip.id}`}>
      <View style={styles.row}>
        <Pressable accessibilityRole="button" accessibilityLabel={`${t('passport')} ${trip.scooterId}`} onPress={() => openPassport(trip.scooterId)} style={[styles.icon, { backgroundColor: c.magentaSoft }]}>
          <Text style={[styles.unitText, { color: c.magenta }]}>{trip.scooterId}</Text>
        </Pressable>
        <View style={styles.flex}>
          <Text style={[styles.itemTitle, { color: c.slate, textAlign: align }]}>
            {trip.originId ? `${placeName(trip.originId)} ${ar ? '←' : '→'} ` : ''}{placeName(dest)}
          </Text>
          <Num style={[styles.meta, { color: c.mutedForeground, textAlign: align }]}>{dateText}</Num>
        </View>
        <View style={styles.end}>
          <Num style={[styles.itemTitle, { color: c.slate }]}>{typeof trip.fareJod === 'number' ? jod(trip.fareJod) : '—'}</Num>
          <Pill tone={tone}>{t(trip.feedback)}</Pill>
        </View>
      </View>
      {trip.incidentReported ? <Text style={[styles.meta, { color: c.slateSoft, textAlign: align }]}>{reportLabel}</Text> : null}
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        testID={`fare-details-${trip.id}`}
        onPress={() => { tapFeedback(); setOpen(!open); }}
        style={[styles.detailsToggle, { borderColor: c.border }]}
      >
        <Text style={[styles.detailsText, { color: c.purple }]}>{t('fareDetails')}</Text>
        <ChevronDown size={16} color={c.purple} style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }} />
      </Pressable>
      {open ? (
        <View style={styles.details}>
          <DetailLine label={trip.unlockFeeJod != null ? t('unlockFee') : t('unlockNotRecorded')} value={trip.unlockFeeJod != null ? jod(trip.unlockFeeJod) : '—'} />
          <DetailLine label={t('totalPaid')} value={typeof trip.fareJod === 'number' ? jod(trip.fareJod) : '—'} strong />
          <DetailLine
            label={trip.distanceKm ? t('perKm') : t('distanceMissing')}
            value={trip.distanceKm ? `${((trip.fareJod ?? 0) / trip.distanceKm).toFixed(2)} JOD/km · ${trip.distanceKm.toFixed(2)} km` : '—'}
          />
        </View>
      ) : null}
    </View>
  );
}

function DetailLine({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  const c = useColors();
  const { align } = useCopy();
  return (
    <View style={styles.detailLine}>
      <View style={[styles.dot, { backgroundColor: c.purple }]} />
      <Text style={[styles.meta, styles.flex, { color: c.slateSoft, textAlign: align }]}>{label}</Text>
      <Num style={[styles.meta, { color: c.slate, fontWeight: strong ? '800' : '600' }]}>{value}</Num>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  flex: { flex: 1, minWidth: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  col: { flexDirection: 'column', alignItems: 'stretch' },
  savingsCard: { borderRadius: 22, padding: 16, gap: 4 },
  savingsLabel: { fontSize: 13, fontWeight: '600', flex: 1 },
  savingsValue: { fontSize: 30, fontWeight: '800', letterSpacing: -0.8 },
  note: { fontSize: 11.5, lineHeight: 16 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 18, borderWidth: 1, padding: 12 },
  icon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  unitText: { fontSize: 15, fontWeight: '800' },
  itemTitle: { fontSize: 14.5, fontWeight: '700' },
  meta: { fontSize: 12.5, lineHeight: 17 },
  end: { alignItems: 'flex-end', gap: 4 },
  iconBtn: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  empty: { alignItems: 'center', gap: 6, borderRadius: 20, borderWidth: 1, borderStyle: 'dashed', padding: 22 },
  emptyIcon: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  detailsToggle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, paddingTop: 9, minHeight: 32 },
  detailsText: { fontSize: 13, fontWeight: '700' },
  details: { gap: 7 },
  detailLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 5, height: 5, borderRadius: 3 },
});
