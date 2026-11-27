export type TerrainWeather = 'dry' | 'wet';
export type RouteId = 'A' | 'B';

export interface TerrainRoute {
  id: RouteId;
  name: string;
  distanceKm: number;
  elevationGainM: number;
  gradePct: number;
  profileNote?: string;
}

export interface ScooterProfile {
  id: 'A' | 'B';
  name: string;
  tier: string;
  motorW: number;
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
  },
  B: {
    id: 'B',
    name: 'Campus Loop → Shafa Badran',
    distanceKm: 1.8,
    elevationGainM: 30,
    gradePct: 5,
    profileNote: 'Modeled comparison profile',
  },
};

export const SCOOTERS: ScooterProfile[] = [
  {
    id: 'A',
    name: 'Standard 350W',
    tier: 'City',
    motorW: 350,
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
  const climbWh =
    (riderWeightKg * 9.81 * Math.max(0, route.elevationGainM)) / 3_600;

  return (climbWh + rollingWh) / ENERGY_EFFICIENCY + 0.4;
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
  const remainingEnergyWh = Math.max(0, availableEnergyWh - tripEnergyWh);
  const effectiveGradeCapPct =
    weather === 'wet' ? scooter.wetGradeCapPct : scooter.dryGradeCapPct;

  const gates: SafetyGate[] = [
    {
      name: 'Zone + permit',
      passed: scooter.zonePermit,
      detail: scooter.zonePermit ? 'Campus access verified' : 'Permit required',
    },
    {
      name: 'Grade + wet grip',
      passed: route.gradePct <= effectiveGradeCapPct,
      detail: `${effectiveGradeCapPct}% ${weather} limit`,
    },
    {
      name: '20% battery reserve',
      passed: remainingEnergyWh >= reserveEnergyWh,
      detail: `${remainingEnergyWh.toFixed(1)} Wh left · ${reserveEnergyWh.toFixed(1)} Wh reserve`,
    },
    {
      name: 'Peak motor power',
      passed: scooter.motorW >= 350,
      detail: `${scooter.motorW} W motor`,
    },
    {
      name: 'Thermal + brakes',
      passed: scooter.motorTempC <= 65 && scooter.brakesOk,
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
  if (route.gradePct <= gradeCapPct) return 0;
  return Math.round(
    (route.distanceKm * 1_000 * (route.gradePct - gradeCapPct)) /
      route.gradePct,
  );
}
