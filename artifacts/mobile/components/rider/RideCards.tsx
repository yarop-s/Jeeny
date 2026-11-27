import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { ArrowRight, BatteryMedium, CalendarClock, ChevronRight, Clock3, Flag, Footprints, MapPinned, Mountain, Navigation, Route as RouteIcon, TriangleAlert, Zap } from 'lucide-react-native';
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
import { FareComparison } from './FareComparison';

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

/** Final total with discount tags and a visible flex-fee hint. Scooter-only. */
function FareBlock({ model, onPurple }: { model: RideModel; onPurple: boolean }) {
  const c = useColors();
  const { t } = useCopy();
  const q = model.quote as FareQuoteX;
  const main = onPurple ? c.white : c.slate;
  const sub = onPurple ? c.onPurpleMuted : c.mutedForeground;
  if (model.calculatingRoute || !model.route.available) return (
    <Text style={[styles.sub, { color: sub }]}>{model.calculatingRoute ? t('calculatingRoute') : t('routeUnavailable')}</Text>
  );
  const fee = flexFeeOf(q);
  return (
    <View style={styles.fareRow}>
      <Num testID="quoted-fare" style={[styles.fare, { color: main }]}>{jod(totalOf(q))}</Num>
      {q.passDiscount ? <Text style={[styles.tag, { color: onPurple ? c.purple : c.white, backgroundColor: onPurple ? c.white : c.purple }]}>−40%</Text> : null}
      {q.walkDiscount ? <Text style={[styles.tag, { color: onPurple ? c.purple : c.white, backgroundColor: onPurple ? c.white : c.purple }]}>−30%</Text> : null}
      {fee > 0 ? <Text numberOfLines={1} style={[styles.feeHint, { color: sub }]}>{t('flexFee').replace('{x}', fee.toFixed(2))}</Text> : null}
    </View>
  );
}

function PrimaryAction({ model, notify, label, onIdle, compact }: { model: RideModel; notify: (m: string) => void; label?: string; onIdle: () => void; compact?: boolean }) {
  const { t } = useCopy();
  const { startAssignedRide } = useRider();
  const { ride } = model;
  if (ride.status === 'requested' || ride.status === 'evaluating') {
    return <Button testID="request-pending" label={ride.status === 'requested' ? t('requested') : t('evaluating')} onPress={() => undefined} disabled style={styles.flex} />;
  }
  if (ride.status === 'assigned') {
    // Fare already confirmed in the fee step; starting just debits that confirmed amount.
    return (
      <Button
        testID="start-assigned-ride"
        compact={compact}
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
      compact={compact}
      label={label ?? t('request')}
      icon={<ArrowRight size={17} color="#FFFFFF" />}
      disabled={!model.canTransact || !model.best || model.busy}
      onPress={onIdle}
      style={styles.flex}
    />
  );
}

function WalkAction({ model, onPurple, compact }: { model: RideModel; onPurple: boolean; compact?: boolean }) {
  const { t } = useCopy();
  const c = useColors();
  const { setWalkAndSave } = useRider();
  if (model.walkMeters <= 0 || model.busy || !model.walkSafe || !model.route.available || model.calculatingRoute || sx(model.state).freeRide) return null;
  const on = model.state.walkAndSave;
  return (
    <Button
      testID="walk-save-toggle"
      compact
      variant={onPurple ? 'onPurple' : 'outline'}
      accessibilityLabel={on ? t('walkUndo') : `${t('walkSave')} ${jod(totalOf(model.walkQuote))}`}
      onPress={() => setWalkAndSave(!on)}
      style={[styles.walkBtn, compact && { minHeight: 44 }]}
      label={
        <View style={styles.walkInner}>
          <View style={styles.walkTop}>
            <Footprints size={14} color={onPurple ? c.white : c.purple} />
            <Text style={[styles.walkLabel, { color: onPurple ? c.white : c.slate }]} numberOfLines={1}>{on ? t('walkUndo') : t('walkSave')}</Text>
          </View>
          {!on ? <Num style={[styles.walkFare, { color: onPurple ? c.onPurpleMuted : c.mutedForeground }]}>{`${jod(totalOf(model.walkQuote))} · ${Math.round(model.walkMeters)} m`}</Num> : null}
        </View>
      }
    />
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
      disabled={!model.canFreeRide}
      onPress={() => { tapFeedback(); onFree(); }}
      style={({ pressed }) => [styles.freeLink, { backgroundColor: pressed ? 'rgba(255,255,255,0.24)' : 'rgba(255,255,255,0.14)' }]}
    >
      <Navigation size={13} color={c.white} />
      <Text style={[styles.freeText, { color: c.white }]} numberOfLines={1}>{t('rideFree')}</Text>
    </Pressable>
  );
}

export function NoSafeCard({ model, onFree }: { model: RideModel; onFree?: () => void }) {
  const c = useColors();
  const { t, ar, align } = useCopy();
  return (
    <View {...dirProps(ar)} style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]} testID="instant-card">
      <View style={styles.row}>
        <View style={[styles.iconBubble, { backgroundColor: c.dangerSoft }]}><TriangleAlert size={18} color={c.danger} /></View>
        <View style={styles.flex}>
          <Text testID="no-safe-scooter" style={[styles.title, { color: c.slate, textAlign: align }]}>{model.calculatingRoute ? t('calculatingRoute') : !model.route.available ? t('routeUnavailable') : t('noRide')}</Text>
          <Text style={[styles.sub, { color: c.mutedForeground, textAlign: align }]}>{model.route.available ? t('noRideCopy') : t('chooseAnotherPlace')}</Text>
        </View>
      </View>
      <View style={styles.row}>
        {model.canFreeRide && onFree ? <Button testID="ride-freely" label={t('rideFree')} onPress={onFree} style={styles.flex} /> : null}
        <WalkAction model={model} onPurple={false} />
      </View>
    </View>
  );
}

function UnitStats({ model, onPurple, compact = false }: { model: RideModel; onPurple: boolean; compact?: boolean }) {
  const c = useColors();
  const { t } = useCopy();
  const fg = onPurple ? c.white : c.purple;
  const bg = onPurple ? 'rgba(255,255,255,0.14)' : c.purpleSoft;
  return (
    <View style={styles.chips}>
      <View style={[styles.chip, { backgroundColor: bg }]} accessibilityLabel={`${Math.round(model.best?.arrivalPercent ?? 0)}% ${t('arrivalBattery')}`}>
        <BatteryMedium size={15} color={fg} />
        <Num testID="arrival-battery" style={[styles.chipVal, { color: fg }]}>{`${Math.round(model.best?.arrivalPercent ?? 0)}%`}</Num>
      </View>
      {!compact ? <View style={[styles.chip, { backgroundColor: bg }]}>
        <Clock3 size={14} color={fg} />
        <Text numberOfLines={1} style={[styles.chipVal, { color: fg }]}>{t('arrivesIn')}</Text>
      </View> : null}
    </View>
  );
}

export function InstantCard({ model, openPassport, onRequest, onFree }: IdleProps) {
  const c = useColors();
  const { t, ar, align } = useCopy();
  const { best, ride } = model;

  if (!best && ride.status !== 'assigned') return <NoSafeCard model={model} onFree={onFree} />;

  const unit = best?.scooter ?? currentFleet(model.state).find((s) => s.id === ride.scooterId) ?? null;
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
            <Text numberOfLines={1} style={[styles.title, { color: c.white, textAlign: align }]}>{ride.status === 'assigned' ? t('assigned') : unit?.name}</Text>
            <Text style={[styles.sub, { color: c.onPurpleMuted, textAlign: align }]}>{t('unit')} <Num>{unit?.id ?? ''}</Num></Text>
          </View>
          <ChevronRight size={16} color={c.onPurpleMuted} style={ar ? { transform: [{ scaleX: -1 }] } : undefined} />
        </Pressable>
        <FreeLink model={model} onFree={onFree} />
      </View>
      <View style={styles.rowBetween}>
        <FareBlock model={model} onPurple />
        <UnitStats model={model} onPurple />
      </View>
      <FareComparison comparison={model.comparison} onPurple />
      {ride.recovered && ride.status === 'assigned' ? <Text style={[styles.sub, { color: c.white }]} numberOfLines={1}>{t('detourReady')}</Text> : null}
      {ride.status === 'rejected' ? <Text style={[styles.sub, { color: c.white, textAlign: align }]} numberOfLines={2}>{t('rejected')}</Text> : null}
      <View style={styles.row}>
        <PrimaryAction model={model} notify={() => undefined} onIdle={() => best && onRequest(best.scooter.id)} />
        <WalkAction model={model} onPurple />
      </View>
    </View>
  );
}

export function RoutePanel({ model, notify, reducedMotion, onRequest, onFree }: IdleProps & { reducedMotion?: boolean }) {
  const c = useColors();
  const compact = useWindowDimensions().height < 780;
  const { t, ar, align } = useCopy();
  const { setRoute, reserveRoute } = useRider();
  const [when, setWhen] = useState<'now' | 'schedule'>('now');
  const [picker, setPicker] = useState(false);
  const { activeBooking } = model;
  const options = useMemo(() => routeOptions(model.state), [model.state]);
  const connected = options.filter((o) => o.available);
  const selected = options.find((o) => o.id === model.state.routeId) ?? null;
  const selectedSafe = !!selected && selected.available && selected.safe;
  const total = totalOf(model.quote);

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

  return (
    <View {...dirProps(ar)} style={[styles.card, compact && styles.compactCard, { backgroundColor: c.purple, borderColor: c.purple }]} testID="route-card">
      <View style={styles.optRow} accessibilityRole="radiogroup">
        {connected.map((o) => {
          const active = o.id === model.state.routeId;
          const blocked = model.busy || !o.safe;
          return (
            <Pressable
              key={o.id}
              accessibilityRole="radio"
              accessibilityState={{ selected: active, disabled: blocked }}
              testID={`route-${o.id.toLowerCase()}`}
              disabled={blocked}
              onPress={() => { tapFeedback(); setRoute(o.id as RouteId); }}
                style={[styles.opt, compact && { paddingVertical: 5 }, { backgroundColor: active ? c.white : 'rgba(255,255,255,0.12)', borderColor: active ? c.white : 'rgba(255,255,255,0.28)', opacity: !o.safe ? 0.6 : 1 }]}
            >
              <View style={styles.optHead}>
                <Num style={[styles.optName, { color: active ? c.purple : c.white }]}>{`Route ${o.id}`}</Num>
                <Num testID={`route-${o.id.toLowerCase()}-fare`} style={[styles.optFare, { color: active ? c.slate : c.white }]}>{jod(totalOf(o.quote))}</Num>
              </View>
              <View style={styles.optHead}>
                <Num testID={`route-${o.id.toLowerCase()}-meta`} style={[styles.optMeta, { color: active ? c.slateSoft : c.onPurpleMuted }]}>{`${o.displayMinutes} min · ${o.displayDistance} km`}</Num>
              </View>
              <View style={styles.badges}>
                {!o.safe ? <Badge on={active} danger label={t('notSafe')} /> : null}
                {o.safe && connected.length > 1 && o.faster && !o.equalTime ? <Badge on={active} label={t('faster')} testID={`badge-faster-${o.id}`} /> : null}
                {o.safe && connected.length > 1 && o.cheaper && !o.equalFare ? <Badge on={active} label={t('cheaper')} testID={`badge-cheaper-${o.id}`} /> : null}
                {o.safe && connected.length > 1 && compact && o.equalTime && o.equalFare ? <Badge on={active} muted compact label={`${t('sameTime')} · ${t('sameFare')}`} /> : <>
                  {o.safe && connected.length > 1 && o.equalTime ? <Badge on={active} muted label={t('sameTime')} /> : null}
                  {o.safe && connected.length > 1 && o.equalFare ? <Badge on={active} muted label={t('sameFare')} /> : null}
                </>}
              </View>
            </Pressable>
          );
        })}
      </View>
      <Text numberOfLines={1} style={[styles.simLabel, { color: c.onPurpleMuted, textAlign: align }]}>
        {model.ride.recovered && model.ride.status === 'assigned' ? t('detourReady') : t('simRoute')}{connected.length < 2 && options.length ? ` · ${t('altUnavailable')}` : ''}
      </Text>
      <View style={styles.rowBetween}>
        <Segmented
          options={[{ key: 'now', label: t('now') }, { key: 'schedule', label: t('schedule') }]}
          value={when}
          onChange={(v) => { setWhen(v as 'now' | 'schedule'); if (v === 'schedule') setPicker(true); }}
          disabled={model.busy}
          testPrefix="when"
        />
        {model.best && selectedSafe ? <UnitStats model={model} onPurple compact={compact} /> : null}
      </View>
      {(!model.best || !selectedSafe) && !model.calculatingRoute && !model.busy ? <Text testID="no-safe-scooter" style={[styles.sub, { color: c.white, textAlign: align }]} numberOfLines={2}>{`${t('noRide')} ${t('noRideCopy')}`}</Text> : null}
      {model.ride.status === 'rejected' ? <Text style={[styles.sub, { color: c.white, textAlign: align }]} numberOfLines={2}>{t('rejected')}</Text> : null}
      <View style={styles.rowBetween}>
        <FareBlock model={model} onPurple />
        <FreeLink model={model} onFree={onFree} />
      </View>
      <FareComparison comparison={model.comparison} onPurple />
      <View style={styles.row}>
        {when === 'schedule' && !model.busy && !sx(model.state).freeRide ? (
          <Button testID="reserve-route" label={t('chooseTime')} icon={<CalendarClock size={16} color="#FFFFFF" />} disabled={!model.canTransact || !model.best || !selectedSafe} onPress={() => setPicker(true)} style={styles.flex} />
        ) : (
          <PrimaryAction model={model} notify={notify} compact={compact} onIdle={() => model.best && selectedSafe && onRequest(model.best.scooter.id)} />
        )}
        <WalkAction model={model} onPurple compact={compact} />
      </View>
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
          fareJod: total,
          quote: model.quote,
        }}
      />
    </View>
  );
}

function Badge({ label, on, muted, danger, testID, compact }: { label: string; on: boolean; muted?: boolean; danger?: boolean; testID?: string; compact?: boolean }) {
  const c = useColors();
  const bg = danger ? c.danger : muted ? (on ? c.secondary : 'rgba(255,255,255,0.16)') : c.magenta;
  const fg = muted ? (on ? c.slateSoft : c.white) : c.white;
  return <Text testID={testID} numberOfLines={1} style={[styles.badge, compact && { fontSize: 10, paddingHorizontal: 3 }, { backgroundColor: bg, color: fg }]}>{label}</Text>;
}

function Segmented({ options, value, onChange, disabled, testPrefix }: { options: { key: string; label: string }[]; value: string; onChange: (k: string) => void; disabled?: boolean; testPrefix: string }) {
  const c = useColors();
  return (
    <View style={[styles.segment, { backgroundColor: 'rgba(255,255,255,0.14)' }]} accessibilityRole="tablist">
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
            style={[styles.segmentBtn, active && { backgroundColor: c.white }, disabled && !active && { opacity: 0.5 }]}
          >
            <Text style={[styles.segmentText, { color: active ? c.purple : c.white }]} numberOfLines={1}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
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
  card: { borderRadius: 24, borderWidth: 1, padding: 12, gap: 9 },
  compactCard: { padding: 8, gap: 4 },
  bookingWrap: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  unit: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconBubble: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 16, fontWeight: '700', letterSpacing: -0.2 },
  sub: { fontSize: 12.5, lineHeight: 17 },
  chips: { flexDirection: 'row', gap: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 11, paddingHorizontal: 9, minHeight: 32 },
  chipVal: { fontSize: 13, fontWeight: '700' },
  fareRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  fare: { fontSize: 24, fontWeight: '800', letterSpacing: -0.6 },
  tag: { fontSize: 11, fontWeight: '800', borderRadius: 6, overflow: 'hidden', paddingHorizontal: 5, paddingVertical: 1 },
  feeHint: { fontSize: 12, fontWeight: '700', flexShrink: 1 },
  walkBtn: { minWidth: 112, maxWidth: 136, minHeight: 50, paddingHorizontal: 10 },
  walkInner: { alignItems: 'center' },
  walkTop: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  walkLabel: { fontSize: 13.5, fontWeight: '700' },
  walkFare: { fontSize: 11.5, marginTop: 1 },
  freeLink: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 36, borderRadius: 12, paddingHorizontal: 10 },
  freeText: { fontSize: 13, fontWeight: '700' },
  segment: { flexDirection: 'row', borderRadius: 12, padding: 3, minWidth: 150, flexGrow: 1, maxWidth: 210 },
  segmentBtn: { flex: 1, minHeight: 34, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 },
  segmentText: { fontSize: 13, fontWeight: '700', textAlign: 'center', flexShrink: 1 },
  track: { height: 7, borderRadius: 4, overflow: 'hidden' },
  trackFill: { height: 7, borderRadius: 4 },
  liveRow: { flexDirection: 'row', borderRadius: 14, paddingVertical: 7, paddingHorizontal: 6 },
  live: { flex: 1, alignItems: 'center', gap: 1 },
  liveLabel: { fontSize: 11.5, fontWeight: '600' },
  liveVal: { fontSize: 14, fontWeight: '800' },
  iconAction: { width: 46, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.28)', backgroundColor: 'rgba(255,255,255,0.14)' },
  feedbackRow: { gap: 6 },
  optRow: { flexDirection: 'row', gap: 8 },
  opt: { flex: 1, borderRadius: 16, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 8, gap: 2 },
  optHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 6 },
  optName: { fontSize: 13, fontWeight: '800' },
  optFare: { fontSize: 15, fontWeight: '800' },
  optMeta: { fontSize: 12, fontWeight: '600' },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, minHeight: 18 },
  badge: { fontSize: 11, fontWeight: '800', borderRadius: 6, overflow: 'hidden', paddingHorizontal: 6, paddingVertical: 1 },
  simLabel: { fontSize: 11.5, fontWeight: '600', marginTop: -3 },
});
