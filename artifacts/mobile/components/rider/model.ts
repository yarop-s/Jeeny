import { useEffect, useMemo, useState } from 'react';
import { SCOOTERS, assessScooter, calculateWalkMeters, ROUTES } from '@/src/engine/physics';
import { bookingCandidates, fareQuote, hasActivePass, plannedRoute, useRider } from '@/src/state/RiderContext';
import type { FareQuote } from '@/src/engine/pricing';
import type { ResolvedJourney } from '@/src/engine/journey';

/** Shared rider-screen derivations so every card shows the same numbers. */
export function useRideModel() {
  const { state, hydrated, storageError } = useRider();
  const ride = state.ride;
  const routeKey = `${state.originId}:${state.destinationId}:${state.routeId}:${state.walkAndSave}:${state.weather}:${ride.journey?.route?.id ?? ''}:${ride.request?.id ?? ''}:${ride.recovered}`;
  const [resolved, setResolved] = useState<{ key: string; route: ResolvedJourney } | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => setResolved({ key: routeKey, route: plannedRoute(state) }), 20);
    return () => clearTimeout(timer);
  }, [routeKey]);
  const calculatingRoute = resolved?.key !== routeKey;
  const route: ResolvedJourney = !calculatingRoute && resolved ? resolved.route : {
    ...ROUTES[state.routeId], available: false, geometry: [], walkingGeometry: [], distanceKm: 0,
  };
  const passActive = hasActivePass(state);
  const reservedIds = state.bookings.filter((b) => b.status === 'booked').map((b) => b.reservedScooterId);
  const available = SCOOTERS.filter((s) => !state.brokenScooterIds.includes(s.id) && !reservedIds.includes(s.id));
  const assessments = available.map((s) => assessScooter(s, route, state.riderWeightKg, state.weather));
  const best = assessments.filter((a) => a.eligible).sort((a, b) => b.scooter.motorW - a.scooter.motorW)[0] ?? null;

  const pending = ['requested', 'evaluating', 'assigned', 'active'].includes(ride.status);
  const liveQuote: FareQuote = fareQuote(state);
  const quote: FareQuote = pending && ride.request?.pricing ? ride.request.pricing : liveQuote;
  const fare = pending ? (ride.request?.pricing?.fareJod ?? ride.fareJod) : liveQuote.fareJod;
  const walkQuote = fareQuote({ ...state, walkAndSave: true });
  const walkMeters = calculateWalkMeters(plannedRoute(state, state.routeId, false), state.weather === 'wet' ? 5 : 6);
  const walkSafe = available.some((s) => assessScooter(s, plannedRoute(state, state.routeId, true), state.riderWeightKg, state.weather).eligible);
  const busy = ['requested', 'evaluating', 'assigned', 'active'].includes(ride.status);
  const canTransact = hydrated && !storageError && !calculatingRoute && route.available;
  const activeBooking = state.bookings.find((b) => b.status === 'booked') ?? null;
  const bookingScooter = activeBooking
    ? bookingCandidates(state, activeBooking).find((scooter) => scooter.id === activeBooking.reservedScooterId) ?? null
    : null;

  const lastUsedId = useMemo(() => {
    const t = state.trips.find((trip) => trip.feedback !== 'broken' && !state.brokenScooterIds.includes(trip.scooterId));
    return t?.scooterId ?? null;
  }, [state.trips, state.brokenScooterIds]);

  const mapScooters = SCOOTERS
    .filter((s) => !state.brokenScooterIds.includes(s.id) && (!reservedIds.includes(s.id) || s.id === ride.scooterId))
    .map((s) => {
      const saved = state.scooterPositions?.[s.id];
      return {
        id: s.id,
        latitude: saved?.latitude ?? s.latitude,
        longitude: saved?.longitude ?? s.longitude,
        lastUsed: s.id === lastUsedId,
      };
    });

  return {
    state, ride, route, passActive, assessments, best, quote, fare, walkQuote, walkMeters, walkSafe,
    busy, canTransact, activeBooking, bookingScooter, mapScooters, lastUsedId, calculatingRoute,
  };
}

export type RideModel = ReturnType<typeof useRideModel>;
