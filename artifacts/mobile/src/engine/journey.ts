import { ROUTES, calculateWalkMeters, type RouteId, type TerrainRoute } from './physics';
import { campusStreetPath, geometryMetres, metres, snapToStreet } from './campusStreets';
import { alignTerrain, joinTerrain, modeledClimb, profileAligned, reverseTerrain, terrainRouteFields, unavailableProfile } from './terrain';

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
  /** Null means a recorded safe/breakdown stop, not occupancy of an approved demo space. */
  parkingZoneId?: 'parking-A' | 'parking-B' | 'parking-C' | null;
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
export function isPlaceId(value: unknown): value is PlaceId {
  return value === 'CUSTOM' || CAMPUS_PLACES.some((place) => place.id === value);
}
export function placeIdAt(point: MapCoordinate): PlaceId {
  return CAMPUS_PLACES.find((place) => metres(place, point) < 1)?.id ?? 'CUSTOM';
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
  const missingCustomPoint = (originId === 'CUSTOM' && !originPoint) || (destinationId === 'CUSTOM' && !destinationPoint);
  const rawGeometry = missingCustomPoint ? [] : campusStreetPath(originPoint ?? campusPlace(originId), destinationPoint ?? campusPlace(destinationId), routeId === 'B') ?? [];
  const canonical = modeledClimb(campusStreetPath(campusPlace('ASU'), campusPlace('SHAFA'), routeId === 'B') ?? [], routeId === 'A' ? 400 : 600, baseline.gradePct);
  const exactDemo = sameBenchmark && (!originPoint || metres(originPoint, campusPlace(originId)) < 0.01) &&
    (!destinationPoint || metres(destinationPoint, campusPlace(destinationId)) < 0.01);
  const aligned = exactDemo ? originId === 'ASU' ? canonical : reverseTerrain(canonical.geometry, canonical.profile)
    : alignTerrain(rawGeometry, canonical.geometry, canonical.profile);
  const { geometry, profile } = aligned;
  const result: ResolvedJourney = {
    ...baseline,
    name: `${campusPlace(originId).name} → ${campusPlace(destinationId).name}`,
    available: geometry.length > 1,
    geometry,
    walkingGeometry: [],
    ...terrainRouteFields(geometry, profile),
  };
  if (routeCache.size > 120) routeCache.clear();
  routeCache.set(key, result);
  return result;
}

export function endpoint(state: { originId: PlaceId; destinationId: PlaceId; originPoint?: MapCoordinate; destinationPoint?: MapCoordinate }, which: 'pickup' | 'destination'): MapCoordinate {
  return which === 'pickup' ? state.originPoint ?? campusPlace(state.originId) : state.destinationPoint ?? campusPlace(state.destinationId);
}

/** Maximum free-point snap to a bundled street node, in metres (editable demo tolerance). */
export const POINT_SNAP_TOLERANCE_M = 150;
export function supportedPoint(point: MapCoordinate): MapCoordinate | null {
  if (!Number.isFinite(point.latitude) || !Number.isFinite(point.longitude) ||
      Math.abs(point.latitude) > 85 || Math.abs(point.longitude) > 180) return null;
  const snapped = snapToStreet(point, POINT_SNAP_TOLERANCE_M);
  // snapToStreet returns the original point outside coverage; require an actual connected path.
  return metres(point, snapped) <= POINT_SNAP_TOLERANCE_M &&
    metres(snapped, snapToStreet(snapped)) < 0.01 &&
    CAMPUS_PLACES.some((p) => (campusStreetPath(snapped, p)?.length ?? 0) > 1) ? snapped : null;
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
  const outbound = metres(origin, campusPlace('ASU')) < 0.01 ? journeyRoute('B', 'ASU', 'SHAFA').geometry
    : campusStreetPath(origin, campusPlace('SHAFA'), true) ?? [];
  const raw = [...outbound, ...outbound.slice(0, -1).reverse()];
  const canonical = journeyRoute('B', 'ASU', 'SHAFA');
  const { geometry, profile } = alignTerrain(raw, canonical.geometry, canonical.terrain);
  const result: ResolvedJourney = { ...ROUTES.B, id: 'A', name: 'Simulated free ride', geometry, walkingGeometry: [],
    available: geometry.length > 1, ...terrainRouteFields(geometry, profile) };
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
      const { geometry, profile } = alignTerrain([split, ...route.geometry.slice(i)], route.geometry, route.terrain);
      return { ...route, geometry, walkingGeometry: [...walked, split], ...terrainRouteFields(geometry, profile) };
    }
    remaining -= length;
    walked.push(b);
  }
  return { ...route, available: false, geometry: [], walkingGeometry: walked, ...terrainRouteFields([], unavailableProfile([])) };
}

export function journeyGeometry(originId: PlaceId, destinationId: PlaceId, routeId: RouteId = 'A'): MapCoordinate[] {
  return journeyRoute(routeId, originId, destinationId).geometry;
}

/** Retain travelled streets and join the alternate at the next shared road node. */
export function recoveryJourney(previous: ResolvedJourney, alternate: ResolvedJourney, progress: number): ResolvedJourney {
  const prefix = geometryPrefix(previous.geometry, progress);
  const current = prefix.at(-1);
  if (current) {
    const j = alternate.geometry.findIndex((p, k) => k > 0 && Math.abs(metres(alternate.geometry[k - 1], current) + metres(current, p) - metres(alternate.geometry[k - 1], p)) < 0.001);
    if (j > 0) {
      const first = alignTerrain(prefix, previous.geometry, previous.terrain);
      const second = alignTerrain([current, ...alternate.geometry.slice(j)], alternate.geometry, alternate.terrain);
      const joined = joinTerrain({ geometry: first.geometry, terrain: first.profile }, { geometry: second.geometry, terrain: second.profile });
      return { ...alternate, geometry: joined.geometry, walkingGeometry: previous.walkingGeometry,
        ...terrainRouteFields(joined.geometry, joined.profile), assessmentStartM: geometryMetres(prefix) };
    }
  }
  for (let i = Math.max(0, prefix.length - 1); i < previous.geometry.length; i++) {
    const j = alternate.geometry.findIndex((p) => metres(p, previous.geometry[i]) < 0.01);
    if (j < 0 || j === alternate.geometry.length - 1) continue;
    const first = alignTerrain([...prefix, ...previous.geometry.slice(prefix.length - 1, i + 1)], previous.geometry, previous.terrain);
    const second = alignTerrain(alternate.geometry.slice(j), alternate.geometry, alternate.terrain);
    const joined = joinTerrain({ geometry: first.geometry, terrain: first.profile }, { geometry: second.geometry, terrain: second.profile });
    return { ...alternate, geometry: joined.geometry, walkingGeometry: previous.walkingGeometry, ...terrainRouteFields(joined.geometry, joined.profile), assessmentStartM: geometryMetres(prefix) };
  }
  return { ...alternate, available: false, terrain: unavailableProfile(alternate.geometry) };
}

/** New snapshots freeze the complete measured route; legacy bookings keep their paid benchmark. */
export function snapshotRoute(snapshot: JourneySnapshot, routeId: RouteId): ResolvedJourney {
  if (snapshot.route) {
    if (profileAligned(snapshot.route.geometry, snapshot.route.terrain)) return snapshot.route;
    const old = snapshot.route;
    const source = journeyRoute(routeId, snapshot.originId, snapshot.destinationId, snapshot.originPoint, snapshot.destinationPoint);
    // Old snapshots may reuse only demonstrably covered edges; never their aggregate elevation.
    const aligned = old.terrain ? { geometry: old.geometry, profile: unavailableProfile(old.geometry) }
      : alignTerrain(old.geometry, source.geometry, source.terrain);
    return { ...old, geometry: aligned.geometry, ...terrainRouteFields(aligned.geometry, aligned.profile) };
  }
  return {
    ...journeyRoute(routeId, snapshot.originId, snapshot.destinationId),
    distanceKm: snapshot.distanceKm,
    profileNote: 'Legacy prepaid benchmark simulation',
  };
}
