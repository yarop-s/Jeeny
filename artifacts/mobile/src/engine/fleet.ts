import { SCOOTERS, type ScooterProfile } from './physics';
import { campusStreetPath, geometryMetres, metres, CAMPUS_STREETS } from './campusStreets';
import type { MapCoordinate, ScooterPosition } from './journey';

/** Maximum supported-street walking distance, not dispatch coverage. */
export const PICKUP_LIMIT_M = 500;
export interface FleetState {
  scooterPositions: Record<string, ScooterPosition>;
  fleetOverrides?: Record<string, Partial<Omit<ScooterProfile, 'id'>>>;
  brokenScooterIds: string[];
  bookings: { id: string; status: string; reservedScooterId: string }[];
  ride: { status: string; scooterId: string | null };
}
export function currentFleet(state: Pick<FleetState, 'scooterPositions' | 'fleetOverrides'>): ScooterProfile[] {
  return SCOOTERS.map((seed) => ({
    ...seed, ...state.fleetOverrides?.[seed.id], id: seed.id,
    latitude: state.scooterPositions[seed.id]?.latitude ?? state.fleetOverrides?.[seed.id]?.latitude ?? seed.latitude,
    longitude: state.scooterPositions[seed.id]?.longitude ?? state.fleetOverrides?.[seed.id]?.longitude ?? seed.longitude,
  }));
}
export function fleetStatus(state: FleetState, id: string, bookingId?: string, allowOwnRide = false) {
  if (state.brokenScooterIds.includes(id)) return 'grounded';
  if (state.bookings.some((b) => b.id !== bookingId && b.status === 'booked' && b.reservedScooterId === id)) return 'reserved';
  if (!allowOwnRide && ['requested', 'evaluating', 'assigned', 'active'].includes(state.ride.status) && state.ride.scooterId === id) return 'in-use';
  return 'available';
}
export function pickupDistance(origin: MapCoordinate, scooter: MapCoordinate) {
  // The routing helper intentionally returns null for a zero-length journey.
  // Only exact supported nodes qualify here; do not invent off-network access.
  if (metres(origin, scooter) < 0.01 && CAMPUS_STREETS.some((road) =>
    road[3].some(([latitude, longitude]) => metres(scooter, { latitude, longitude }) < 0.01))) return 0;
  const path = campusStreetPath(origin, scooter);
  return path ? metres(origin, path[0]) + geometryMetres(path) + metres(path[path.length - 1], scooter) : Infinity;
}
/** Preferred first only if usable; all others nearest first, stable identity tie-break. */
export function nearbyFleet(state: FleetState, origin: MapCoordinate, preferred?: string, bookingId?: string, allowOwnRide = false) {
  return currentFleet(state)
    .filter((s) => fleetStatus(state, s.id, bookingId, allowOwnRide) === 'available')
    .map((scooter) => ({ scooter, distance: pickupDistance(origin, scooter) }))
    .filter(({ distance }) => distance <= PICKUP_LIMIT_M)
    .sort((a, b) => Number(b.scooter.id === preferred) - Number(a.scooter.id === preferred) ||
      a.distance - b.distance || a.scooter.id.localeCompare(b.scooter.id))
    .map(({ scooter }) => scooter);
}
