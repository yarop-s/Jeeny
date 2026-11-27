import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ChevronDown, ChevronLeft, ChevronRight, HardDrive, MessageSquareWarning, Route as RouteIcon } from 'lucide-react-native';
import { useColors } from '@/hooks/useColors';
import { useRider } from '@/src/state/RiderContext';
import type { CompletedTrip } from '@/src/state/RiderContext';
import { Num, Pill, dirProps, jod, tapFeedback, useCopy } from './kit';
import type { CopyKey } from './kit';
import type { RideModel } from './model';
import { ReportModal } from './ReportModal';

const PAGE = 2;

/** Read-only ride history: fare details and report status. Booking controls live in Route. */
export function TripsPanel({ openPassport, reducedMotion }: { model: RideModel; openPassport: (id: string) => void; notify: (m: string) => void; reducedMotion?: boolean }) {
  const c = useColors();
  const { t, ar, align } = useCopy();
  const { state } = useRider();
  const [page, setPage] = useState(0);
  const [reportTrip, setReportTrip] = useState<string | null>(null);
  const pages = Math.max(1, Math.ceil(state.trips.length / PAGE));
  const current = Math.min(page, pages - 1);
  const slice = state.trips.slice(current * PAGE, current * PAGE + PAGE);
  const Prev = ar ? ChevronRight : ChevronLeft;
  const Next = ar ? ChevronLeft : ChevronRight;

  return (
    <View {...dirProps(ar)} style={styles.wrap} testID="trips-panel">
      {state.trips.length === 0 ? (
        <View style={[styles.empty, { backgroundColor: c.card, borderColor: c.border }]}>
          <View style={[styles.emptyIcon, { backgroundColor: c.purpleSoft }]}><RouteIcon size={22} color={c.purple} /></View>
          <Text style={[styles.itemTitle, { color: c.slate }]}>{t('noTrips')}</Text>
          <Text style={[styles.meta, { color: c.mutedForeground }]}>{t('noTripsSub')}</Text>
        </View>
      ) : null}
      {slice.map((trip) => <TripRow key={trip.id} trip={trip} openPassport={openPassport} onReport={() => setReportTrip(trip.id)} />)}
      {pages > 1 ? (
        <View style={styles.pager}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('prev')} testID="trips-prev" disabled={current === 0} onPress={() => { tapFeedback(); setPage(current - 1); }} style={[styles.pageBtn, { backgroundColor: c.purpleSoft, opacity: current === 0 ? 0.4 : 1 }]}>
            <Prev size={18} color={c.purple} />
          </Pressable>
          <Text style={[styles.meta, { color: c.slateSoft, textAlign: align }]}>{t('page')} <Num>{`${current + 1} / ${pages}`}</Num></Text>
          <Pressable accessibilityRole="button" accessibilityLabel={t('next')} testID="trips-next" disabled={current >= pages - 1} onPress={() => { tapFeedback(); setPage(current + 1); }} style={[styles.pageBtn, { backgroundColor: c.purpleSoft, opacity: current >= pages - 1 ? 0.4 : 1 }]}>
            <Next size={18} color={c.purple} />
          </Pressable>
        </View>
      ) : null}
      <ReportModal tripId={reportTrip} onClose={() => setReportTrip(null)} reducedMotion={!!reducedMotion} />
    </View>
  );
}

function TripRow({ trip, openPassport, onReport }: { trip: CompletedTrip; openPassport: (id: string) => void; onReport: () => void }) {
  const c = useColors();
  const { t, ar, align, placeName } = useCopy();
  const [open, setOpen] = useState(false);
  const { state } = useRider();
  const reports = state.incidents.filter((i) => i.rideId === trip.requestId || i.rideId === trip.id);
  const date = new Date(trip.completedAt);
  const dateText = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  const tone = trip.feedback === 'broken' ? 'danger' : trip.feedback === 'weak' ? 'warning' : 'success';
  const dest = trip.destinationId ?? trip.destinationZone;
  const statusLabel = (status: string) => (status === 'approved' ? t('reportApproved') : status === 'rejected' ? t('reportRejected') : t('underReview'));
  return (
    <View style={[styles.item, { backgroundColor: c.card, borderColor: c.border }]} testID={`trip-${trip.id}`}>
      <View style={styles.row}>
        <Pressable accessibilityRole="button" accessibilityLabel={`${t('passport')} ${trip.scooterId}`} onPress={() => openPassport(trip.scooterId)} style={[styles.icon, { backgroundColor: c.magentaSoft }]}>
          <Text style={[styles.unitText, { color: c.magenta }]}>{trip.scooterId}</Text>
        </Pressable>
        <View style={styles.flex}>
          <Text numberOfLines={1} style={[styles.itemTitle, { color: c.slate, textAlign: align }]}>
            {trip.originId ? `${placeName(trip.originId)} ${ar ? '←' : '→'} ` : ''}{placeName(dest)}
          </Text>
          <Num style={[styles.meta, { color: c.mutedForeground, textAlign: align }]}>{`${dateText}${typeof trip.distanceKm === 'number' ? ` · ${trip.distanceKm.toFixed(2)} km` : ''}`}</Num>
        </View>
        <View style={styles.end}>
          <Num style={[styles.itemTitle, { color: c.slate }]}>{typeof trip.fareJod === 'number' ? jod(trip.fareJod) : '—'}</Num>
          <Pill tone={tone}>{t(trip.feedback)}</Pill>
        </View>
      </View>
      {reports.map((r) => (
        <View key={r.id} style={[styles.report, { backgroundColor: c.secondary }]} testID={`trip-report-${r.id}`}>
          <MessageSquareWarning size={14} color={c.purple} />
          <View style={styles.flex}>
            <Text style={[styles.meta, { color: c.slate, fontWeight: '700', textAlign: align }]} numberOfLines={1}>
              {r.category ? t(`cat-${r.category}` as CopyKey) : r.kind === 'hidden-hill' ? t('cat-steep-hill') : t('cat-other')} · {statusLabel(r.status)}
            </Text>
            {r.syncStatus === 'local-only' || r.status === 'pending' ? (
              <View style={styles.localRow}><HardDrive size={11} color={c.mutedForeground} /><Text style={[styles.small, { color: c.mutedForeground, textAlign: align }]}>{t('localOnly')}</Text></View>
            ) : null}
          </View>
        </View>
      ))}
      <View style={[styles.actions, { borderColor: c.border }]}>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} testID={`fare-details-${trip.id}`} onPress={() => { tapFeedback(); setOpen(!open); }} style={styles.toggle}>
          <Text style={[styles.detailsText, { color: c.purple }]}>{t('fareDetails')}</Text>
          <ChevronDown size={16} color={c.purple} style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }} />
        </Pressable>
        <Pressable accessibilityRole="button" testID={`report-trip-${trip.id}`} onPress={() => { tapFeedback(); onReport(); }} style={styles.toggle}>
          <MessageSquareWarning size={15} color={c.magenta} />
          <Text style={[styles.detailsText, { color: c.magenta }]}>{t('reportProblem')}</Text>
        </Pressable>
      </View>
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
  item: { gap: 9, borderRadius: 18, borderWidth: 1, padding: 12 },
  icon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  unitText: { fontSize: 15, fontWeight: '800' },
  itemTitle: { fontSize: 14.5, fontWeight: '700' },
  meta: { fontSize: 12.5, lineHeight: 17 },
  small: { fontSize: 11.5, lineHeight: 15, flexShrink: 1 },
  end: { alignItems: 'flex-end', gap: 4 },
  empty: { alignItems: 'center', gap: 6, borderRadius: 20, borderWidth: 1, borderStyle: 'dashed', padding: 22 },
  emptyIcon: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  report: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, borderRadius: 12, padding: 8 },
  localRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 1 },
  actions: { flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, paddingTop: 4 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 40, paddingHorizontal: 2 },
  detailsText: { fontSize: 13.5, fontWeight: '700' },
  details: { gap: 7 },
  detailLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 5, height: 5, borderRadius: 3 },
  pager: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pageBtn: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});
