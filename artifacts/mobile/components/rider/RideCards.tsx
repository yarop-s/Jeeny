import React, { useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ArrowRight, BatteryMedium, CalendarClock, Clock3, Info, Flag, Footprints, MapPinned, Mountain, Navigation, Route as RouteIcon, TriangleAlert, Zap } from 'lucide-react-native';
import { useColors } from '@/hooks/useColors';
import { assessScooter } from '@/src/engine/physics';
import { currentFleet } from '@/src/engine/fleet';
import type { RouteId } from '@/src/engine/physics';
import { plannedRoute, useRider } from '@/src/state/RiderContext';
import type { RideFeedback } from '@/src/state/RiderContext';
import { Button, Num, dirProps, jod, tapFeedback, useCopy } from './kit';
import type { RideModel } from './model';
import { routeOptions } from '@/src/engine/routeOptions';
import { BookingCard } from './BookingCard';
import { ScheduleModal } from './ScheduleModal';
import { rx, sx, totalOf } from './contract';
import type { FareQuoteX } from './contract';
import { FareComparison, InfoSheet } from './FareComparison';

interface CardProps {
  model: RideModel;
  notify: (message: string) => void;
  openPassport: (id: string) => void;
}
interface IdleProps extends CardProps {
  onRequest: (unitId: string) => void;
  onFree: () => void;
}

const flexFeeOf = (q: FareQuoteX) => (q.pickupFlexFeeJod ?? 0) + (q.dropoffFlexFeeJod ?? 0);

/** Scooter total, car estimate and percentage saving in one block, directly above actions. */
function FareSummary({ model }: { model: RideModel }) {
  const { t } = useCopy();
  const q = model.quote as FareQuoteX;
  const fee = flexFeeOf(q);
  const tags = [q.passDiscount ? '−40%' : '', q.walkDiscount ? '−30%' : ''].filter(Boolean);
  const status = model.calculatingRoute ? t('calculatingRoute') : !model.route.available ? t('routeUnavailable') : null;
  return (
    <FareComparison
      comparison={model.comparison}
      scooterTotal={totalOf(q)}
      tags={tags}
      status={status}
      details={fee > 0 ? [t('flexFee').replace('{x}', fee.toFixed(2))] : []}
    />
  );
}

function PrimaryAction({ model, notify, label, onIdle }: { model: RideModel; notify: (m: string) => void; label?: string; onIdle: () => void }) {
  const { t } = useCopy();
  const { startAssignedRide } = useRider();
  const { ride } = model;
  if (ride.status === 'requested' || ride.status === 'evaluating') {
    return <Button testID="request-pending" label={ride.status === 'requested' ? t('requested') : t('evaluating')} onPress={() => undefined} disabled style={styles.primary} />;
  }
  if (ride.status === 'assigned') {
    return (
      <Button
        testID="start-assigned-ride"
        label={t('startRide')}
        icon={<ArrowRight size={17} color="#FFFFFF" />}
        disabled={!model.canTransact || model.state.walletJod < model.fare}
        onPress={() => (model.state.walletJod < model.fare ? notify(t('balanceLow')) : startAssignedRide())}
        style={styles.primary}
      />
    );
  }
  return (
    <Button
      testID="request-scooter"
      label={label ?? t('request')}
      disabled={!model.canTransact || !model.best || model.busy}
      onPress={onIdle}
      style={styles.primary}
    />
  );
}

function WalkAction({ model }: { model: RideModel }) {
  const { t } = useCopy();
  const c = useColors();
  const { setWalkAndSave } = useRider();
  if (model.walkMeters <= 0 || model.busy || !model.walkSafe || !model.route.available || model.calculatingRoute || sx(model.state).freeRide) return null;
  const on = model.state.walkAndSave;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      testID="walk-save-toggle"
      accessibilityLabel={on ? t('walkUndo') : `${t('walkSave')} ${jod(totalOf(model.walkQuote))}`}
      onPress={() => { tapFeedback(); setWalkAndSave(!on); }}
      style={({ pressed }) => [styles.walkBtn, { borderColor: on ? c.onPurpleMuted : c.onPurpleLine, backgroundColor: pressed || on ? c.onPurpleSurface : 'transparent', opacity: pressed ? 0.8 : 1 }]}
    >
      <View style={styles.walkTop}>
        <Footprints size={14} color={c.onPurpleMuted} />
        <Text style={[styles.walkLabel, { color: c.white }]} numberOfLines={1}>{on ? t('walkUndo') : t('walkSave')}</Text>
      </View>
      {!on ? <Num style={[styles.walkFare, { color: c.onPurpleMuted }]}>{`${jod(totalOf(model.walkQuote))} · ${Math.round(model.walkMeters)} m`}</Num> : null}
    </Pressable>
  );
}

function FreeLink({ model, onFree }: { model: RideModel; onFree: () => void }) {
  const c = useColors();
  const { t } = useCopy();
  if (!model.canFreeRide) return null;
  return (
    <Pressable
      accessibilityRole="button"
      testID="ride-freely"
      hitSlop={6}
      onPress={() => { tapFeedback(); onFree(); }}
      style={({ pressed }) => [styles.freeLink, { borderColor: c.onPurpleLine, backgroundColor: pressed ? c.onPurpleSurface : 'transparent' }]}
    >
      <Navigation size={13} color={c.onPurpleMuted} />
      <Text style={[styles.freeText, { color: c.white }]} numberOfLines={1}>{t('rideFree')}</Text>
    </Pressable>
  );
}

export function NoSafeCard({ model, onFree }: { model: RideModel; onFree?: () => void }) {
  const c = useColors();
  const { t, ar, align } = useCopy();
  return (
    <View {...dirProps(ar)} style={[styles.card, styles.purpleCard, { backgroundColor: c.purple, borderColor: c.purple }]} testID="instant-card">
      <View style={styles.row}>
        <View style={[styles.iconBubble, { backgroundColor: c.dangerSoft }]}><TriangleAlert size={18} color={c.danger} /></View>
        <View style={styles.flex}>
          <Text testID="no-safe-scooter" style={[styles.title, { color: c.white, textAlign: align }]}>{model.calculatingRoute ? t('calculatingRoute') : !model.route.available ? t('routeUnavailable') : t('noRide')}</Text>
          <Text numberOfLines={2} style={[styles.sub, { color: c.onPurpleMuted, textAlign: align }]}>{model.route.available ? t('noRideCopy') : t('chooseAnotherPlace')}</Text>
        </View>
      </View>
      <View style={styles.row}>
        {model.canFreeRide && onFree ? <FreeLink model={model} onFree={onFree} /> : null}
        <WalkAction model={model} />
      </View>
    </View>
  );
}

/** Battery, ETA and unit id on one compact line. */
function UnitFacts({ model, unitId, showEta = true }: { model: RideModel; unitId?: string; showEta?: boolean }) {
  const c = useColors();
  const { t } = useCopy();
  const pct = Math.round(model.best?.arrivalPercent ?? 0);
  return (
    <View style={styles.facts}>
      <View style={styles.fact} accessibilityLabel={`${pct}% ${t('arrivalBattery')}`}>
        <BatteryMedium size={15} color={c.onPurpleMuted} />
        <Num testID="arrival-battery" style={[styles.factVal, { color: c.onPurpleMuted }]}>{`${pct}%`}</Num>
      </View>
      {showEta ? (
        <View style={styles.fact}>
          <Clock3 size={13} color={c.onPurpleMuted} />
          <Text numberOfLines={1} style={[styles.factVal, { color: c.onPurpleMuted }]}>{t('etaShort')}</Text>
        </View>
      ) : null}
      {unitId ? <Num style={[styles.factId, { color: c.onPurpleMuted }]}>{`#${unitId}`}</Num> : null}
    </View>
  );
}

export function InstantCard({ model, openPassport, onRequest, onFree, notify }: IdleProps) {
  const c = useColors();
  const { t, ar, align } = useCopy();
  const { best, ride } = model;

  if (!best && ride.status !== 'assigned') return <NoSafeCard model={model} onFree={onFree} />;

  const unit = best?.scooter ?? currentFleet(model.state).find((s) => s.id === ride.scooterId) ?? null;
  return (
    <View {...dirProps(ar)} style={[styles.card, styles.purpleCard, { backgroundColor: c.purple, borderColor: c.purple }]} testID="instant-card">
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${t('passport')} ${unit?.id ?? ''}`}
          testID="passport-open-recommended"
          onPress={() => unit && openPassport(unit.id)}
          style={[styles.unit, styles.flex]}
        >
          <View style={[styles.iconBubble, { backgroundColor: c.onPurpleSurface }]}><Zap size={16} color={c.onPurpleMuted} /></View>
          <View style={[styles.flex, styles.unitLine]}>
            <Text numberOfLines={1} style={[styles.title, styles.unitName, { color: c.white, textAlign: align }]}>{ride.status === 'assigned' ? t('assigned') : unit?.name}</Text>
            <UnitFacts model={model} />
          </View>
        </Pressable>
        <FreeLink model={model} onFree={onFree} />
      </View>
      {ride.recovered && ride.status === 'assigned' ? <Text style={[styles.sub, { color: c.onPurpleMuted }]} numberOfLines={1}>{t('detourReady')}</Text> : null}
      {ride.status === 'rejected' ? <Text style={[styles.sub, { color: c.onPurpleMuted, textAlign: align }]} numberOfLines={1}>{t('rejected')}</Text> : null}
      <FareSummary model={model} />
      <View style={styles.row}>
        <PrimaryAction model={model} notify={notify} onIdle={() => best && onRequest(best.scooter.id)} />
        <WalkAction model={model} />
      </View>
    </View>
  );
}

export function RoutePanel({ model, notify, reducedMotion, onRequest, onFree }: IdleProps & { reducedMotion?: boolean }) {
  const c = useColors();
  const { t, ar, align } = useCopy();
  const { setRoute, reserveRoute } = useRider();
  const [picker, setPicker] = useState(false);
  const [warnOpen, setWarnOpen] = useState(false);
  const warnBtn = useRef<React.ComponentRef<typeof View>>(null);
  const { activeBooking } = model;
  const options = useMemo(() => routeOptions(model.state), [model.state]);
  const connected = options.filter((o) => o.available);
  const selected = options.find((o) => o.id === model.state.routeId) ?? null;
  const selectedSafe = !!selected && selected.available && selected.safe;
  const total = totalOf(model.quote);
  const pair = connected.length > 1 && connected.every((o) => o.safe);
  const shared = pair && connected[0].equalTime && connected[0].equalFare ? t('sameFareTime')
    : pair && connected[0].equalTime ? t('sameTime') : pair && connected[0].equalFare ? t('sameFare') : '';

  const reserve = async (atMs: number) => {
    if (atMs <= Date.now()) { notify(t('pastTime')); return false; }
    if (model.state.walletJod < total) { notify(t('balanceLow')); return false; }
    if (activeBooking) { notify(t('alreadyBooked')); return false; }
    const ok = await reserveRoute(model.state.routeId, total, atMs);
    notify(ok ? t('reserved') : t('reserveFailed'));
    return ok;
  };

  if (activeBooking) {
    return (
      <View {...dirProps(ar)} style={styles.bookingWrap} testID="route-card">
        <BookingCard booking={activeBooking} model={model} notify={notify} />
      </View>
    );
  }

  const noSafe = (!model.best || !selectedSafe) && !model.calculatingRoute && !model.busy;
  const canSchedule = !model.busy && !sx(model.state).freeRide;
  const note = noSafe ? `${t('noRide')} ${t('noRideCopy')}`
    : model.ride.status === 'rejected' ? t('rejected')
    : model.ride.recovered && model.ride.status === 'assigned' ? t('detourReady')
    : shared || (connected.length < 2 && options.length ? t('altUnavailable') : t('simRoute'));

  const warning = noSafe || model.ride.status === 'rejected';
  return (
    <View {...dirProps(ar)} style={[styles.card, styles.purpleCard, { backgroundColor: c.purple, borderColor: c.purple }]} testID="route-card">
      <View style={styles.optRow} accessibilityRole="radiogroup">
        {connected.map((o) => {
          const active = o.id === model.state.routeId;
          const blocked = model.busy || !o.safe;
          return (
            <Pressable
              key={o.id}
              accessibilityRole="radio"
              aria-checked={active}
              accessibilityState={{ checked: active, disabled: blocked }}
              testID={`route-${o.id.toLowerCase()}`}
              disabled={blocked}
              onPress={() => { tapFeedback(); setRoute(o.id as RouteId); }}
              style={[styles.opt, { backgroundColor: active ? c.onPurpleSurface : 'transparent', borderColor: active ? c.onPurpleMuted : c.onPurpleLine, borderWidth: active ? 2 : 1.5, opacity: !o.safe ? 0.55 : 1 }]}
            >
              <View style={styles.optHead}>
                <Text numberOfLines={1} style={[styles.optName, { color: c.white }]}>{`${ar ? 'المسار' : 'Route'} ${o.id}`}</Text>
                <Num testID={`route-${o.id.toLowerCase()}-fare`} style={[styles.optFare, { color: c.white }]}>{jod(totalOf(o.quote))}</Num>
              </View>
              <View style={styles.optHead}>
                <Num testID={`route-${o.id.toLowerCase()}-meta`} style={[styles.optMeta, { color: c.onPurpleMuted }]}>{`${o.displayMinutes} min · ${o.displayDistance} km`}</Num>
                {o.safe && pair && o.faster && !o.equalTime ? <Badge label={t('faster')} testID={`badge-faster-${o.id}`} />
                  : pair && o.cheaper && !o.equalFare ? <Badge label={t('cheaper')} testID={`badge-cheaper-${o.id}`} /> : null}
              </View>
              {!o.safe ? <Text testID={`route-${o.id.toLowerCase()}-unavailable`} style={[styles.sub, { color: c.white, textAlign: align }]}>{t('notSafe')}</Text> : null}
            </Pressable>
          );
        })}
      </View>
        {warning ? (
          <Pressable ref={warnBtn} accessibilityRole="button" accessibilityLabel={note} testID="route-warning-info" onPress={() => setWarnOpen(true)} style={[styles.warn]}>
            <Info size={14} color={c.onPurpleMuted} />
            <Text testID={noSafe ? 'no-safe-scooter' : undefined} style={[styles.sub, styles.flex, { color: c.onPurpleMuted, textAlign: align }]}>{noSafe ? t('notSafe') : note}</Text>
          </Pressable>
        ) : (
          <Text testID={shared ? 'route-shared-summary' : undefined} numberOfLines={2} style={[styles.sub, { color: c.onPurpleMuted, textAlign: align }]}>{note}</Text>
        )}
      <View style={styles.tools}>
        {model.best && selectedSafe ? <UnitFacts model={model} showEta={false} /> : <View />}
        <View style={styles.row}>
          <FreeLink model={model} onFree={onFree} />
          {canSchedule ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('scheduleExact')}
              accessibilityState={{ disabled: !model.canTransact || !model.best || !selectedSafe }}
              disabled={!model.canTransact || !model.best || !selectedSafe}
              testID="reserve-route"
              onPress={() => { tapFeedback(); setPicker(true); }}
              style={({ pressed }) => [styles.schedBtn, { borderColor: c.onPurpleLine, backgroundColor: pressed ? c.onPurpleSurface : 'transparent', opacity: !model.canTransact || !model.best || !selectedSafe ? 0.4 : 1 }]}
            >
              <CalendarClock size={16} color={c.onPurpleMuted} />
              <Text style={[styles.freeText, { color: c.white }]} numberOfLines={1}>{t('schedule')}</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
      <FareSummary model={model} />
      <View style={styles.row}>
        <PrimaryAction model={model} notify={notify} onIdle={() => model.best && selectedSafe && onRequest(model.best.scooter.id)} />
        <WalkAction model={model} />
      </View>
      <InfoSheet visible={warnOpen} onClose={() => setWarnOpen(false)} title={noSafe ? t('noRide') : t('rejected')} returnFocus={warnBtn} closeTestID="route-warning-close">
        <Text testID="route-warning-full" style={[styles.sub, { color: c.slate, textAlign: align, fontSize: 14, lineHeight: 20 }]}>{note}</Text>
      </InfoSheet>
      <ScheduleModal
        visible={picker}
        onClose={() => setPicker(false)}
        onConfirm={reserve}
        reducedMotion={!!reducedMotion}
        disabled={!model.canTransact || !model.best || !selectedSafe}
        summary={{
          routeLabel: model.state.routeId === 'A' ? t('routeA') : t('routeB'),
          distance: `${selected?.displayDistance ?? model.route.distanceKm.toFixed(2)} km`,
          minutes: `${selected?.displayMinutes ?? '—'} min`,
          fareJod: total,
          quote: model.quote,
        }}
      />
    </View>
  );
}

function Badge({ label, danger, testID }: { label: string; danger?: boolean; testID?: string }) {
  const c = useColors();
  return <Text testID={testID} numberOfLines={1} style={[styles.badge, { backgroundColor: c.onPurpleSurface, color: c.onPurpleMuted }]}>{label}</Text>;
}

const fmtTime = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

export function ActiveRideCard({ model, notify, onChangeDrop, onEndFree, onFeedback }: CardProps & { onChangeDrop: () => void; onEndFree: () => void; onFeedback: (f: RideFeedback) => void }) {
  const c = useColors();
  const { t, ar, align } = useCopy();
  const { state, advanceRide, reportHill, activateRecovery } = useRider();
  const ride = model.ride;
  const r = rx(ride);
  const free = !!r.freeRide;
  const battery = Math.max(0, ((ride.availableEnergyWh - ride.tripEnergyWh * ride.progress) / ride.usableEnergyWh) * 100);
  const totalKm = model.route.distanceKm;
  const travelled = totalKm * ride.progress;
  const elapsed = r.elapsedSeconds ?? (travelled / 18) * 3600;
  const incident = state.incidents.find((i) => i.id === ride.incidentId);
  const scooter = currentFleet(state).find((s) => s.id === ride.scooterId);
  const recoveryAvailable = Boolean(
    !free && ride.routeId === 'A' && !ride.recovered && scooter &&
    !state.brokenScooterIds.includes(scooter.id) &&
    !state.bookings.some((b) => b.status === 'booked' && b.reservedScooterId === scooter.id) &&
    assessScooter(scooter, plannedRoute(state, 'B', ride.walkAndSave, ride.reverseDirection), state.riderWeightKg, state.weather).eligible,
  );
  const finished = ride.progress >= 1 && (!free || ride.freeRideSettled === true);
  const fareNow = free ? totalOf(model.quote) : (r.paidJod ?? ride.fareJod);

  return (
    <View {...dirProps(ar)} style={[styles.card, { backgroundColor: c.purple, borderColor: c.purple }]} testID="active-ride-card">
      <View style={styles.row}>
        <View style={styles.flex}>
          <Text style={[styles.title, { color: c.white, textAlign: align }]} numberOfLines={1}>{finished ? t('howWasIt') : free ? t('freeNoDest') : t('activeRide')}</Text>
          <Text style={[styles.sub, { color: c.onPurpleMuted, textAlign: align }]} numberOfLines={1}>{free ? t('freeCircuit') : t('simulatedRide')}</Text>
        </View>
        <View style={[styles.chip, { backgroundColor: 'rgba(255,255,255,0.14)' }]}>
          <BatteryMedium size={16} color={c.white} />
          <Num style={[styles.chipVal, { color: c.white }]}>{`${battery.toFixed(0)}%`}</Num>
        </View>
      </View>
      <View style={[styles.track, { backgroundColor: 'rgba(255,255,255,0.2)' }]} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(ride.progress * 100) }}>
        <View style={[styles.trackFill, { backgroundColor: c.white, width: `${Math.max(2, ride.progress * 100)}%` }]} />
      </View>
      {ride.recovered ? <Text testID="recovered-route-note" style={[styles.sub, { color: c.white }]}>{t('detourPaid')}</Text> : null}
      <View style={[styles.liveRow, { backgroundColor: 'rgba(255,255,255,0.1)' }]}>
        <Live label={t('travelled')} value={free ? `${travelled.toFixed(2)} km` : `${travelled.toFixed(2)} / ${totalKm.toFixed(2)} km`} testID="active-distance" />
        <Live label={t('elapsed')} value={fmtTime(elapsed)} testID="active-elapsed" />
        <Live label={free ? t('liveFare') : t('fare')} value={jod(fareNow)} testID="active-fare" />
      </View>
      {finished ? (
        <View style={styles.feedbackRow}>
          <View style={styles.row}>
            <Button compact testID="feedback-smooth" variant="onPurple" label={t('smooth')} onPress={() => onFeedback('smooth')} style={styles.flex} />
            <Button compact testID="feedback-weak" variant="onPurple" label={t('weak')} onPress={() => onFeedback('weak')} style={styles.flex} />
          </View>
          <Button compact testID="feedback-broken" label={t('broken')} onPress={() => onFeedback('broken')} />
        </View>
      ) : (
        <>
          {ride.incidentReported ? (
            <Text accessibilityLiveRegion="polite" numberOfLines={1} style={[styles.sub, { color: c.white, textAlign: align }]}>
              {ride.incidentApproved ? t('reportApproved') : incident?.status === 'rejected' ? t('reportRejected') : `${t('hillSaved')} · ${t('underReview')}`}
            </Text>
          ) : null}
          {recoveryAvailable ? (
            <Button compact variant="onPurple" testID="activate-route-recovery" label={t('gentlerDetour')} icon={<RouteIcon size={14} color="#FFFFFF" />} onPress={() => { activateRecovery(); notify(t('detourActivated')); }} />
          ) : null}
          <View style={styles.row}>
            <IconAction testID="report-hidden-hill" label={t('reportHill')} disabled={ride.incidentReported || ride.progress <= 0} onPress={() => { reportHill(); notify(t('hillSaved')); }}>
              <Mountain size={18} color={c.white} />
            </IconAction>
            {!free ? <IconAction testID="safe-stop" label={ar ? 'توقف آمن أو أبلغ عن عطل' : 'Safe stop or report breakdown'} onPress={onEndFree}>
              <TriangleAlert size={18} color={c.white} />
            </IconAction> : null}
            {free ? (
              <IconAction testID="choose-stop" label={t('chooseStop')} onPress={onChangeDrop}>
                <MapPinned size={18} color={c.white} />
              </IconAction>
            ) : null}
            {free ? (
              <Button compact testID="end-free-ride" label={t('endHere')} icon={<Flag size={15} color="#FFFFFF" />} onPress={onEndFree} style={styles.flex} />
            ) : (
              <Button compact variant="onPurple" testID="change-dropoff" label={t('changeDrop')} icon={<MapPinned size={15} color="#FFFFFF" />} onPress={onChangeDrop} style={styles.flex} />
            )}
            <IconAction testID="advance-ride" label={t('continueRide')} disabled={ride.progress >= 1} onPress={advanceRide}>
              <ArrowRight size={18} color={c.white} style={ar ? { transform: [{ scaleX: -1 }] } : undefined} />
            </IconAction>
          </View>
        </>
      )}
    </View>
  );
}

function Live({ label, value, testID }: { label: string; value: string; testID: string }) {
  const c = useColors();
  return (
    <View style={styles.live}>
      <Text numberOfLines={1} style={[styles.liveLabel, { color: c.onPurpleMuted }]}>{label}</Text>
      <Num testID={testID} style={[styles.liveVal, { color: c.white }]}>{value}</Num>
    </View>
  );
}

function IconAction({ children, label, onPress, disabled, testID }: { children: React.ReactNode; label: string; onPress: () => void; disabled?: boolean; testID: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      testID={testID}
      disabled={disabled}
      onPress={() => { tapFeedback(); onPress(); }}
      style={({ pressed }) => [styles.iconAction, { opacity: disabled ? 0.4 : 1, transform: [{ scale: pressed ? 0.95 : 1 }] }]}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  primary: { flex: 1, minWidth: 0, minHeight: 48, paddingHorizontal: 10 },
  card: { borderRadius: 22, borderWidth: 1, padding: 10, gap: 6, shadowColor: '#2A1240', shadowOpacity: 0.07, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 2 },
  purpleCard: { padding: 8, gap: 5 },
  bookingWrap: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  unit: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconBubble: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 15.5, fontWeight: '800', letterSpacing: -0.2 },
  sub: { fontSize: 12.5, lineHeight: 17, fontWeight: '600' },
  unitLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10, rowGap: 1 },
  unitName: { flexShrink: 1, maxWidth: '100%' },
  warn: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 28 },
  facts: { flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 3, flexShrink: 1 },
  factVal: { fontSize: 12.5, fontWeight: '700' },
  factId: { fontSize: 12, fontWeight: '600' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 11, paddingHorizontal: 9, minHeight: 32 },
  chipVal: { fontSize: 13, fontWeight: '700' },
  walkBtn: { minWidth: 100, maxWidth: 124, minHeight: 48, borderRadius: 16, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  walkTop: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  walkLabel: { fontSize: 13, fontWeight: '700' },
  walkFare: { fontSize: 11, marginTop: 1 },
  freeLink: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 32, borderRadius: 12, borderWidth: 1, paddingHorizontal: 9 },
  freeText: { fontSize: 12.5, fontWeight: '700' },
  schedBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 32, borderRadius: 12, borderWidth: 1, paddingHorizontal: 9 },
  tools: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  track: { height: 7, borderRadius: 4, overflow: 'hidden' },
  trackFill: { height: 7, borderRadius: 4 },
  liveRow: { flexDirection: 'row', borderRadius: 14, paddingVertical: 7, paddingHorizontal: 6 },
  live: { flex: 1, alignItems: 'center', gap: 1 },
  liveLabel: { fontSize: 11.5, fontWeight: '600' },
  liveVal: { fontSize: 14, fontWeight: '800' },
  iconAction: { width: 46, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.28)', backgroundColor: 'rgba(255,255,255,0.14)' },
  feedbackRow: { gap: 6 },
  optRow: { flexDirection: 'row', gap: 8 },
  opt: { flex: 1, minWidth: 0, borderRadius: 14, borderWidth: 1.5, paddingHorizontal: 9, paddingVertical: 5, gap: 1 },
  optHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4 },
  optName: { fontSize: 13, fontWeight: '800', flexShrink: 0 },
  optFare: { fontSize: 13.5, fontWeight: '800', flexShrink: 0 },
  optMeta: { fontSize: 12, fontWeight: '600' },
  badge: { fontSize: 10.5, fontWeight: '800', borderRadius: 6, overflow: 'hidden', paddingHorizontal: 5, paddingVertical: 1, flexShrink: 1 },
});
