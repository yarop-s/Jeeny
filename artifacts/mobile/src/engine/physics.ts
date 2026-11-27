import { alignTerrain, terrainMetrics, terrainRouteFields, terrainSegments, type TerrainProfile } from './terrain';
import { metres, snapToStreet, CAMPUS_STREETS, campusStreetPath, geometryMetres } from './campusStreets';
import type { StreetPoint } from './campusStreets';
export type TerrainWeather = 'dry' | 'wet';
export type RouteId = 'A' | 'B';

export interface TerrainRoute {
  id: RouteId;
  name: string;
  distanceKm: number;
  elevationGainM: number;
  gradePct: number;
  profileNote?: string;
  available?: boolean;
  geometry?: StreetPoint[];
  terrain?: TerrainProfile;
  modeledBenchmark?: boolean;
  /** Travelled prefix retained for receipts/map, excluded only from future slope gates. */
  assessmentStartM?: number;
}

export interface ScooterProfile {
  id: string;
  name: string;
  tier: string;
  motorW: number;
  specificationsVerified: boolean;
  stateOfHealth: number;
  stateOfCharge: number;
  dryGradeCapPct: number;
  wetGradeCapPct: number;
  motorTempC: number;
  brakesOk: boolean;
  zonePermit: boolean;
  latitude: number;
  longitude: number;
}

export interface SafetyGate {
  name: string;
  passed: boolean;
  detail: string;
}

export interface ScooterAssessment {
  scooter: ScooterProfile;
  tripEnergyWh: number;
  availableEnergyWh: number;
  usableEnergyWh: number;
  reserveEnergyWh: number;
  remainingEnergyWh: number;
  arrivalPercent: number;
  effectiveGradeCapPct: number;
  gates: SafetyGate[];
  eligible: boolean;
}

export const ROUTES: Record<RouteId, TerrainRoute> = {
  A: {
    id: 'A',
    name: 'ASU Gate → Shafa Badran',
    distanceKm: 1.2,
    elevationGainM: 32,
    gradePct: 8,
    modeledBenchmark: true,
  },
  B: {
    id: 'B',
    name: 'Campus Loop → Shafa Badran',
    distanceKm: 1.8,
    elevationGainM: 30,
    gradePct: 5,
    modeledBenchmark: true,
    profileNote: 'Modeled comparison profile',
  },
};

export const SCOOTERS: ScooterProfile[] = [
  {
    id: 'A',
    name: 'Standard 350W',
    tier: 'City',
    motorW: 350,
    specificationsVerified: true,
    stateOfHealth: 0.9,
    stateOfCharge: 0.55,
    dryGradeCapPct: 6,
    wetGradeCapPct: 5,
    motorTempC: 46,
    brakesOk: true,
    zonePermit: true,
    latitude: 32.0442,
    longitude: 35.9002,
  },
  {
    id: 'B',
    name: 'Pro 600W',
    tier: 'Guardian',
    motorW: 600,
    specificationsVerified: true,
    stateOfHealth: 0.8,
    stateOfCharge: 0.48,
    dryGradeCapPct: 10,
    wetGradeCapPct: 7,
    motorTempC: 39,
    brakesOk: true,
    zonePermit: true,
    latitude: 32.0427,
    longitude: 35.9023,
  },
];

// Deterministic simulated reserve inventory. Coordinates are cached street nodes,
// not GPS. Keep the two legacy identities/specifications for saved receipts.
const seedStations = [
  [32.0425, 35.9000], [32.0463, 35.9082], [32.0407, 35.8978],
  [32.0398, 35.9026], [32.0447, 35.8962],
];
const proModel = SCOOTERS[1];
let reserveNumber = 0;
seedStations.forEach(([latitude, longitude], station) => {
  const centre = snapToStreet({ latitude, longitude });
  const positions = [centre];
  const nodes = CAMPUS_STREETS.flatMap((road) => road[3].map(([latitude, longitude]) => ({ latitude, longitude })))
    .sort((a, b) => metres(a, centre) - metres(b, centre) || a.latitude - b.latitude || a.longitude - b.longitude);
  for (const point of nodes) {
    if (positions.length === 3) break;
    if (metres(point, centre) <= 140 && positions.every((p) => metres(p, point) >= 35)) {
      const path = campusStreetPath(centre, point);
      if (path && geometryMetres(path) <= 300) positions.push(point);
    }
  }
  if (positions.length !== 3) throw new Error('Demo seed requires three distinct supported street locations per station');
  positions.forEach((point, index) => {
    if (station === 0 && index === 0) {
      Object.assign(proModel, point);
    } else {
      SCOOTERS.push({ ...proModel, ...point, id: `P${String(++reserveNumber).padStart(2, '0')}`, stateOfCharge: 0.80 });
    }
  });
});
Object.assign(SCOOTERS[0], snapToStreet(SCOOTERS[0]));

const NOMINAL_PACK_WH = 360;
const ENERGY_EFFICIENCY = 0.75;
const RESERVE_FRACTION = 0.2;
const BASE_DISTANCE_KM = 1.2;
const BASE_ROLLING_J_AT_75_KG = 28_296;
const BASE_ROLLING_J_AT_95_KG = 39_567.6;

export function calculateTripEnergyWh(
  riderWeightKg: number,
  route: TerrainRoute,
): number {
  const rollingJPerRoute =
    BASE_ROLLING_J_AT_75_KG +
    ((riderWeightKg - 75) / 20) *
      (BASE_ROLLING_J_AT_95_KG - BASE_ROLLING_J_AT_75_KG);
  const rollingWh =
    (Math.max(0, rollingJPerRoute) * (route.distanceKm / BASE_DISTANCE_KM)) /
    3_600;
  const terrain = routeTerrain(route);
  if (!terrain.known) return NaN;
  const climbWh =
    (riderWeightKg * 9.81 * terrain.ascentM) / 3_600;

  return (climbWh + rollingWh) / ENERGY_EFFICIENCY + 0.4;
}

export function routeTerrain(route: TerrainRoute) {
  if (route.geometry) {
    const metrics = terrainMetrics(route.geometry, route.terrain);
    let covered = 0;
    const remaining = terrainSegments(route.geometry, route.terrain).filter((s) => {
      covered += s.distanceM;
      return covered > (route.assessmentStartM ?? 0) + 0.00001;
    });
    return { ...metrics, maxClimbPct: Math.max(0, ...remaining.map((s) => s.gradePct ?? 0)),
      maxDescentPct: Math.max(0, ...remaining.map((s) => -(s.gradePct ?? 0))) };
  }
  return {
    known: route.modeledBenchmark === true && Number.isFinite(route.gradePct) && Number.isFinite(route.elevationGainM),
    ascentM: Math.max(0, route.elevationGainM), maxClimbPct: Math.max(0, route.gradePct), maxDescentPct: Math.max(0, -route.gradePct),
  };
}

export function assessScooter(
  scooter: ScooterProfile,
  route: TerrainRoute,
  riderWeightKg: number,
  weather: TerrainWeather,
): ScooterAssessment {
  const usableEnergyWh = NOMINAL_PACK_WH * scooter.stateOfHealth;
  const availableEnergyWh = usableEnergyWh * scooter.stateOfCharge;
  const reserveEnergyWh = usableEnergyWh * RESERVE_FRACTION;
  const tripEnergyWh = calculateTripEnergyWh(riderWeightKg, route);
  const remainingEnergyWh = availableEnergyWh - tripEnergyWh;
  const effectiveGradeCapPct =
    weather === 'wet' ? scooter.wetGradeCapPct : scooter.dryGradeCapPct;
  // Model a controlled 10 km/h uphill speed. Power and stored energy are
  // separate gates: adequate battery alone does not guarantee a climb.
  const speedMps = 10 / 3.6;
  const terrain = routeTerrain(route);
  const rollingJ = Math.max(
    0,
    BASE_ROLLING_J_AT_75_KG +
      ((riderWeightKg - 75) / 20) *
        (BASE_ROLLING_J_AT_95_KG - BASE_ROLLING_J_AT_75_KG),
  );
  const peakPowerW =
    ((riderWeightKg * 9.81 * terrain.maxClimbPct) / 100 + rollingJ / 1200) *
    speedMps / ENERGY_EFFICIENCY;

  const gates: SafetyGate[] = [
    {
      name: 'Zone + permit',
      passed: scooter.zonePermit && route.available !== false,
      detail: route.available === false ? 'No connected street route' : scooter.zonePermit ? 'Campus access verified' : 'Permit required',
    },
    {
      name: 'Grade + wet grip',
      passed: terrain.known && Math.max(terrain.maxClimbPct, terrain.maxDescentPct) <= effectiveGradeCapPct,
      detail: terrain.known ? `${effectiveGradeCapPct}% ${weather} limit · climbs and descents` : 'Terrain unavailable or unreliable; eligibility cannot be verified',
    },
    {
      name: '20% battery reserve',
      passed: remainingEnergyWh >= reserveEnergyWh,
      detail: `${remainingEnergyWh.toFixed(1)} Wh left · ${reserveEnergyWh.toFixed(1)} Wh reserve`,
    },
    {
      name: 'Peak motor power',
      passed: terrain.known && scooter.specificationsVerified && scooter.motorW >= peakPowerW,
      detail: scooter.specificationsVerified
        ? `${Math.round(peakPowerW)} W required / ${scooter.motorW} W · modeled at 10 km/h`
        : 'Required motor specifications are unverified',
    },
    {
      name: 'Thermal + brakes',
      passed: terrain.known && scooter.motorTempC <= 65 && scooter.brakesOk,
      detail: `${scooter.motorTempC}°C · brakes ${scooter.brakesOk ? 'verified' : 'service needed'}`,
    },
  ];

  return {
    scooter,
    tripEnergyWh,
    availableEnergyWh,
    usableEnergyWh,
    reserveEnergyWh,
    remainingEnergyWh,
    arrivalPercent: (remainingEnergyWh / usableEnergyWh) * 100,
    effectiveGradeCapPct,
    gates,
    eligible: gates.every((gate) => gate.passed),
  };
}

export function calculateWalkMeters(route: TerrainRoute, gradeCapPct: number) {
  if (route.geometry) {
    const segments = terrainSegments(route.geometry, route.terrain);
    if (!routeTerrain(route).known) return 0;
    let prefix = 0; let lastUnsafe = 0;
    for (const segment of segments) {
      prefix += segment.distanceM;
      if (Math.abs(segment.gradePct!) > gradeCapPct) lastUnsafe = prefix;
    }
    return lastUnsafe;
  }
  if (route.gradePct <= gradeCapPct) return 0;
  // Cached profiles: A contains 400 m at 8% (32 m climb), B contains
  // 600 m at 5% (30 m climb). Remaining sections are modeled as flat.
  return Math.round(
    Math.min(route.distanceKm * 1000, route.elevationGainM / (route.gradePct / 100)),
  );
}

export function walkAdjustedRoute(route: TerrainRoute, gradeCapPct: number): TerrainRoute {
  const walkingMeters = calculateWalkMeters(route, gradeCapPct);
  if (route.geometry) {
    if (walkingMeters <= 0) return route;
    let remaining = walkingMeters;
    let points: StreetPoint[] = [];
    for (let i = 1; i < route.geometry.length; i++) {
      const a = route.geometry[i - 1]; const b = route.geometry[i];
      const distance = metres(a, b);
      if (remaining < distance) {
        const t = remaining / distance;
        points = [{ latitude: a.latitude + (b.latitude - a.latitude) * t, longitude: a.longitude + (b.longitude - a.longitude) * t }, ...route.geometry.slice(i)];
        break;
      }
      remaining -= distance;
    }
    const profiled = alignTerrain(points, route.geometry, route.terrain);
    return { ...route, geometry: profiled.geometry, ...terrainRouteFields(profiled.geometry, profiled.profile), available: profiled.geometry.length > 1 };
  }
  return {
    ...route,
    distanceKm: Math.max(0, route.distanceKm - walkingMeters / 1000),
    elevationGainM: Math.max(0, route.elevationGainM - walkingMeters * route.gradePct / 100),
    gradePct: walkingMeters > 0 ? 0 : route.gradePct,
  };
}
