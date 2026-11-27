import { useEffect, useMemo, useState } from 'react';
import { SCOOTERS, assessScooter, calculateWalkMeters, ROUTES } from '@/src/engine/physics';
import { bookingCandidates, fareQuote, freeRideQuote, hasActivePass, plannedRoute, useRider } from '@/src/state/RiderContext';
import { endpoint, freeJourney, geometryPrefix } from '@/src/engine/journey';
import { geometryKey } from '@/src/engine/terrain';
import type { FareQuote } from '@/src/engine/pricing';
import type { ResolvedJourney } from '@/src/engine/journey';

/** Shared rider-screen derivations so every card shows the same numbers. */
export function useRideModel() {
  const { state, hydrated, storageError } = useRider();
  const ride = state.ride;
  const frozenRouteKey = useMemo(() => {
    const route = ride.journey?.route;
    return route ? `${geometryKey(route.geometry)}:${JSON.stringify(route.terrain)}` : '';
  }, [ride.journey?.route]);
  const routeKey = `${state.originId}:${state.destinationId}:${JSON.stringify(state.originPoint)}:${JSON.stringify(state.destinationPoint)}:${state.freeRide}:${state.routeId}:${state.walkAndSave}:${state.weather}:${frozenRouteKey}:${ride.request?.id ?? ''}:${ride.recovered}`;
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
  const freeRoute = freeJourney(endpoint(state, 'pickup'));
  const freeBest = available.map((scooter) => assessScooter(scooter, freeRoute, state.riderWeightKg, state.weather))
    .filter((assessment) => assessment.eligible && (state.originId !== 'CUSTOM' || !!state.originPoint))
    .sort((a, b) => b.scooter.motorW - a.scooter.motorW)[0] ?? null;
  const assessments = available.map((s) => assessScooter(s, route, state.riderWeightKg, state.weather));
  const best = assessments.filter((a) => a.eligible).sort((a, b) => b.scooter.motorW - a.scooter.motorW)[0] ?? null;

  const pending = ['requested', 'evaluating', 'assigned', 'active'].includes(ride.status);
  const liveQuote: FareQuote = fareQuote(state);
  const quote: FareQuote = ride.freeRide && ride.status === 'active' ? freeRideQuote(state) : pending && ride.request?.pricing ? ride.request.pricing : liveQuote;
  const fare = ride.freeRide && ride.status === 'active' ? quote.fareJod : pending ? (ride.request?.pricing?.fareJod ?? ride.fareJod) : liveQuote.fareJod;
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
    freeBest,
    canFreeRide: hydrated && !storageError && !busy && !!freeBest,
    movingScooterPoint: ride.status === 'active' ? geometryPrefix(route.geometry, ride.progress).at(-1) : undefined,
    movingScooterId: ride.status === 'active' ? ride.scooterId : null,
    state, ride, route, passActive, assessments, best, quote, fare, walkQuote, walkMeters, walkSafe,
    busy, canTransact, activeBooking, bookingScooter, mapScooters, lastUsedId, calculatingRoute,
  };
}

export type RideModel = ReturnType<typeof useRideModel>;
