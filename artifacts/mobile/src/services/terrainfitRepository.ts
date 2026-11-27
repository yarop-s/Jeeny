import AsyncStorage from '@react-native-async-storage/async-storage';
import { assessScooter, ROUTES, SCOOTERS, walkAdjustedRoute } from '@/src/engine/physics';
import type { RiderState } from '@/src/state/RiderContext';
import type { CompletedTrip } from '@/src/state/RiderContext';
import type { RouteId, TerrainWeather } from '@/src/engine/physics';
import { snapshotRoute, type JourneySnapshot } from '@/src/engine/journey';
import type { FareQuote } from '@/src/engine/pricing';

const STATE_KEY = 'jeeny-terrainfit-state-v1';
const APPROVED_PARKING_ZONES = new Set(['ASU', 'SHAFA']);
const OPERATOR_REQUESTED_ZONE_A_DEFICIT = true;

export interface RideRequestSnapshot {
  id: string;
  scooterId: string;
  routeId: RouteId;
  fareJod: number;
  weather: TerrainWeather;
  riderWeightKg: number;
  walkAndSave: boolean;
  reverseDirection: boolean;
  requestedAt: number;
  tripEnergyWh: number;
  availableEnergyWh: number;
  usableEnergyWh: number;
  startingChargePercent: number;
  journey?: JourneySnapshot;
  pricing?: FareQuote;
  freeRide?: boolean;
}

export interface IncidentSnapshot {
  latitude: number;
  longitude: number;
  progress: number;
  batteryPercent: number;
  tripEnergyWh: number;
  riderWeightKg: number;
  weather: TerrainWeather;
  capturedAt: number;
}

export interface TerrainIncident {
  id: string;
  kind: 'hidden-hill' | 'vehicle-maintenance';
  rideId: string;
  scooterId: string;
  routeId: RouteId;
  status: 'pending' | 'approved' | 'rejected' | 'service-required' | 'cleared';
  snapshot: IncidentSnapshot;
  creditAwarded: boolean;
  createdAt: number;
  category?: 'steep-hill' | 'weak-scooter' | 'brakes' | 'flat-tire' | 'other';
  syncStatus?: 'local-only';
}

export interface TerrainFitRepository {
  load(): Promise<unknown>;
  save(state: RiderState): Promise<void>;
}

export const localTerrainFitRepository: TerrainFitRepository = {
  async load() {
    const savedState = await AsyncStorage.getItem(STATE_KEY);
    return savedState === null ? null : JSON.parse(savedState) as unknown;
  },
  async save(state) {
    await AsyncStorage.setItem(STATE_KEY, JSON.stringify(state));
  },
};

export interface StateTransitionResult<State> {
  committed: boolean;
  state: State;
  error?: Error;
}

/** Persists before exposing a wallet-affecting transition in memory. */
export async function persistTransition<State>(
  repository: { save(state: State): Promise<void> },
  current: State,
  update: (state: State) => State | null,
): Promise<StateTransitionResult<State>> {
  const next = update(current);
  if (next === null || next === current) {
    return { committed: false, state: current };
  }
  try {
    await repository.save(next);
    return { committed: true, state: next };
  } catch (error) {
    return {
      committed: false,
      state: current,
      error: error instanceof Error ? error : new Error('Local save failed'),
    };
  }
}

export interface AssignmentDecision {
  assigned: boolean;
  reason: 'eligible' | 'unit-unavailable' | 'safety-check-failed';
  pickupEtaMinutes: number;
}

export const mockTerrainFitService = {
  async evaluateRequest(request: RideRequestSnapshot, available = true): Promise<AssignmentDecision> {
    const scooter = SCOOTERS.find((item) => item.id === request.scooterId);
    if (!scooter || !available) {
      return { assigned: false, reason: 'unit-unavailable', pickupEtaMinutes: 0 };
    }
    const route = request.journey
      ? snapshotRoute(request.journey, request.routeId)
      : ROUTES[request.routeId];
    const reversedRoute = request.reverseDirection
      ? { ...route, elevationGainM: 0 }
      : route;
    const adjustedRoute = request.walkAndSave && !request.journey
      ? walkAdjustedRoute(reversedRoute, request.weather === 'wet' ? 5 : 6)
      : reversedRoute;
    const assessment = assessScooter(
      scooter,
      adjustedRoute,
      request.riderWeightKg,
      request.weather,
    );
    return assessment.eligible
      ? { assigned: true, reason: 'eligible', pickupEtaMinutes: 2 }
      : { assigned: false, reason: 'safety-check-failed', pickupEtaMinutes: 0 };
  },

  async reviewHiddenHill(incident: TerrainIncident) {
    const validSnapshot =
      incident.kind === 'hidden-hill' &&
      incident.status === 'pending' &&
      ROUTES[incident.routeId].gradePct >= 5 &&
      incident.snapshot.progress >= 0.25 &&
      incident.snapshot.progress <= 0.75 &&
      incident.snapshot.batteryPercent >= 0 &&
      incident.snapshot.batteryPercent <= 100 &&
      Number.isFinite(incident.snapshot.latitude) &&
      Number.isFinite(incident.snapshot.longitude);
    return {
      approved: validSnapshot,
      creditJod: validSnapshot && !incident.creditAwarded ? 0.75 : 0,
    };
  },

  async confirmParking(trip: CompletedTrip) {
    return trip.feedback !== 'broken' &&
      trip.eligibleAtCompletion &&
      APPROVED_PARKING_ZONES.has(trip.destinationZone);
  },

  async checkZoneADeficitRequest(routeId: RouteId, reverse: boolean, walkAndSave: boolean) {
    return OPERATOR_REQUESTED_ZONE_A_DEFICIT && routeId === 'A' && !reverse && !walkAndSave;
  },

  async completeMaintenanceCheck(incident: TerrainIncident) {
    return incident.kind === 'vehicle-maintenance' && incident.status === 'service-required';
  },
};
