import { campusPlace, journeyRoute, type MapCoordinate, type ScooterPosition } from './journey';
import { campusStreetPath, metres } from './campusStreets';
import { currentFleet, type FleetState } from './fleet';

/** Editable prototype assumptions, NOT official locations, policy, GPS or reservations. */
export const PARKING_DEMO = { nearlyFullRatio: 0.8, nearbyMetres: 1000, occupancyPenaltyMetres: 300, walkingMetresPerMinute: 75 };
export type ParkingZoneId = 'parking-A' | 'parking-B' | 'parking-C';
export interface ParkingZone {
  id: ParkingZoneId;
  label: 'A' | 'B' | 'C';
  accessPoint: MapCoordinate;
  polygon: MapCoordinate[];
  capacity: number;
  /** Anonymous simulated scooters, excluding all individually identified units. */
  backgroundCount: number;
}
function zone(label: ParkingZone['label'], accessPoint: MapCoordinate, capacity: number, backgroundCount: number): ParkingZone {
  const lat = 0.00020; const lon = 0.00024;
  return { id: `parking-${label}`, label, accessPoint, capacity, backgroundCount,
    polygon: [[-1, -1], [-1, 1], [1, 1], [1, -1]].map(([y, x]) => ({
      latitude: accessPoint.latitude + y * lat, longitude: accessPoint.longitude + x * lon,
    })) };
}
const demoPath = journeyRoute('A', 'ASU', 'SHAFA').geometry;
export const PARKING_ZONES: ParkingZone[] = [
  zone('A', campusPlace('ASU'), 6, 2),
  zone('B', campusPlace('SHAFA'), 5, 3),
  zone('C', demoPath[Math.floor(demoPath.length / 2)], 4, 4),
];
/** Boundary-inclusive polygon containment; selecting a zone is not endpoint evidence. */
export function insideZone(point: MapCoordinate, zone: ParkingZone): boolean {
  let inside = false;
  const p = zone.polygon;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const a = p[j]; const b = p[i];
    const cross = (point.longitude - a.longitude) * (b.latitude - a.latitude) - (point.latitude - a.latitude) * (b.longitude - a.longitude);
    if (Math.abs(cross) < 1e-14 && point.longitude >= Math.min(a.longitude, b.longitude) && point.longitude <= Math.max(a.longitude, b.longitude) &&
      point.latitude >= Math.min(a.latitude, b.latitude) && point.latitude <= Math.max(a.latitude, b.latitude)) return true;
    if ((b.latitude > point.latitude) !== (a.latitude > point.latitude) &&
      point.longitude < (a.longitude - b.longitude) * (point.latitude - b.latitude) / (a.latitude - b.latitude) + b.longitude) inside = !inside;
  }
  return inside;
}
export function parkingStatus(count: number, capacity: number) {
  return count >= capacity ? 'full' : count / capacity >= PARKING_DEMO.nearlyFullRatio ? 'nearly-full' : 'available';
}
export interface ParkingInventory {
  fleetOverrides?: FleetState['fleetOverrides'];
  scooterPositions: Record<string, ScooterPosition>;
  ride: { status: string; scooterId: string | null };
}
/** Occupancy is derived, never incremented: departures and duplicate arrivals cannot double count. */
export function parkingInventory(state: ParkingInventory, zones = PARKING_ZONES) {
  return zones.map((zone) => {
    const count = zone.backgroundCount + currentFleet(state).filter((s) => {
      const position = state.scooterPositions[s.id];
      return !(state.ride.status === 'active' && state.ride.scooterId === s.id) &&
        position?.parkingZoneId !== null &&
        (!position?.parkingZoneId || position.parkingZoneId === zone.id) &&
        insideZone(position ?? s, zone);
    }).length;
    return { ...zone, count, status: parkingStatus(count, zone.capacity) };
  });
}
export function parkingOptions(state: ParkingInventory, destination: MapCoordinate, zones = PARKING_ZONES) {
  return parkingInventory(state, zones).map((zone) => {
    const distanceM = metres(destination, zone.accessPoint);
    const reachable = distanceM < 0.1 || !!campusStreetPath(destination, zone.accessPoint);
    return { ...zone, distanceM, reachable,
      usable: reachable && distanceM <= PARKING_DEMO.nearbyMetres && zone.count < zone.capacity,
      score: distanceM + PARKING_DEMO.occupancyPenaltyMetres * zone.count / zone.capacity };
  }).sort((a, b) => a.score - b.score || a.distanceM - b.distanceM || a.id.localeCompare(b.id));
}
export function nearestParkingAlternative(state: ParkingInventory, destination: MapCoordinate) {
  return parkingOptions(state, destination).filter((z) => z.usable)
    .sort((a, b) => a.distanceM - b.distanceM || a.id.localeCompare(b.id))[0] ?? null;
}
