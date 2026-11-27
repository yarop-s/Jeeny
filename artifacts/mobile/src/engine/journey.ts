import { ROUTES, calculateWalkMeters, type RouteId, type TerrainRoute } from './physics';
import { campusStreetPath, geometryMetres, metres, snapToStreet } from './campusStreets';

export type PlaceId = 'ASU' | 'SHAFA' | 'ENGINEERING' | 'LIBRARY' | 'SPORTS' | 'CUSTOM';
export type DistanceScenario = 'route' | 2 | 3;
export interface MapCoordinate { latitude: number; longitude: number }
export interface CampusPlace extends MapCoordinate {
  id: PlaceId;
  name: string;
  nameAr: string;
}
export interface JourneySnapshot {
  originId: PlaceId;
  destinationId: PlaceId;
  distanceScenario: DistanceScenario;
  distanceKm: number;
  route?: ResolvedJourney;
  originPoint?: MapCoordinate;
  destinationPoint?: MapCoordinate;
}
export interface ResolvedJourney extends TerrainRoute {
  available: boolean;
  geometry: MapCoordinate[];
  walkingGeometry: MapCoordinate[];
}
export interface ScooterPosition extends MapCoordinate {
  placeId: PlaceId;
  updatedAt: number;
}

/** Demo station coordinates, not official station inventory or live vehicle GPS. */
export const CAMPUS_PLACES: CampusPlace[] = ([
  { id: 'ASU', name: 'ASU Main Gate', nameAr: 'بوابة الجامعة الرئيسية', latitude: 32.0425, longitude: 35.9000 },
  { id: 'SHAFA', name: 'Shafa Badran', nameAr: 'شفا بدران', latitude: 32.0463, longitude: 35.9082 },
  { id: 'ENGINEERING', name: 'Engineering Gate', nameAr: 'بوابة الهندسة', latitude: 32.0407, longitude: 35.8978 },
  { id: 'LIBRARY', name: 'Campus Library', nameAr: 'مكتبة الجامعة', latitude: 32.0398, longitude: 35.9026 },
  { id: 'SPORTS', name: 'Sports Centre', nameAr: 'المركز الرياضي', latitude: 32.0447, longitude: 35.8962 },
] as CampusPlace[]).map((place) => ({ ...place, ...snapToStreet(place) }));
export const DESTINATION_CHOICES: PlaceId[] = ['SHAFA', 'ASU', 'ENGINEERING'];
export const MAP_CENTER = { latitude: 32.0435, longitude: 35.9012 };
export function campusPlace(id: PlaceId) {
  return CAMPUS_PLACES.find((place) => place.id === id) ?? CAMPUS_PLACES[0];
}
export function placeIdAt(point: MapCoordinate): PlaceId {
  return CAMPUS_PLACES.find((station) => metres(station, point) < 1)?.id ?? 'CUSTOM';
}
export function isPlaceId(value: unknown): value is PlaceId {
  return value === 'CUSTOM' || CAMPUS_PLACES.some((place) => place.id === value);
}
const DEMO_ELEVATION_M: Record<PlaceId, number> = { ASU: 0, SHAFA: 32, ENGINEERING: -8, LIBRARY: -3, SPORTS: 12, CUSTOM: 0 };
export function isDownhill(origin: PlaceId, destination: PlaceId) {
  return DEMO_ELEVATION_M[destination] < DEMO_ELEVATION_M[origin];
}
const routeCache = new Map<string, ResolvedJourney>();
export function journeyRoute(
  routeId: RouteId,
  originId: PlaceId,
  destinationId: PlaceId,
  originPoint?: MapCoordinate,
  destinationPoint?: MapCoordinate,
): ResolvedJourney {
  const key = `${routeId}:${originId}:${destinationId}:${originPoint?.latitude}:${originPoint?.longitude}:${destinationPoint?.latitude}:${destinationPoint?.longitude}`;
  const cached = routeCache.get(key);
  if (cached) return cached;
  const baseline = ROUTES[routeId];
  const sameBenchmark = (originId === 'ASU' && destinationId === 'SHAFA') ||
    (originId === 'SHAFA' && destinationId === 'ASU');
  const downhill = isDownhill(originId, destinationId);
  const missingCustomPoint = (originId === 'CUSTOM' && !originPoint) || (destinationId === 'CUSTOM' && !destinationPoint);
  const geometry = missingCustomPoint ? [] : campusStreetPath(originPoint ?? campusPlace(originId), destinationPoint ?? campusPlace(destinationId), routeId === 'B') ?? [];
  const result: ResolvedJourney = {
    ...baseline,
    name: `${campusPlace(originId).name} → ${campusPlace(destinationId).name}`,
    available: geometry.length > 1,
    geometry,
    walkingGeometry: [],
    distanceKm: geometryMetres(geometry) / 1000,
    elevationGainM: downhill ? 0 : sameBenchmark ? baseline.elevationGainM : Math.max(0, DEMO_ELEVATION_M[destinationId] - DEMO_ELEVATION_M[originId]),
    gradePct: downhill ? 0 : sameBenchmark ? baseline.gradePct : 5,
    profileNote: 'Cached street distance · modeled terrain',
  };
  if (routeCache.size > 120) routeCache.clear();
  routeCache.set(key, result);
  return result;
}

export function endpoint(state: { originId: PlaceId; destinationId: PlaceId; originPoint?: MapCoordinate; destinationPoint?: MapCoordinate }, which: 'pickup' | 'destination'): MapCoordinate {
  return which === 'pickup' ? state.originPoint ?? campusPlace(state.originId) : state.destinationPoint ?? campusPlace(state.destinationId);
}

export function supportedPoint(point: MapCoordinate): MapCoordinate | null {
  if (!Number.isFinite(point.latitude) || !Number.isFinite(point.longitude) ||
      Math.abs(point.latitude) > 85 || Math.abs(point.longitude) > 180) return null;
  const snapped = snapToStreet(point);
  // snapToStreet returns the original point outside coverage; require an actual connected path.
  return metres(point, snapped) <= 150 && CAMPUS_PLACES.some((p) => (campusStreetPath(snapped, p)?.length ?? 0) > 1) ? snapped : null;
}

/** Exact geodesic prefix and interpolated point, shared by movement and stop receipts. */
export function geometryPrefix(points: MapCoordinate[], fraction: number): MapCoordinate[] {
  if (!points.length) return [];
  const target = geometryMetres(points) * Math.max(0, Math.min(1, fraction));
  const prefix = [points[0]];
  let covered = 0;
  for (let i = 1; i < points.length; i++) {
    const length = metres(points[i - 1], points[i]);
    if (covered + length >= target && length > 0) {
      const t = (target - covered) / length;
      prefix.push({ latitude: points[i - 1].latitude + (points[i].latitude - points[i - 1].latitude) * t,
        longitude: points[i - 1].longitude + (points[i].longitude - points[i - 1].longitude) * t });
      return prefix;
    }
    covered += length;
    prefix.push(points[i]);
  }
  return prefix;
}

const freeCache = new Map<string, ResolvedJourney>();
export function freeJourney(origin: MapCoordinate): ResolvedJourney {
  const key = `${origin.latitude}:${origin.longitude}`;
  const cached = freeCache.get(key);
  if (cached) return cached;
  const available = CAMPUS_PLACES.map((p) => campusStreetPath(origin, p)).filter((p): p is MapCoordinate[] => !!p && p.length > 1);
  const outbound = available.sort((a, b) => geometryMetres(b) - geometryMetres(a))[0] ?? [];
  const geometry = [...outbound, ...outbound.slice(0, -1).reverse()];
  const result: ResolvedJourney = { ...ROUTES.B, id: 'A', name: 'Simulated free ride', geometry, walkingGeometry: [],
    available: geometry.length > 1, distanceKm: geometryMetres(geometry) / 1000,
    gradePct: 5, elevationGainM: 32, profileNote: 'Supported cached-street simulation · modeled terrain' };
  if (freeCache.size > 60) freeCache.clear();
  freeCache.set(key, result);
  return result;
}

/** Walk the modeled steep prefix; price and assess only the remaining geometry. */
export function walkingJourney(route: ResolvedJourney, gradeCap: number): ResolvedJourney {
  let remaining = calculateWalkMeters(route, gradeCap);
  if (!route.available || remaining <= 0) return route;
  const walked: MapCoordinate[] = [route.geometry[0]];
  for (let i = 1; i < route.geometry.length; i++) {
    const a = route.geometry[i - 1];
    const b = route.geometry[i];
    const length = metres(a, b);
    if (remaining < length) {
      const fraction = remaining / length;
      const split = { latitude: a.latitude + (b.latitude - a.latitude) * fraction, longitude: a.longitude + (b.longitude - a.longitude) * fraction };
      const geometry = [split, ...route.geometry.slice(i)];
      return { ...route, geometry, walkingGeometry: [...walked, split], distanceKm: geometryMetres(geometry) / 1000, elevationGainM: 0, gradePct: 0 };
    }
    remaining -= length;
    walked.push(b);
  }
  return { ...route, available: false, geometry: [], walkingGeometry: walked, distanceKm: 0, elevationGainM: 0, gradePct: 0 };
}

export function journeyGeometry(originId: PlaceId, destinationId: PlaceId, routeId: RouteId = 'A'): MapCoordinate[] {
  return journeyRoute(routeId, originId, destinationId).geometry;
}

/** New snapshots freeze the complete measured route; legacy bookings keep their paid benchmark. */
export function snapshotRoute(snapshot: JourneySnapshot, routeId: RouteId): ResolvedJourney {
  if (snapshot.route) return snapshot.route;
  return {
    ...journeyRoute(routeId, snapshot.originId, snapshot.destinationId, snapshot.originPoint, snapshot.destinationPoint),
    distanceKm: snapshot.distanceKm,
    profileNote: 'Legacy prepaid benchmark simulation',
  };
}
