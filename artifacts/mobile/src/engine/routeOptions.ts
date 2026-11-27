import { SCOOTERS, assessScooter, type RouteId } from './physics';
import { calculateFare, type FareQuote } from './pricing';
import type { ResolvedJourney } from './journey';
import { hasActivePass, plannedRoute, type RiderState } from '../state/RiderContext';
export { bookingCandidates } from '../state/RiderContext';

export interface RouteOption {
  id: RouteId;
  route: ResolvedJourney;
  quote: FareQuote;
  displayMinutes: string;
  displayDistance: string;
  available: boolean;
  safe: boolean;
  faster: boolean;
  cheaper: boolean;
  equalTime: boolean;
  equalFare: boolean;
}

/** Compare the rounded values riders actually see, never hidden precision. */
export function compareRouteValues<T extends { available: boolean; displayMinutes: string; quote: { fareJod: number } }>(values: T[]) {
  const connected = values.filter((option) => option.available);
  const times = connected.map((option) => Number(option.displayMinutes));
  const fares = connected.map((option) => option.quote.fareJod);
  const comparable = connected.length > 1;
  const equalTime = comparable && new Set(times).size === 1;
  const equalFare = comparable && new Set(fares).size === 1;
  return values.map((option) => ({
    ...option,
    faster: option.available && comparable && !equalTime && Number(option.displayMinutes) === Math.min(...times),
    cheaper: option.available && comparable && !equalFare && option.quote.fareJod === Math.min(...fares),
    equalTime: option.available && equalTime,
    equalFare: option.available && equalFare,
  }));
}

export function routeOptions(state: RiderState): RouteOption[] {
  const candidates = SCOOTERS.filter((scooter) => !state.brokenScooterIds.includes(scooter.id) &&
    !state.bookings.some((booking) => booking.status === 'booked' && booking.reservedScooterId === scooter.id));
  return compareRouteValues((['A', 'B'] as RouteId[]).map((id) => {
    const route = plannedRoute(state, id);
    const quote = calculateFare(route.distanceKm, hasActivePass(state), state.walkAndSave);
    return {
      id, route, quote, available: route.available,
      safe: route.available && candidates.some((scooter) => assessScooter(scooter, route, state.riderWeightKg, state.weather).eligible),
      displayMinutes: quote.minutes.toFixed(1), displayDistance: route.distanceKm.toFixed(2),
    };
  }));
}
