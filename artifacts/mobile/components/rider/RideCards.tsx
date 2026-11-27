import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ArrowRight, BatteryMedium, CalendarClock, CarFront, ChevronRight, Clock3, Footprints, Route as RouteIcon, TriangleAlert, Zap } from 'lucide-react-native';
import { useColors } from '@/hooks/useColors';
import { SCOOTERS, assessScooter } from '@/src/engine/physics';
import type { RouteId } from '@/src/engine/physics';
import { plannedRoute, useRider } from '@/src/state/RiderContext';
import type { RideFeedback } from '@/src/state/RiderContext';
import { Button, Num, dirProps, jod, tapFeedback, useCopy } from './kit';
import type { RideModel } from './model';
import { routeOptions } from '@/src/engine/routeOptions';
import { BookingCard } from './BookingCard';
import { ScheduleModal } from './ScheduleModal';

interface CardProps {
  model: RideModel;
  notify: (message: string) => void;
  openPassport: (id: string) => void;
}

/** Fare + savings line shared by Instant and Route. */
function FareBlock({ model, onPurple }: { model: RideModel; onPurple: boolean }) {
  const c = useColors();
  const { t } = useCopy();
  const q = model.quote;
  const main = onPurple ? c.white : c.slate;
  const sub = onPurple ? c.onPurpleMuted : c.mutedForeground;
  if (model.calculatingRoute || !model.route.available) return (
    <Text style={[styles.sub, { color: sub }]}>{model.calculatingRoute ? t('calculatingRoute') : t('routeUnavailable')}</Text>
  );
  return (
    <View style={styles.fareBlock}>
      <View style={styles.fareRow}>
        <Num testID="quoted-fare" style={[styles.fare, { color: main }]}>{jod(model.fare)}</Num>
        {q.passDiscount ? <Text style={[styles.tag, { color: onPurple ? c.purple : c.white, backgroundColor: onPurple ? c.white : c.purple }]}>−40%</Text> : null}
        {q.walkDiscount ? <Text style={[styles.tag, { color: onPurple ? c.purple : c.white, backgroundColor: onPurple ? c.white : c.purple }]}>−30%</Text> : null}
      </View>
      {q.savingsJod > 0 ? (
        <Text style={[styles.savings, { color: sub }]} numberOfLines={1}>
          {t('save')} <Num style={{ color: main, fontWeight: '700' }}>{`${q.savingsJod.toFixed(2)} JOD (${q.savingsPercent}%)`}</Num> {t('vsCar')} · {t('demoEst')}
        </Text>
      ) : null}
    </View>
  );
}

function PrimaryAction({ model, notify, label, onIdle }: { model: RideModel; notify: (m: string) => void; label?: string; onIdle: () => void }) {
  const { t } = useCopy();
  const { startAssignedRide } = useRider();
  const { ride } = model;
  if (ride.status === 'requested' || ride.status === 'evaluating') {
    return <Button testID="request-pending" label={ride.status === 'requested' ? t('requested') : t('evaluating')} onPress={() => undefined} disabled style={styles.flex} />;
  }
  if (ride.status === 'assigned') {
    return (
      <Button
        testID="start-assigned-ride"
        label={t('startRide')}
        icon={<ArrowRight size={17} color="#FFFFFF" />}
        disabled={!model.canTransact || model.state.walletJod < model.fare}
        onPress={() => (model.state.walletJod < model.fare ? notify(t('balanceLow')) : startAssignedRide())}
        style={styles.flex}
      />
    );
  }
  return (
    <Button
      testID="request-scooter"
      label={label ?? t('request')}
      icon={<ArrowRight size={17} color="#FFFFFF" />}
      disabled={!model.canTransact || !model.best || model.busy}
      onPress={onIdle}
      style={styles.flex}
    />
  );
}

function WalkAction({ model, onPurple }: { model: RideModel; onPurple: boolean }) {
  const { t } = useCopy();
  const c = useColors();
  const { setWalkAndSave } = useRider();
  if (model.walkMeters <= 0 || model.busy || !model.walkSafe || !model.route.available || model.calculatingRoute) return null;
  const on = model.state.walkAndSave;
  return (
    <Button
      testID="walk-save-toggle"
      compact
      variant={onPurple ? 'onPurple' : 'outline'}
      accessibilityLabel={on ? t('walkUndo') : `${t('walkSave')} ${jod(model.walkQuote.fareJod)}`}
      onPress={() => setWalkAndSave(!on)}
      style={styles.walkBtn}
      label={
        <View style={styles.walkInner}>
          <View style={styles.walkTop}>
            <Footprints size={13} color={onPurple ? c.white : c.purple} />
            <Text style={[styles.walkLabel, { color: onPurple ? c.white : c.slate }]} numberOfLines={1}>{on ? t('walkUndo') : t('walkSave')}</Text>
          </View>
          {!on ? <Num style={[styles.walkFare, { color: onPurple ? c.onPurpleMuted : c.mutedForeground }]}>{`${jod(model.walkQuote.fareJod)} · ${model.walkMeters} m`}</Num> : null}
        </View>
      }
    />
  );
}

export function InstantCard({ model, notify, openPassport }: CardProps) {
  const c = useColors();
  const { t, ar, align } = useCopy();
  const { requestRide } = useRider();
  const { best, ride } = model;

  const request = () => {
    if (!best) return;
    if (model.state.walletJod < model.fare) notify(t('balanceLow'));
    else requestRide(best.scooter.id);
  };

  if (!best && ride.status !== 'assigned') {
    return (
      <View {...dirProps(ar)} style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]} testID="instant-card">
        <View style={styles.row}>
          <View style={[styles.iconBubble, { backgroundColor: c.dangerSoft }]}><TriangleAlert size={18} color={c.danger} /></View>
          <View style={styles.flex}>
            <Text style={[styles.title, { color: c.slate, textAlign: align }]}>{model.calculatingRoute ? t('calculatingRoute') : !model.route.available ? t('routeUnavailable') : t('noRide')}</Text>
            <Text style={[styles.sub, { color: c.mutedForeground, textAlign: align }]}>{model.route.available ? t('noRideCopy') : t('chooseAnotherPlace')}</Text>
          </View>
        </View>
        <View style={styles.row}>
          <Button testID="simulate-car-backup" variant="purple" label={t('carBackup')} icon={<CarFront size={16} color="#FFFFFF" />} onPress={() => notify(t('carBackupNote'))} style={styles.flex} />
          <WalkAction model={model} onPurple={false} />
        </View>
      </View>
    );
  }

  const unit = best?.scooter ?? SCOOTERS.find((s) => s.id === ride.scooterId) ?? null;
  return (
    <View {...dirProps(ar)} style={[styles.card, { backgroundColor: c.purple, borderColor: c.purple }]} testID="instant-card">
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${t('passport')} ${unit?.id ?? ''}`}
          testID="passport-open-recommended"
          onPress={() => unit && openPassport(unit.id)}
          style={[styles.unit, styles.flex]}
        >
          <View style={[styles.iconBubble, { backgroundColor: 'rgba(255,255,255,0.16)' }]}><Zap size={17} color={c.white} /></View>
          <View style={styles.flex}>
            <Text numberOfLines={1} style={[styles.title, { color: c.white, textAlign: align }]}>
              {ride.status === 'assigned' ? t('assigned') : unit?.name}
            </Text>
            <Text style={[styles.sub, { color: c.onPurpleMuted, textAlign: align }]}>{t('unit')} <Num>{unit?.id ?? ''}</Num></Text>
          </View>
          <ChevronRight size={16} color={c.onPurpleMuted} style={ar ? { transform: [{ scaleX: -1 }] } : undefined} />
        </Pressable>
      </View>
      <View style={styles.statsRow}>
        <View style={[styles.stat, { backgroundColor: 'rgba(255,255,255,0.12)' }]}>
          <BatteryMedium size={16} color={c.white} />
          <Num style={[styles.statValue, { color: c.white }]}>{`${Math.round(best?.arrivalPercent ?? 0)}%`}</Num>
          <Text style={[styles.statLabel, { color: c.onPurpleMuted }]} numberOfLines={1}>{t('arrivalBattery')}</Text>
        </View>
        <View style={[styles.stat, { backgroundColor: 'rgba(255,255,255,0.12)' }]}>
          <Clock3 size={16} color={c.white} />
          <Text style={[styles.statValue, { color: c.white, flexShrink: 1 }]} numberOfLines={2}>{t('arrivesIn')}</Text>
        </View>
      </View>
      <FareBlock model={model} onPurple />
      {ride.recovered && ride.status === 'assigned' ? <Text style={[styles.sub, { color: c.white }]}>{t('detourReady')}</Text> : null}
      {ride.status === 'rejected' ? <Text style={[styles.sub, { color: c.white, textAlign: align }]}>{t('rejected')}</Text> : null}
      <View style={styles.row}>
        <PrimaryAction model={model} notify={notify} onIdle={request} />
        <WalkAction model={model} onPurple />
      </View>
    </View>
  );
}

export function RoutePanel({ model, notify, reducedMotion }: CardProps & { reducedMotion?: boolean }) {
  const c = useColors();
  const { t, ar, align } = useCopy();
  const { setRoute, requestRide, reserveRoute } = useRider();
  const [when, setWhen] = useState<'now' | 'schedule'>('now');
  const [picker, setPicker] = useState(false);
  const { activeBooking } = model;
  const options = useMemo(() => routeOptions(model.state), [model.state]);
  const connected = options.filter((o) => o.available);
  const selected = options.find((o) => o.id === model.state.routeId) ?? null;
  const selectedSafe = !!selected && selected.available && selected.safe;

  const requestNow = () => {
    if (!model.best || !selectedSafe) return;
    if (model.state.walletJod < model.fare) notify(t('balanceLow'));
    else requestRide(model.best.scooter.id);
  };
  const reserve = async (atMs: number) => {
    if (atMs <= Date.now()) { notify(t('pastTime')); return false; }
    if (model.state.walletJod < model.fare) { notify(t('balanceLow')); return false; }
    if (activeBooking) { notify(t('alreadyBooked')); return false; }
    const ok = await reserveRoute(model.state.routeId, model.fare, atMs);
    notify(ok ? t('reserved') : t('reserveFailed'));
    return ok;
  };

  return (
    <View {...dirProps(ar)} style={[styles.card, { backgroundColor: c.purple, borderColor: c.purple }]} testID="route-card">
      <View style={styles.optRow} accessibilityRole="radiogroup">
        {connected.map((o) => {
          const active = o.id === model.state.routeId;
          // Its own hold must not make an otherwise safe reserved ride look unsafe.
          // Do not apply that exemption to a different currently selected journey.
          const heldSafe = activeBooking?.routeId === o.id && !!model.bookingScooter &&
            activeBooking.journey?.originId === model.state.originId &&
            activeBooking.journey?.destinationId === model.state.destinationId &&
            Math.abs((activeBooking.distanceKm ?? activeBooking.journey?.distanceKm ?? -1) - o.route.distanceKm) < 0.000001;
          const safe = o.safe || heldSafe;
          const blocked = model.busy || !safe;
          return (
            <Pressable
              key={o.id}
              accessibilityRole="radio"
              accessibilityState={{ selected: active, disabled: blocked }}
              testID={`route-${o.id.toLowerCase()}`}
              disabled={blocked}
              onPress={() => { tapFeedback(); setRoute(o.id as RouteId); }}
              style={[styles.opt, { backgroundColor: active ? c.white : 'rgba(255,255,255,0.12)', borderColor: active ? c.white : 'rgba(255,255,255,0.28)', opacity: !safe ? 0.6 : 1 }]}
            >
              <View style={styles.optHead}>
                <Num style={[styles.optName, { color: active ? c.purple : c.white }]}>{`Route ${o.id}`}</Num>
                <Num testID={`route-${o.id.toLowerCase()}-fare`} style={[styles.optFare, { color: active ? c.slate : c.white }]}>{jod(o.quote.fareJod)}</Num>
              </View>
              <Num testID={`route-${o.id.toLowerCase()}-meta`} style={[styles.optMeta, { color: active ? c.slateSoft : c.onPurpleMuted }]}>{`${o.displayMinutes} min · ${o.displayDistance} km`}</Num>
              <View style={styles.badges}>
                {connected.length > 1 && o.faster && !o.equalTime ? <Badge on={active} label={t('faster')} testID={`badge-faster-${o.id}`} /> : null}
                {connected.length > 1 && o.cheaper && !o.equalFare ? <Badge on={active} label={t('cheaper')} testID={`badge-cheaper-${o.id}`} /> : null}
                {connected.length > 1 && o.equalTime ? <Badge on={active} muted label={t('sameTime')} /> : null}
                {connected.length > 1 && o.equalFare ? <Badge on={active} muted label={t('sameFare')} /> : null}
              </View>
              {!safe ? <Text style={[styles.optMeta, { color: active ? c.danger : c.white }]} numberOfLines={2}>{t('notSafe')}</Text> : null}
            </Pressable>
          );
        })}
      </View>
      <Text style={[styles.simLabel, { color: c.onPurpleMuted, textAlign: align }]}>
        {t('simRoute')}{connected.length < 2 && options.length ? ` · ${t('altUnavailable')}` : ''}
      </Text>
      <Segmented
        options={[{ key: 'now', label: t('now') }, { key: 'schedule', label: t('schedule') }]}
        value={when}
        onChange={(v) => { setWhen(v as 'now' | 'schedule'); if (v === 'schedule' && !activeBooking) setPicker(true); }}
        disabled={model.busy}
        testPrefix="when"
      />
      {model.best && selectedSafe ? (
        <View style={[styles.miniStat, { backgroundColor: c.purpleSoft, alignSelf: 'flex-start' }]}>
          <BatteryMedium size={14} color={c.purple} />
          <Num style={[styles.miniStatText, { color: c.purple }]}>{`${Math.round(model.best.arrivalPercent)}%`}</Num>
          <Clock3 size={13} color={c.purple} />
          <Text style={[styles.sub, { color: c.purple }]}>{t('arrivesIn')}</Text>
        </View>
      ) : null}
      {(!model.best || !selectedSafe) && !activeBooking && !model.calculatingRoute ? <Text style={[styles.sub, { color: c.white, textAlign: align }]}>{t('noRide')}</Text> : null}
      {model.ride.status === 'rejected' ? <Text style={[styles.sub, { color: c.white, textAlign: align }]}>{t('rejected')}</Text> : null}
      {activeBooking ? (
        <BookingCard booking={activeBooking} model={model} notify={notify} />
      ) : (
        <View style={styles.row}>
          {when === 'schedule' && !model.busy ? (
            <Button testID="reserve-route" label={t('chooseTime')} icon={<CalendarClock size={16} color="#FFFFFF" />} disabled={!model.canTransact || !model.best || !selectedSafe} onPress={() => setPicker(true)} style={styles.flex} />
          ) : (
            <PrimaryAction model={model} notify={notify} onIdle={requestNow} />
          )}
          <WalkAction model={model} onPurple />
        </View>
      )}
      <ScheduleModal
        visible={picker}
        onClose={() => setPicker(false)}
        onConfirm={reserve}
        reducedMotion={!!reducedMotion}
        disabled={!model.canTransact || !model.best || !selectedSafe}
        summary={{
          routeLabel: `Route ${model.state.routeId}`,
          distance: `${selected?.displayDistance ?? model.route.distanceKm.toFixed(2)} km`,
          minutes: `${selected?.displayMinutes ?? '—'} min`,
          fareJod: model.fare,
        }}
      />
    </View>
  );
}

function Badge({ label, on, muted, testID }: { label: string; on: boolean; muted?: boolean; testID?: string }) {
  const c = useColors();
  const bg = muted ? (on ? c.secondary : 'rgba(255,255,255,0.16)') : c.magenta;
  const fg = muted ? (on ? c.slateSoft : c.white) : c.white;
  return <Text testID={testID} style={[styles.badge, { backgroundColor: bg, color: fg }]}>{label}</Text>;
}

function Segmented({ options, value, onChange, disabled, testPrefix }: { options: { key: string; label: string }[]; value: string; onChange: (k: string) => void; disabled?: boolean; testPrefix: string }) {
  const c = useColors();
  return (
    <View style={[styles.segment, { backgroundColor: c.secondary }]} accessibilityRole="tablist">
      {options.map((o) => {
        const active = o.key === value;
        return (
          <Pressable
            key={o.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: active, disabled }}
            testID={`${testPrefix}-${o.key.toLowerCase()}`}
            disabled={disabled}
            onPress={() => { tapFeedback(); onChange(o.key); }}
            style={[styles.segmentBtn, active && { backgroundColor: c.purple }, disabled && !active && { opacity: 0.5 }]}
          >
            <Text style={[styles.segmentText, { color: active ? c.white : c.slateSoft }]} numberOfLines={1}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function ActiveRideCard({ model, notify }: CardProps) {
  const c = useColors();
  const { t, ar, align } = useCopy();
  const { state, advanceRide, reportHill, activateRecovery, finishRide } = useRider();
  const ride = model.ride;
  const battery = Math.max(0, ((ride.availableEnergyWh - ride.tripEnergyWh * ride.progress) / ride.usableEnergyWh) * 100);
  const totalKm = model.route.distanceKm;
  const incident = state.incidents.find((i) => i.id === ride.incidentId);
  const scooter = SCOOTERS.find((s) => s.id === ride.scooterId);
  const recoveryAvailable = Boolean(
    ride.routeId === 'A' && !ride.recovered && scooter &&
    assessScooter(scooter, plannedRoute(state, 'B', ride.walkAndSave, ride.reverseDirection), state.riderWeightKg, state.weather).eligible,
  );
  const finished = ride.progress >= 1;
  const feedback = (f: RideFeedback) => {
    finishRide(f);
    notify(f === 'broken' ? t('savedBroken') : t('savedSmooth'));
  };

  return (
    <View {...dirProps(ar)} style={[styles.card, { backgroundColor: c.purple, borderColor: c.purple }]} testID="active-ride-card">
      <View style={styles.row}>
        <View style={styles.flex}>
          <Text style={[styles.title, { color: c.white, textAlign: align }]}>{finished ? t('howWasIt') : t('activeRide')}</Text>
          <Text style={[styles.sub, { color: c.onPurpleMuted, textAlign: align }]}>
            {t('simulatedRide')} · <Num>{`${(ride.progress * totalKm).toFixed(2)} / ${totalKm.toFixed(2)} km`}</Num>
          </Text>
        </View>
        <View style={[styles.batteryBadge, { backgroundColor: 'rgba(255,255,255,0.12)' }]}>
          <BatteryMedium size={16} color={c.white} />
          <Num style={[styles.statValue, { color: c.white }]}>{`${battery.toFixed(0)}%`}</Num>
        </View>
      </View>
      <View style={[styles.track, { backgroundColor: 'rgba(255,255,255,0.2)' }]} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(ride.progress * 100) }}>
        <View style={[styles.trackFill, { backgroundColor: c.white, width: `${Math.max(2, ride.progress * 100)}%` }]} />
      </View>
      {ride.recovered ? <Text style={[styles.sub, { color: c.onPurpleMuted }]}>{t('fareLocked')}: <Num>{jod(ride.fareJod)}</Num></Text> : null}
      {finished ? (
        <View style={styles.feedbackRow}>
          <View style={styles.row}>
            <Button compact testID="feedback-smooth" variant="onPurple" label={t('smooth')} onPress={() => feedback('smooth')} style={styles.flex} />
            <Button compact testID="feedback-weak" variant="onPurple" label={t('weak')} onPress={() => feedback('weak')} style={styles.flex} />
          </View>
          <Button compact testID="feedback-broken" label={t('broken')} onPress={() => feedback('broken')} />
        </View>
      ) : (
        <>
          {ride.incidentReported ? (
            <Text accessibilityLiveRegion="polite" style={[styles.sub, { color: c.white, textAlign: align }]}>
              {ride.incidentApproved ? t('reportApproved') : incident?.status === 'rejected' ? t('reportRejected') : t('pendingReview')}
            </Text>
          ) : null}
          {recoveryAvailable ? (
            <Button compact variant="onPurple" testID="activate-route-recovery" label={t('gentlerDetour')} icon={<RouteIcon size={14} color="#FFFFFF" />} onPress={() => { activateRecovery(); notify(t('detourActivated')); }} />
          ) : ride.recovered ? <Text style={[styles.sub, { color: c.onPurpleMuted, textAlign: align }]}>{t('detourOn')}</Text> : null}
          <View style={styles.row}>
            <Button compact variant="onPurple" testID="report-hidden-hill" label={t('reportHill')} disabled={ride.incidentReported || ride.progress <= 0} onPress={reportHill} style={styles.flex} />
            <Button compact testID="advance-ride" label={t('continueRide')} icon={<ArrowRight size={15} color="#FFFFFF" />} onPress={advanceRide} style={styles.flex} />
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { borderRadius: 24, borderWidth: 1, padding: 14, gap: 11 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  unit: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconBubble: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 16, fontWeight: '700', letterSpacing: -0.2 },
  sub: { fontSize: 12.5, lineHeight: 17 },
  statsRow: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 8 },
  statValue: { fontSize: 14, fontWeight: '700' },
  statLabel: { fontSize: 11, flexShrink: 1 },
  fareBlock: { gap: 2 },
  fareRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  fare: { fontSize: 26, fontWeight: '800', letterSpacing: -0.6 },
  tag: { fontSize: 11, fontWeight: '800', borderRadius: 6, overflow: 'hidden', paddingHorizontal: 5, paddingVertical: 1 },
  savings: { fontSize: 12 },
  walkBtn: { minWidth: 112, maxWidth: 136, minHeight: 50, paddingHorizontal: 10 },
  walkInner: { alignItems: 'center' },
  walkTop: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  walkLabel: { fontSize: 13, fontWeight: '700' },
  walkFare: { fontSize: 11, marginTop: 1 },
  segment: { flexDirection: 'row', borderRadius: 13, padding: 3 },
  segmentBtn: { flex: 1, minHeight: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  segmentText: { fontSize: 13, fontWeight: '700' },
  miniStat: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 6 },
  miniStatText: { fontSize: 13, fontWeight: '700' },
  booking: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 14, padding: 10 },
  bookingTitle: { fontSize: 13, fontWeight: '700' },
  track: { height: 7, borderRadius: 4, overflow: 'hidden' },
  trackFill: { height: 7, borderRadius: 4 },
  feedbackRow: { gap: 6 },
  optRow: { flexDirection: 'row', gap: 8 },
  opt: { flex: 1, borderRadius: 16, borderWidth: 1, padding: 10, gap: 3 },
  optHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 6 },
  optName: { fontSize: 13, fontWeight: '800' },
  optFare: { fontSize: 15, fontWeight: '800' },
  optMeta: { fontSize: 12, fontWeight: '600' },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, minHeight: 18 },
  badge: { fontSize: 10.5, fontWeight: '800', borderRadius: 6, overflow: 'hidden', paddingHorizontal: 6, paddingVertical: 2 },
  simLabel: { fontSize: 11, fontWeight: '600', marginTop: -4 },
  batteryBadge: { flexDirection: 'row', alignItems: 'center', flexShrink: 0, gap: 6, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 8 },
});
