import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ROUTES, SCOOTERS, assessScooter,
} from '@/src/engine/physics';
import type { RouteId, TerrainWeather } from '@/src/engine/physics';
import {
  campusPlace, isDownhill, isPlaceId, journeyRoute, walkingJourney, snapshotRoute, endpoint, supportedPoint, freeJourney, geometryPrefix, recoveryJourney, placeIdAt,
  type DistanceScenario, type JourneySnapshot, type PlaceId, type ScooterPosition, type ResolvedJourney, type MapCoordinate,
} from '@/src/engine/journey';
import { campusStreetPath, geometryMetres, metres } from '@/src/engine/campusStreets';
import { alignTerrain, joinTerrain, terrainMetrics, terrainRouteFields } from '@/src/engine/terrain';
import { locationFees } from '@/src/engine/locationFees';
import { insideZone, parkingOptions, type ParkingZoneId } from '@/src/engine/parking';
import { calculateFare, roundJod, type FareQuote } from '@/src/engine/pricing';
import { isFutureSchedule, localTimeZone } from '@/src/engine/scheduling';
import { currentFleet, nearbyFleet, fleetStatus, type FleetState } from '@/src/engine/fleet';
import {
  localTerrainFitRepository,
  mockTerrainFitService,
  persistTransition,
} from '@/src/services/terrainfitRepository';
import type {
  IncidentSnapshot,
  RideRequestSnapshot,
  TerrainIncident,
  TerrainFitRepository,
} from '@/src/services/terrainfitRepository';

export type Language = 'en' | 'ar';
export type RiderMode = 'instant' | 'route' | 'trips';
export type RideStatus =
  | 'idle'
  | 'requested'
  | 'evaluating'
  | 'assigned'
  | 'rejected'
  | 'active'
  | 'feedback';
export type RideFeedback = 'smooth' | 'weak' | 'broken';
export type PassType = 'weekly' | 'monthly' | null;

export interface Booking {
  id: string;
  routeId: RouteId;
  fareJod: number;
  status: 'booked' | 'cancelled' | 'started';
  createdAt: number;
  walkAndSave: boolean;
  reverseDirection: boolean;
  reservedScooterId: string;
  journey?: JourneySnapshot;
  pricing?: FareQuote;
  scheduledAt?: number;
  timeZone?: string;
  utcOffsetMinutes?: number;
  distanceKm?: number;
}

export interface CompletedTrip {
  intendedDestinationPoint?: MapCoordinate;
  parking?: { zoneId: ParkingZoneId; endpoint: MapCoordinate; simulated: true };
  id: string;
  routeId: RouteId;
  scooterId: string;
  feedback: RideFeedback;
  completedAt: number;
  fareJod: number;
  arrivalPercent: number;
  incidentApproved: boolean;
  incidentReported: boolean;
  uphillPoints: number;
  startBatteryPercent: number;
  parkingApproved: boolean;
  deficitEligible: boolean;
  requestId: string;
  destinationZone: PlaceId;
  eligibleAtCompletion: boolean;
  journey?: JourneySnapshot;
  pricing?: FareQuote;
  distanceKm?: number;
  originId?: PlaceId;
  destinationId?: PlaceId;
  unlockFeeJod?: number;
  carEstimateJod?: number;
}

interface RideProgress {
  intendedDestinationPoint?: MapCoordinate;
  parkingTarget?: ParkingZoneId;
  freeRide?: boolean;
  /** Only a persisted, explicitly confirmed settlement unlocks free-ride feedback. */
  freeRideSettled?: boolean;
  elapsedSeconds?: number;
  paidJod?: number;
  status: RideStatus;
  scooterId: string | null;
  segment: number;
  incidentReported: boolean;
  incidentApproved: boolean;
  recovered: boolean;
  feedback: RideFeedback | null;
  completedRideId: string | null;
  prepaid: boolean;
  routeId: RouteId;
  fareJod: number;
  tripEnergyWh: number;
  availableEnergyWh: number;
  usableEnergyWh: number;
  walkAndSave: boolean;
  reverseDirection: boolean;
  progress: number;
  request: RideRequestSnapshot | null;
  incidentId: string | null;
  pickupEtaMinutes: number;
  journey?: JourneySnapshot;
}

export interface RiderState {
  fleetOverrides?: FleetState['fleetOverrides'];
  freeRide: boolean;
  simulationPaused?: boolean;
  originPoint?: MapCoordinate;
  destinationPoint?: MapCoordinate;
  /** Internal, non-persisted planning override for an existing prepaid snapshot. */
  planningJourney?: JourneySnapshot;
  language: Language;
  riderWeightKg: number;
  weather: TerrainWeather;
  routeId: RouteId;
  mode: RiderMode;
  rushHour: boolean;
  walletJod: number;
  rewardPoints: number;
  passType: PassType;
  passExpiresAt: number | null;
  bookings: Booking[];
  trips: CompletedTrip[];
  incidents: TerrainIncident[];
  brokenScooterIds: string[];
  claimedDeficitRideIds: string[];
  claimedParkingRideIds: string[];
  quizClaimed: boolean;
  walkAndSave: boolean;
  reverseDirection: boolean;
  originId: PlaceId;
  destinationId: PlaceId;
  distanceScenario: DistanceScenario;
  scooterPositions: Record<string, ScooterPosition>;
  ride: RideProgress;
}

const INITIAL_STATE: RiderState = {
  freeRide: false,
  language: 'en',
  riderWeightKg: 75,
  weather: 'dry',
  routeId: 'A',
  mode: 'instant',
  rushHour: false,
  walletJod: 3.25,
  rewardPoints: 0,
  passType: null,
  passExpiresAt: null,
  bookings: [],
  trips: [],
  incidents: [],
  brokenScooterIds: [],
  claimedDeficitRideIds: [],
  claimedParkingRideIds: [],
  quizClaimed: false,
  walkAndSave: false,
  reverseDirection: false,
  originId: 'ASU',
  destinationId: 'SHAFA',
  distanceScenario: 'route',
  scooterPositions: {},
  ride: {
    status: 'idle',
    scooterId: null,
    segment: 0,
    incidentReported: false,
    incidentApproved: false,
    recovered: false,
    feedback: null,
    completedRideId: null,
    prepaid: false,
    routeId: 'A',
    fareJod: 0,
    tripEnergyWh: 0,
    availableEnergyWh: 0,
    usableEnergyWh: 1,
    walkAndSave: false,
    reverseDirection: false,
    progress: 0,
    request: null,
    incidentId: null,
    pickupEtaMinutes: 0,
  },
};

interface RiderContextValue {
  state: RiderState;
  hydrated: boolean;
  storageError: string | null;
  retryStorage: () => void;
  setLanguage: (language: Language) => void;
  setRiderWeight: (weight: number) => void;
  setWeather: (weather: TerrainWeather) => void;
  setRoute: (routeId: RouteId) => void;
  setMode: (mode: RiderMode) => void;
  setRushHour: (rushHour: boolean) => void;
  setWalkAndSave: (enabled: boolean) => void;
  setReverseDirection: (reverse: boolean) => void;
  setPickup: (placeId: PlaceId) => Promise<boolean>;
  setDestination: (placeId: PlaceId) => Promise<boolean>;
  swapDirection: () => void;
  requestRide: (scooterId: string, expectedTotal?: number) => void;
  setCustomPoint: (mode: 'pickup' | 'destination', point: MapCoordinate) => Promise<boolean>;
  setFreeRide: (enabled: boolean) => void;
  setSimulationPaused: (paused: boolean) => void;
  changeDropOff: (point: MapCoordinate, expectedTotal: number) => Promise<boolean>;
  finishFreeRide: (expectedTotal: number) => Promise<boolean>;
  submitTripReport: (tripId: string, category: NonNullable<TerrainIncident['category']>) => Promise<boolean>;
  startAssignedRide: () => void;
  advanceRide: () => void;
  reportHill: () => void;
  activateRecovery: () => void;
  finishRide: (feedback: RideFeedback, zoneId?: ParkingZoneId, expectedTotal?: number) => Promise<boolean>;
  reportActiveBreakdown: () => Promise<boolean>;
  travelToParking: (zoneId: ParkingZoneId, expectedTotal: number) => Promise<boolean>;
  reserveRoute: (routeId: RouteId, fareJod: number, scheduledAt?: number) => Promise<boolean>;
  cancelBooking: (bookingId: string) => Promise<boolean>;
  startBooking: (bookingId: string, scooterId: string) => Promise<boolean>;
  reassignBooking: (bookingId: string, scooterId: string) => Promise<boolean>;
  buyPass: (passType: Exclude<PassType, null>) => Promise<boolean>;
  claimDeficitReward: (rideId: string) => void;
  claimParkingReward: (rideId: string) => void;
  answerQuiz: (isCorrect: boolean) => void;
  confirmParking: (rideId: string) => void;
  resetRide: () => void;
  resetDemo: () => Promise<boolean>;
}

const RiderContext = createContext<RiderContextValue | null>(null);

function newId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function quotedFare(state: RiderState) {
  return fareQuote(state).fareJod;
}

export function fareQuote(state: RiderState) {
  const fees = locationFees(endpoint(state, 'pickup'), state.freeRide ? undefined : endpoint(state, 'destination'));
  return calculateFare(state.freeRide ? 0 : plannedRoute(state).distanceKm, hasActivePass(state), state.walkAndSave, fees);
}

export function freeRideQuote(state: RiderState) {
  const route = plannedRoute(state);
  const prefix = geometryPrefix(route.geometry, state.ride.progress);
  const origin = state.ride.request?.journey?.originPoint ?? endpoint(state, 'pickup');
  const stop = prefix[prefix.length - 1] ?? origin;
  return calculateFare(geometryMetres(prefix) / 1000, state.ride.request?.pricing?.passDiscount ?? hasActivePass(state), false, locationFees(origin, stop));
}

export function previewDropOff(state: RiderState, rawPoint: MapCoordinate) {
  if (state.ride.status !== 'active' || !state.ride.request) return null;
  const point = supportedPoint(rawPoint);
  if (!point) return null;
  const previous = plannedRoute(state);
  const prefix = geometryPrefix(previous.geometry, state.ride.progress);
  const currentPoint = prefix[prefix.length - 1];
  if (!currentPoint) return null;
  // Finish the already occupied street edge, rather than drawing a shortcut to a nearest node.
  const nextNode = previous.geometry[prefix.length - 1] ?? currentPoint;
  const tail = metres(nextNode, point) < 0.01 ? [nextNode] : campusStreetPath(nextNode, point);
  if (!tail) return null;
  const travelled = alignTerrain([...prefix, nextNode], previous.geometry, previous.terrain);
  const inherited = alignTerrain(tail, previous.geometry, previous.terrain);
  const continuation = terrainMetrics(inherited.geometry, inherited.profile).known
    ? { geometry: inherited.geometry, terrain: inherited.profile }
    : journeyRoute(state.ride.routeId, 'CUSTOM', 'CUSTOM', nextNode, point);
  const profiled = joinTerrain({ geometry: travelled.geometry, terrain: travelled.profile },
    tail.length > 1 ? continuation : { geometry: [], terrain: undefined });
  const route: ResolvedJourney = { ...previous, geometry: profiled.geometry, walkingGeometry: [],
    ...terrainRouteFields(profiled.geometry, profiled.profile), assessmentStartM: geometryMetres(prefix), available: profiled.geometry.length > 1 };
  const request = state.ride.request;
  const origin = request.journey?.originPoint ?? endpoint(state, 'pickup');
  const quote = calculateFare(route.distanceKm, request.pricing?.passDiscount ?? false, request.pricing?.walkDiscount ?? false, locationFees(origin, point));
  const scooter = currentFleet(state).find((s) => s.id === state.ride.scooterId);
  if (!scooter || state.brokenScooterIds.includes(scooter.id)) return null;
  const assessment = assessScooter(scooter, route, state.riderWeightKg, state.weather);
  if (!assessment.eligible) return null;
  return { route, quote, assessment, additionalCharge: roundJod(quote.fareJod - state.ride.fareJod), point };
}

export function rideEndpoint(state: RiderState) {
  return geometryPrefix(plannedRoute(state).geometry, state.ride.progress).at(-1);
}
export function parkingDestination(state: RiderState) {
  return state.ride.intendedDestinationPoint ?? (state.ride.freeRide ? rideEndpoint(state) : undefined) ??
    state.ride.request?.journey?.destinationPoint ?? endpoint(state, 'destination');
}
export function previewParking(state: RiderState, zoneId: ParkingZoneId) {
  const zone = parkingOptions(state, parkingDestination(state)).find((z) => z.id === zoneId && z.usable);
  if (!zone || state.ride.status !== 'active' || state.brokenScooterIds.includes(state.ride.scooterId ?? '')) return null;
  const stop = rideEndpoint(state);
  if (stop && insideZone(stop, zone)) return { zone, arrived: true as const, movement: null };
  const movement = previewDropOff(state, zone.accessPoint);
  return movement ? { zone, arrived: false as const, movement } : null;
}

export function hasActivePass(state: RiderState) {
  return state.passType !== null && (state.passExpiresAt === null || state.passExpiresAt > Date.now());
}

export function plannedRoute(state: RiderState, routeId = state.routeId, walking = state.walkAndSave, reverse = state.reverseDirection) {
  // The optional reverse argument remains for legacy prepaid bookings.
  const useCurrentEndpoints = reverse === state.reverseDirection;
  const origin = useCurrentEndpoints ? state.originId : state.destinationId;
  const destination = useCurrentEndpoints ? state.destinationId : state.originId;
  const activeSnapshot = isRideBusy(state) && state.ride.routeId === routeId &&
    state.ride.walkAndSave === walking && state.ride.reverseDirection === reverse
    ? state.ride.journey ?? state.ride.request?.journey : undefined;
  const snapshot = state.planningJourney ?? activeSnapshot;
  if (snapshot && (!snapshot.route || snapshot.route.id === routeId)) return snapshotRoute(snapshot, routeId);
  if (state.freeRide && !state.planningJourney) return freeJourney(endpoint(state, 'pickup'));
  const profile = journeyRoute(routeId, origin ?? (reverse ? 'SHAFA' : 'ASU'), destination ?? (reverse ? 'ASU' : 'SHAFA'),
    useCurrentEndpoints ? state.originPoint : state.destinationPoint, useCurrentEndpoints ? state.destinationPoint : state.originPoint);
  return walking ? walkingJourney(profile, state.weather === 'wet' ? 5 : 6) : profile;
}

function snapshotJourney(state: RiderState, route = plannedRoute(state)): JourneySnapshot {
  return {
    originId: state.originId,
    destinationId: state.destinationId,
    distanceScenario: 'route',
    distanceKm: route.distanceKm,
    route,
    originPoint: endpoint(state, 'pickup'),
    destinationPoint: endpoint(state, 'destination'),
  };
}

function stateForJourney(state: RiderState, snapshot?: JourneySnapshot): RiderState {
  return snapshot ? {
    ...state,
    planningJourney: snapshot,
    originId: snapshot.originId,
    destinationId: snapshot.destinationId,
    distanceScenario: snapshot.distanceScenario,
    originPoint: snapshot.originPoint,
    destinationPoint: snapshot.destinationPoint,
    freeRide: false,
    reverseDirection: isDownhill(snapshot.originId, snapshot.destinationId),
  } : state;
}

function eligibleAssessment(state: RiderState, scooterId: string, routeId = state.routeId, walking = state.walkAndSave, reverse = state.reverseDirection, bookingId?: string) {
  const scooter = currentFleet(state).find((item) => item.id === scooterId);
  if (
    !scooter ||
    fleetStatus(state, scooter.id, bookingId, true) !== 'available' ||
    !nearbyFleet(state, endpoint(state, 'pickup'), undefined, bookingId, true).some((s) => s.id === scooter.id)
  ) return null;
  const result = assessScooter(scooter, plannedRoute(state, routeId, walking, reverse), state.riderWeightKg, state.weather);
  return result.eligible ? result : null;
}

function isRideBusy(state: RiderState) {
  return ['requested', 'evaluating', 'assigned', 'active'].includes(state.ride.status);
}

/** Recheck the frozen booked route under today's conditions; exempt only its own hold. */
export function bookingCandidates(state: RiderState, booking: Booking) {
  if (booking.status !== 'booked') return [];
  return nearbyFleet(state, booking.journey?.originPoint ?? campusPlace(booking.journey?.originId ?? 'ASU'), booking.reservedScooterId, booking.id).filter((scooter) => Boolean(eligibleAssessment(
    stateForJourney(state, booking.journey), scooter.id, booking.routeId,
    booking.walkAndSave, booking.reverseDirection, booking.id,
  )));
}

export function RiderProvider({
  children,
  repository = localTerrainFitRepository,
}: {
  children: React.ReactNode;
  repository?: TerrainFitRepository;
}) {
  const [state, setStoredState] = useState<RiderState>(INITIAL_STATE);
  const stateRef = useRef(state);
  const [hydrated, setHydrated] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [loadVersion, setLoadVersion] = useState(0);
  const hydrationRef = useRef(false);
  const loadFailedRef = useRef(false);
  const writeQueue = useRef(Promise.resolve());
  const reservationLock = useRef(false);
  const passLock = useRef(false);
  const resetLock = useRef(false);

  const commitState = useCallback((update: (current: RiderState) => RiderState | null) => {
    const operation = writeQueue.current.then(async () => {
      if (!hydrationRef.current || loadFailedRef.current) return false;
      const result = await persistTransition(repository, stateRef.current, update);
      if (!result.committed) {
        if (result.error) {
          setStorageError('This change could not be saved. Your wallet and ride state were left unchanged; retry when local storage is available.');
        }
        return false;
      }
      stateRef.current = result.state;
      setStoredState(result.state);
      setStorageError(null);
      return true;
    });
    writeQueue.current = operation.then(() => undefined, () => undefined);
    return operation;
  }, [repository]);

  useEffect(() => {
    let mounted = true;
    loadFailedRef.current = false;
    hydrationRef.current = false;
    setHydrated(false);
    repository.load()
      .then((stored) => {
        if (!mounted) return;
        if (stored !== null) {
          if (typeof stored !== 'object' || !('walletJod' in stored) || typeof (stored as Partial<RiderState>).walletJod !== 'number') {
            throw new Error('Stored wallet data is invalid');
          }
          const parsed = stored as Partial<RiderState>;
          const restoredPositions: Record<string, ScooterPosition> = {
            ...(parsed.scooterPositions && typeof parsed.scooterPositions === 'object' ? parsed.scooterPositions : {}),
          };
          // Older records can recover a demo drop-off only when an endpoint was
          // actually recorded. Never guess missing destinations or overwrite saved positions.
          const recordedTrips = Array.isArray(parsed.trips) ? [...parsed.trips].sort((a, b) => b.completedAt - a.completedAt) : [];
          for (const trip of recordedTrips) {
            const endpoint = trip.destinationId ?? trip.destinationZone;
            if (!restoredPositions[trip.scooterId] && isPlaceId(endpoint) && (endpoint !== 'CUSTOM' || trip.journey?.destinationPoint)) {
              const place = trip.journey?.destinationPoint ?? campusPlace(endpoint);
              restoredPositions[trip.scooterId] = {
                latitude: place.latitude, longitude: place.longitude,
                placeId: endpoint, updatedAt: trip.completedAt,
              };
            }
          }
          const parsedRide = { ...INITIAL_STATE.ride, ...parsed.ride };
          const oldBookings = Array.isArray(parsed.bookings) ? parsed.bookings as Booking[] : [];
          const migratedBookings = oldBookings.map((booking) => ({
            ...booking,
            reservedScooterId: booking.reservedScooterId ??
              SCOOTERS.find((scooter) => scooter.id === 'B')!.id,
            journey: booking.journey ?? {
              originId: booking.reverseDirection ? 'SHAFA' as const : 'ASU' as const,
              destinationId: booking.reverseDirection ? 'ASU' as const : 'SHAFA' as const,
              distanceScenario: 'route' as const,
              distanceKm: ROUTES[booking.routeId].distanceKm,
            },
          }));
          if (parsedRide.scooterId && !parsedRide.request && parsedRide.status !== 'idle') {
            const scooter = currentFleet({ ...INITIAL_STATE, ...parsed, scooterPositions: restoredPositions }).find((item) => item.id === parsedRide.scooterId);
            parsedRide.request = {
              id: newId('migrated-request'),
              scooterId: parsedRide.scooterId,
              routeId: parsedRide.routeId,
              fareJod: parsedRide.fareJod,
              weather: parsed.weather ?? INITIAL_STATE.weather,
              riderWeightKg: parsed.riderWeightKg ?? INITIAL_STATE.riderWeightKg,
              walkAndSave: parsedRide.walkAndSave,
              reverseDirection: parsedRide.reverseDirection,
              requestedAt: Date.now(),
              tripEnergyWh: parsedRide.tripEnergyWh,
              availableEnergyWh: parsedRide.availableEnergyWh,
              usableEnergyWh: parsedRide.usableEnergyWh,
              startingChargePercent: scooter?.stateOfCharge ? scooter.stateOfCharge * 100 : 0,
            };
          }
          const loadedState: RiderState = {
            ...INITIAL_STATE,
            ...parsed,
            originId: isPlaceId(parsed.originId) ? parsed.originId : parsed.reverseDirection ? 'SHAFA' : 'ASU',
            destinationId: isPlaceId(parsed.destinationId) ? parsed.destinationId : parsed.reverseDirection ? 'ASU' : 'SHAFA',
            distanceScenario: 'route',
            simulationPaused: Array.isArray(parsed.brokenScooterIds) && parsed.brokenScooterIds.includes(parsedRide.scooterId ?? ''),
            scooterPositions: restoredPositions,
            passExpiresAt: typeof parsed.passExpiresAt === 'number' ? parsed.passExpiresAt : null,
            ride: parsedRide,
            bookings: migratedBookings,
            trips: Array.isArray(parsed.trips) ? parsed.trips as CompletedTrip[] : [],
            incidents: Array.isArray(parsed.incidents) ? parsed.incidents as TerrainIncident[] : [],
            brokenScooterIds: Array.isArray(parsed.brokenScooterIds) ? parsed.brokenScooterIds : [],
            claimedDeficitRideIds: Array.isArray(parsed.claimedDeficitRideIds) ? parsed.claimedDeficitRideIds : [],
            claimedParkingRideIds: Array.isArray(parsed.claimedParkingRideIds) ? parsed.claimedParkingRideIds : [],
          };
          stateRef.current = loadedState;
          setStoredState(loadedState);
        }
        hydrationRef.current = true;
        setHydrated(true);
      })
      .catch((error) => {
        if (mounted) {
          loadFailedRef.current = true;
          setHydrated(true);
          setStorageError(error instanceof Error
            ? 'Saved data could not be loaded. Wallet actions are paused so the balance cannot be overwritten.'
            : 'Local storage is unavailable. Wallet actions are paused so the balance cannot be overwritten.');
        }
      });
    return () => {
      mounted = false;
    };
  }, [repository, loadVersion]);

  const setLanguage = useCallback((language: Language) => {
    void commitState((current) => current.language === language ? null : ({ ...current, language }));
  }, [commitState]);

  const setRiderWeight = useCallback((weight: number) => {
    void commitState((current) => ({
      ...current,
      riderWeightKg: Math.min(130, Math.max(45, weight)),
    }));
  }, [commitState]);

  const setWeather = useCallback((weather: TerrainWeather) => {
    void commitState((current) => current.weather === weather ? null : ({ ...current, weather }));
  }, [commitState]);

  const setRoute = useCallback((routeId: RouteId) => {
    void commitState((current) => isRideBusy(current) || current.routeId === routeId
      ? null
      : ({ ...current, routeId, walkAndSave: false }));
  }, [commitState]);

  const setMode = useCallback((mode: RiderMode) => {
    void commitState((current) => current.mode === mode ? null : ({ ...current, mode }));
  }, [commitState]);

  const setRushHour = useCallback((rushHour: boolean) => {
    void commitState((current) => current.rushHour === rushHour ? null : ({ ...current, rushHour }));
  }, [commitState]);

  const setWalkAndSave = useCallback((enabled: boolean) => {
    void commitState((current) => isRideBusy(current) || current.walkAndSave === enabled
      ? null
      : ({ ...current, walkAndSave: enabled }));
  }, [commitState]);

  const setReverseDirection = useCallback((reverseDirection: boolean) => {
    void commitState((current) => isRideBusy(current) || current.reverseDirection === reverseDirection
      ? null
      : ({
          ...current, reverseDirection,
          originId: current.destinationId, destinationId: current.originId,
          walkAndSave: false,
        }));
  }, [commitState]);

  const setPickup = useCallback((originId: PlaceId) => {
    return commitState((current) => {
      if (isRideBusy(current) || !isPlaceId(originId) || originId === 'CUSTOM' || (originId === current.originId && !current.originPoint)) return null;
      const destinationId = current.destinationId;
      return { ...current, originId, destinationId, originPoint: undefined,
        reverseDirection: isDownhill(originId, destinationId), walkAndSave: false };
    });
  }, [commitState]);

  const setDestination = useCallback((destinationId: PlaceId) => {
    return commitState((current) => {
      if (isRideBusy(current) || !isPlaceId(destinationId) || destinationId === 'CUSTOM' || (destinationId === current.destinationId && !current.destinationPoint && !current.freeRide)) return null;
      const originId = current.originId;
      return { ...current, originId, destinationId, destinationPoint: undefined,
        freeRide: false, reverseDirection: isDownhill(originId, destinationId), walkAndSave: false };
    });
  }, [commitState]);

  const swapDirection = useCallback(() => {
    void commitState((current) => isRideBusy(current) ? null : ({
      ...current,
      originId: current.destinationId,
      destinationId: current.originId,
      originPoint: current.destinationPoint,
      destinationPoint: current.originPoint,
      reverseDirection: isDownhill(current.destinationId, current.originId),
      walkAndSave: false,
    }));
  }, [commitState]);

  const setCustomPoint = useCallback((mode: 'pickup' | 'destination', point: MapCoordinate) => {
    const snapped = supportedPoint(point);
    if (!snapped) return Promise.resolve(false);
    return commitState((current) => {
      if (isRideBusy(current)) return null;
      const other = endpoint(current, mode === 'pickup' ? 'destination' : 'pickup');
      if (!(mode === 'pickup' && current.freeRide) && !campusStreetPath(snapped, other)) return null;
      return { ...current, ...(mode === 'pickup'
        ? { originId: placeIdAt(snapped), originPoint: snapped }
        : { destinationId: placeIdAt(snapped), destinationPoint: snapped, freeRide: false }),
        walkAndSave: false, reverseDirection: false };
    });
  }, [commitState]);

  const setFreeRide = useCallback((enabled: boolean) => {
    void commitState((current) => isRideBusy(current) ? null : { ...current, freeRide: enabled, routeId: 'A', walkAndSave: false });
  }, [commitState]);

  const setSimulationPaused = useCallback((paused: boolean) => {
    void commitState((current) => {
      const next = paused || current.brokenScooterIds.includes(current.ride.scooterId ?? '');
      return !!current.simulationPaused === next ? null : { ...current, simulationPaused: next };
    });
  }, [commitState]);

  const changeDropOff = useCallback((point: MapCoordinate, expectedTotal: number) => {
    return commitState((current) => {
      const preview = previewDropOff(current, point);
      if (!preview || !Number.isFinite(expectedTotal) || Math.abs(expectedTotal - preview.quote.fareJod) > 0.00001 || current.walletJod < preview.additionalCharge) return null;
      const travelled = plannedRoute(current).distanceKm * current.ride.progress;
      const journey: JourneySnapshot = {
        ...(current.ride.request!.journey ?? snapshotJourney(current)), destinationId: placeIdAt(preview.point),
        destinationPoint: preview.point, distanceKm: preview.route.distanceKm, route: preview.route,
      };
      return { ...current, destinationId: placeIdAt(preview.point), destinationPoint: preview.point, freeRide: false,
        walletJod: roundJod(current.walletJod - preview.additionalCharge),
        ride: { ...current.ride, intendedDestinationPoint: undefined, parkingTarget: undefined, journey, fareJod: preview.quote.fareJod, paidJod: preview.quote.fareJod,
          freeRide: false, tripEnergyWh: preview.assessment.tripEnergyWh,
          availableEnergyWh: preview.assessment.availableEnergyWh, usableEnergyWh: preview.assessment.usableEnergyWh,
          request: { ...current.ride.request!, journey, pricing: preview.quote, fareJod: preview.quote.fareJod, freeRide: false },
          progress: preview.route.distanceKm ? Math.min(1, travelled / preview.route.distanceKm) : 1 } };
    });
  }, [commitState]);

  const travelToParking = useCallback((zoneId: ParkingZoneId, expectedTotal: number) => commitState((current) => {
    const preview = previewParking(current, zoneId);
    const p = preview?.movement;
    if (!p || !current.ride.request || !Number.isFinite(expectedTotal) || Math.abs(expectedTotal - p.quote.fareJod) > 0.00001) return null;
    // Prepaid bookings retain their paid terms; ordinary changes use the existing quote rule.
    const total = current.ride.prepaid ? current.ride.fareJod : p.quote.fareJod;
    const delta = roundJod(total - (current.ride.paidJod ?? current.ride.fareJod));
    if (current.walletJod < delta) return null;
    const travelled = geometryMetres(geometryPrefix(plannedRoute(current).geometry, current.ride.progress));
    const journey: JourneySnapshot = {
      ...(current.ride.journey ?? current.ride.request.journey ?? snapshotJourney(current)),
      destinationId: placeIdAt(p.point), destinationPoint: p.point, route: p.route, distanceKm: p.route.distanceKm,
    };
    return { ...current, simulationPaused: false, walletJod: roundJod(current.walletJod - delta),
      ride: { ...current.ride, intendedDestinationPoint: parkingDestination(current), parkingTarget: zoneId,
        journey, freeRide: false, freeRideSettled: undefined,
        fareJod: total, paidJod: total, tripEnergyWh: p.assessment.tripEnergyWh,
        progress: travelled / (p.route.distanceKm * 1000),
        request: { ...current.ride.request, journey, pricing: current.ride.prepaid ? current.ride.request.pricing : p.quote, fareJod: total } } };
  }), [commitState]);

  const requestRide = useCallback((scooterId: string, expectedTotal?: number) => {
    void commitState((current) => {
      if (isRideBusy(current) || current.walletJod < quotedFare(current)) return null;
      const quote = fareQuote(current);
      if ((expectedTotal !== undefined && Math.abs(expectedTotal - quote.fareJod) > 0.00001) ||
          ((quote.pickupFlexFeeJod || quote.dropoffFlexFeeJod) && expectedTotal === undefined)) return null;
      const assessment = nearbyFleet(current, endpoint(current, 'pickup'), scooterId)
        .map((s) => eligibleAssessment(current, s.id)).find((a) => a !== null);
      if (!assessment) return { ...current, ride: { ...INITIAL_STATE.ride, status: 'rejected' } };
      const scooter = assessment.scooter;
      const request: RideRequestSnapshot = {
        id: newId('request'),
        scooterId: scooter.id,
        routeId: current.routeId,
        fareJod: quotedFare(current),
        weather: current.weather,
        riderWeightKg: current.riderWeightKg,
        walkAndSave: current.walkAndSave,
        reverseDirection: current.reverseDirection,
        requestedAt: Date.now(),
        tripEnergyWh: assessment.tripEnergyWh,
        availableEnergyWh: assessment.availableEnergyWh,
        usableEnergyWh: assessment.usableEnergyWh,
        startingChargePercent: scooter.stateOfCharge * 100,
        journey: snapshotJourney(current),
        pricing: fareQuote(current),
        freeRide: current.freeRide,
      };
      return {
        ...current,
        ride: {
          ...INITIAL_STATE.ride,
          status: 'requested',
          scooterId: scooter.id,
          routeId: request.routeId,
          fareJod: request.fareJod,
          tripEnergyWh: request.tripEnergyWh,
          availableEnergyWh: request.availableEnergyWh,
          usableEnergyWh: request.usableEnergyWh,
          walkAndSave: request.walkAndSave,
          reverseDirection: request.reverseDirection,
          request,
          freeRide: current.freeRide,
          elapsedSeconds: 0,
          paidJod: 0,
          journey: request.journey,
        },
      };
    });
  }, [commitState]);

  useEffect(() => {
    const status = state.ride.status;
    const requestId = state.ride.request?.id;
    if ((status !== 'requested' && status !== 'evaluating') || !requestId || storageError) return;
    const timer = setTimeout(() => {
      void (async () => {
        const current = stateRef.current;
        if (current.ride.request?.id !== requestId || current.ride.status !== status) return;
        if (status === 'requested') {
          await commitState((latest) => latest.ride.request?.id !== requestId
            ? null
            : ({ ...latest, ride: { ...latest.ride, status: 'evaluating' } }));
          return;
        }
        // The service's asynchronous answer is advisory. Selection and every gate
        // are recomputed inside the serialized committed transition below.
        await mockTerrainFitService.evaluateRequest({
          ...current.ride.request!,
          weather: current.weather,
          riderWeightKg: current.riderWeightKg,
        }, true, currentFleet(current).find((s) => s.id === current.ride.scooterId));
        await commitState((latest) => {
          if (latest.ride.request?.id !== requestId || latest.ride.status !== 'evaluating') return null;
          const original = latest.ride.request;
          let candidate = stateForJourney(latest, original.journey);
          const choose = (s: RiderState) => nearbyFleet(s, endpoint(s, 'pickup'), original.scooterId, undefined, true)
            .map((unit) => eligibleAssessment(s, unit.id, s.routeId, original.walkAndSave, original.reverseDirection))
            .find((a) => a !== null);
          let assessment = choose(candidate);
          // Search every unit on the requested route before offering a detour.
          if (!assessment && original.routeId === 'A' && !original.freeRide) {
            candidate = { ...candidate, planningJourney: undefined, routeId: 'B', ride: { ...INITIAL_STATE.ride } };
            assessment = choose(candidate);
          }
          if (!assessment) return { ...latest, ride: { ...latest.ride, status: 'rejected' } };
          const alternate = candidate.routeId !== original.routeId;
          const request: RideRequestSnapshot = {
            ...original, scooterId: assessment.scooter.id, routeId: candidate.routeId,
            journey: alternate ? snapshotJourney(candidate) : original.journey,
            pricing: alternate ? fareQuote(candidate) : original.pricing,
            fareJod: alternate ? quotedFare(candidate) : original.fareJod,
            weather: latest.weather, riderWeightKg: latest.riderWeightKg,
            tripEnergyWh: assessment.tripEnergyWh, availableEnergyWh: assessment.availableEnergyWh,
            usableEnergyWh: assessment.usableEnergyWh, startingChargePercent: assessment.scooter.stateOfCharge * 100,
          };
          return { ...latest, routeId: request.routeId, ride: {
            ...latest.ride, scooterId: request.scooterId, request, journey: request.journey, routeId: request.routeId,
            fareJod: request.fareJod, tripEnergyWh: request.tripEnergyWh,
            availableEnergyWh: request.availableEnergyWh, usableEnergyWh: request.usableEnergyWh,
            recovered: alternate, status: 'assigned', pickupEtaMinutes: 2,
          } };
        });
      })();
    }, 650);
    return () => clearTimeout(timer);
  }, [state.ride.status, state.ride.request?.id, storageError, commitState]);

  const startAssignedRide = useCallback(() => {
    void commitState((current) => {
      const request = current.ride.request;
      if (
        current.ride.status !== 'assigned' ||
        !request ||
        request.scooterId !== current.ride.scooterId ||
        current.walletJod < request.fareJod
      ) return null;
      const assessment = eligibleAssessment(
        stateForJourney(current, request.journey),
        request.scooterId,
        request.routeId,
        request.walkAndSave,
        request.reverseDirection,
      );
      if (!assessment) return { ...current, ride: { ...current.ride, status: 'rejected' } };
      return {
        ...current,
        ...(request.journey ? {
          originId: request.journey.originId,
          destinationId: request.journey.destinationId,
          distanceScenario: request.journey.distanceScenario,
        } : {}),
        walletJod: Number((current.walletJod - request.fareJod).toFixed(2)),
        routeId: request.routeId,
        walkAndSave: request.walkAndSave,
        reverseDirection: request.reverseDirection,
        ride: {
          ...current.ride,
          status: 'active',
          paidJod: request.fareJod,
          segment: 0,
          progress: 0,
          tripEnergyWh: assessment.tripEnergyWh,
          availableEnergyWh: assessment.availableEnergyWh,
          usableEnergyWh: assessment.usableEnergyWh,
        },
        simulationPaused: false,
      };
    });
  }, [commitState]);

  useEffect(() => {
    if (state.ride.status !== 'active' || !hydrated || storageError) return;
    const timer = setInterval(() => {
      void commitState((current) => {
        if (current.ride.status !== 'active') return null;
        if (current.simulationPaused) return null;
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return null;
        const availableAssessment = eligibleAssessment(
          current,
          current.ride.scooterId ?? '',
          current.ride.routeId,
          current.ride.walkAndSave,
          current.ride.reverseDirection,
        );
        let safeRide = availableAssessment ? {
          ...current, ride: { ...current.ride, tripEnergyWh: availableAssessment.tripEnergyWh,
            availableEnergyWh: availableAssessment.availableEnergyWh, usableEnergyWh: availableAssessment.usableEnergyWh },
        } : current;
        if (!availableAssessment && !current.ride.recovered) {
          const scooter = currentFleet(current).find((item) => item.id === current.ride.scooterId);
          const previous = plannedRoute(current);
          const detourRoute = recoveryJourney(previous, plannedRoute(current, 'B', current.ride.walkAndSave, current.ride.reverseDirection), current.ride.progress);
          const detour = scooter && !current.brokenScooterIds.includes(scooter.id) &&
            !current.bookings.some((b) => b.status === 'booked' && b.reservedScooterId === scooter.id)
            ? assessScooter(scooter, detourRoute, current.riderWeightKg, current.weather)
            : null;
          if (!detour?.eligible || !current.ride.request) return null;
          safeRide = {
            ...current,
            routeId: 'B',
            ride: {
              ...current.ride,
              routeId: 'B',
              recovered: true,
              progress: geometryMetres(geometryPrefix(previous.geometry, current.ride.progress)) / (detourRoute.distanceKm * 1000),
              journey: snapshotJourney({ ...current, routeId: 'B' }, detourRoute),
              tripEnergyWh: detour.tripEnergyWh,
              availableEnergyWh: detour.availableEnergyWh,
              usableEnergyWh: detour.usableEnergyWh,
            },
          };
        } else if (!availableAssessment) {
          return null;
        }
        const routeKm = plannedRoute(safeRide).distanceKm;
        if (routeKm <= 0 || safeRide.ride.progress >= 1) return null;
        // Four simulated seconds per real second, at the quoted 18 km/h.
        const progress = Math.min(1, safeRide.ride.progress + (18 / 3600 * 4) / routeKm);
        return {
          ...safeRide,
          ride: { ...safeRide.ride, progress, elapsedSeconds: progress * routeKm / 18 * 3600, segment: Math.min(3, Math.floor(progress * 3)) },
        };
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [state.ride.status, hydrated, storageError, commitState]);

  const advanceRide = useCallback(() => {
    void commitState((current) => {
      if (current.ride.status !== 'active') return null;
      const assessment = eligibleAssessment(
        current,
        current.ride.scooterId ?? '',
        current.ride.routeId,
        current.ride.walkAndSave,
        current.ride.reverseDirection,
      );
      if (!assessment) return null;
      const progress = Math.min(1, current.ride.progress + 1 / 3 + 0.001);
      return {
        ...current,
        ride: { ...current.ride, tripEnergyWh: assessment.tripEnergyWh,
          availableEnergyWh: assessment.availableEnergyWh, usableEnergyWh: assessment.usableEnergyWh,
          progress, elapsedSeconds: progress * plannedRoute(current).distanceKm / 18 * 3600, segment: Math.min(3, Math.floor(progress * 3)) },
      };
    });
  }, [commitState]);

  const reportHill = useCallback(() => {
    let incidentId: string | null = null;
    void commitState((current) => {
      const scooterId = current.ride.scooterId;
      if (current.ride.status !== 'active' || !scooterId || current.ride.incidentId) return null;
      incidentId = newId('incident');
      const scooter = currentFleet(current).find((item) => item.id === scooterId);
      const snapshot: IncidentSnapshot = {
        latitude: scooter?.latitude ?? 32.0431,
        longitude: scooter?.longitude ?? 35.901,
        progress: current.ride.progress,
        batteryPercent: Math.max(
          0,
          ((current.ride.availableEnergyWh - current.ride.tripEnergyWh * current.ride.progress) /
            current.ride.usableEnergyWh) * 100,
        ),
        tripEnergyWh: current.ride.tripEnergyWh,
        riderWeightKg: current.riderWeightKg,
        weather: current.weather,
        capturedAt: Date.now(),
      };
      const incident: TerrainIncident = {
        id: incidentId,
        kind: 'hidden-hill',
        rideId: current.ride.request?.id ?? 'request-unavailable',
        scooterId,
        routeId: current.ride.routeId,
        status: 'pending',
        snapshot,
        creditAwarded: false,
        createdAt: Date.now(),
        category: 'steep-hill',
        syncStatus: 'local-only',
      };
      return {
        ...current,
        incidents: [incident, ...current.incidents],
        ride: { ...current.ride, incidentReported: true, incidentId },
      };
    });
  }, [commitState]);


  // Reports do not auto-approve. Only a future authenticated FleetOS integration
  // may supply review outcomes; the rider context exposes no review capability.

  const submitTripReport = useCallback((tripId: string, category: NonNullable<TerrainIncident['category']>) => {
    return commitState((current) => {
      const trip = current.trips.find((item) => item.id === tripId);
      if (!trip || !['steep-hill', 'weak-scooter', 'brakes', 'flat-tire', 'other'].includes(category)) return null;
      const rideId = trip.requestId || trip.id;
      if (current.incidents.some((item) => item.rideId === rideId && item.category === category)) return null;
      const point = trip.journey?.destinationPoint ?? campusPlace(trip.destinationId ?? trip.destinationZone);
      const incident: TerrainIncident = {
        id: newId('report'), kind: category === 'steep-hill' ? 'hidden-hill' : 'vehicle-maintenance',
        category, rideId, scooterId: trip.scooterId, routeId: trip.routeId,
        status: 'pending', syncStatus: 'local-only', creditAwarded: false, createdAt: Date.now(),
        snapshot: { ...point, progress: 1, batteryPercent: trip.arrivalPercent,
          tripEnergyWh: 0, riderWeightKg: current.riderWeightKg, weather: current.weather, capturedAt: Date.now() },
      };
      return { ...current, incidents: [incident, ...current.incidents],
        trips: current.trips.map((item) => item.id === tripId ? { ...item, incidentReported: true } : item),
        brokenScooterIds: category === 'steep-hill' ? current.brokenScooterIds : [...new Set([...current.brokenScooterIds, trip.scooterId])] };
    });
  }, [commitState]);

  const activateRecovery = useCallback(() => {
    void commitState((current) => {
      if (current.ride.status !== 'active' || current.ride.recovered || !current.ride.scooterId || !current.ride.request) return null;
      const scooter = currentFleet(current).find((item) => item.id === current.ride.scooterId);
      if (!scooter || current.brokenScooterIds.includes(scooter.id) ||
        current.bookings.some((b) => b.status === 'booked' && b.reservedScooterId === scooter.id)) return null;
      const previous = plannedRoute(current);
      const detourRoute = recoveryJourney(previous, plannedRoute(current, 'B', current.ride.walkAndSave, current.ride.reverseDirection), current.ride.progress);
      const assessment = assessScooter(
        scooter,
        detourRoute,
        current.riderWeightKg,
        current.weather,
      );
      if (!assessment.eligible) return null;
      return {
        ...current,
        routeId: 'B',
        ride: {
          ...current.ride,
          routeId: 'B',
          recovered: true,
          progress: geometryMetres(geometryPrefix(previous.geometry, current.ride.progress)) / (detourRoute.distanceKm * 1000),
          journey: snapshotJourney({ ...current, routeId: 'B' }, detourRoute),
          tripEnergyWh: assessment.tripEnergyWh,
          availableEnergyWh: assessment.availableEnergyWh,
          usableEnergyWh: assessment.usableEnergyWh,
        },
      };
    });
  }, [commitState]);

  const finishRide = useCallback((feedback: RideFeedback, zoneId?: ParkingZoneId, expectedTotal?: number) => {
    return (async () => {
      const latest = stateRef.current;
      const requestId = latest.ride.request?.id;
      const operatorRequestedZoneA = await mockTerrainFitService.checkZoneADeficitRequest(
        latest.ride.routeId,
        latest.ride.reverseDirection,
        latest.ride.walkAndSave,
      );
      return commitState((saved) => {
      if (saved.ride.status !== 'active' || saved.ride.request?.id !== requestId || !saved.ride.scooterId) return null;
      const broken = feedback === 'broken';
      const parking = zoneId ? previewParking(saved, zoneId) : null;
      if (!broken && (!parking?.arrived || (!saved.ride.freeRide && saved.ride.progress < 1))) return null;
      const stop = rideEndpoint(saved);
      if (!stop) return null;
      const scooterId = saved.ride.scooterId;
      let current = saved;
      if (saved.ride.freeRide && !saved.ride.freeRideSettled) {
        const quote = freeRideQuote(saved);
        const delta = roundJod(quote.fareJod - (saved.ride.paidJod ?? saved.ride.fareJod));
        if (expectedTotal === undefined || !Number.isFinite(expectedTotal) || Math.abs(expectedTotal - quote.fareJod) > 0.00001 || saved.walletJod < delta) return null;
        const previous = plannedRoute(saved);
        const profiled = alignTerrain(geometryPrefix(previous.geometry, saved.ride.progress), previous.geometry, previous.terrain);
        const route = { ...previous, geometry: profiled.geometry, ...terrainRouteFields(profiled.geometry, profiled.profile) };
        const journey = { ...(saved.ride.journey ?? saved.ride.request!.journey!), destinationId: placeIdAt(stop), destinationPoint: stop, route, distanceKm: quote.distanceKm };
        current = { ...saved, walletJod: roundJod(saved.walletJod - delta),
          ride: { ...saved.ride, journey, freeRideSettled: true, fareJod: quote.fareJod, paidJod: quote.fareJod,
            tripEnergyWh: route.distanceKm === 0 ? 0 : assessScooter(currentFleet(current).find((s) => s.id === scooterId)!, route, saved.riderWeightKg, saved.weather).tripEnergyWh,
            request: { ...saved.ride.request!, pricing: quote } } };
      }
      if (broken && !saved.ride.freeRide) {
        const previous = plannedRoute(saved);
        const clipped = alignTerrain(geometryPrefix(previous.geometry, saved.ride.progress), previous.geometry, previous.terrain);
        const route = { ...previous, geometry: clipped.geometry, ...terrainRouteFields(clipped.geometry, clipped.profile) };
        current = { ...current, ride: { ...current.ride,
          tripEnergyWh: route.distanceKm === 0 ? 0 : assessScooter(currentFleet(current).find((s) => s.id === scooterId)!, route, saved.riderWeightKg, saved.weather).tripEnergyWh,
          journey: { ...(current.ride.journey ?? current.ride.request?.journey ?? snapshotJourney(saved)), destinationId: placeIdAt(stop), destinationPoint: stop, route, distanceKm: route.distanceKm } } };
      }
      const tripId = newId('trip');
      const eligibleAtCompletion = Boolean(eligibleAssessment(
        saved,
        scooterId,
        saved.ride.routeId,
        saved.ride.walkAndSave,
        saved.ride.reverseDirection,
      ));
      if (!broken && !eligibleAtCompletion) return null;
      const zoneDeficitEligible =
        operatorRequestedZoneA &&
        (current.ride.request?.journey?.destinationId ?? current.destinationId) === 'SHAFA' &&
        eligibleAtCompletion &&
        feedback !== 'broken';
      const uphillPoints =
        feedback !== 'broken' &&
        eligibleAtCompletion &&
        !current.ride.reverseDirection &&
        plannedRoute(current, current.ride.routeId, current.ride.walkAndSave, false).elevationGainM > 0
          ? 10 : 0;
      const trip: CompletedTrip = {
        id: tripId,
        routeId: current.ride.routeId,
        scooterId,
        feedback,
        completedAt: Date.now(),
        fareJod: current.ride.fareJod,
        arrivalPercent: Math.max(0, (current.ride.availableEnergyWh - current.ride.tripEnergyWh) / current.ride.usableEnergyWh * 100),
        incidentApproved: current.ride.incidentApproved,
        incidentReported: current.ride.incidentReported,
        uphillPoints,
        startBatteryPercent: current.ride.request?.startingChargePercent ?? 0,
        parkingApproved: !broken && !!parking?.arrived,
        parking: !broken && parking?.arrived ? { zoneId: parking.zone.id, endpoint: stop, simulated: true } : undefined,
        intendedDestinationPoint: parkingDestination(saved),
        deficitEligible: zoneDeficitEligible,
        requestId: current.ride.request?.id ?? '',
        destinationZone: current.ride.journey?.destinationId ?? current.ride.request?.journey?.destinationId ?? current.destinationId,
        eligibleAtCompletion,
        journey: current.ride.journey ?? current.ride.request?.journey,
        pricing: current.ride.request?.pricing,
        distanceKm: plannedRoute(current, current.ride.routeId, current.ride.walkAndSave, current.ride.reverseDirection).distanceKm,
        originId: current.ride.request?.journey?.originId ?? current.originId,
        destinationId: current.ride.journey?.destinationId ?? current.ride.request?.journey?.destinationId ?? current.destinationId,
        unlockFeeJod: current.ride.request?.pricing?.unlockFeeJod,
      };
      const endPlace = stop;
      const maintenanceIncident: TerrainIncident | null = feedback === 'broken' &&
        !current.incidents.some((i) => i.kind === 'vehicle-maintenance' && i.rideId === requestId)
        ? {
            id: newId('maintenance'),
            kind: 'vehicle-maintenance',
            rideId: current.ride.request?.id ?? 'request-unavailable',
            scooterId,
            routeId: current.ride.routeId,
            status: 'service-required',
            snapshot: {
              latitude: stop.latitude,
              longitude: stop.longitude,
              progress: current.ride.progress,
              batteryPercent: trip.arrivalPercent,
              tripEnergyWh: current.ride.tripEnergyWh,
              riderWeightKg: current.riderWeightKg,
              weather: current.weather,
              capturedAt: Date.now(),
            },
            creditAwarded: false,
            createdAt: Date.now(),
          }
        : null;
      return {
        ...current,
        mode: 'instant',
        freeRide: false,
        simulationPaused: false,
        trips: [trip, ...current.trips],
        incidents: maintenanceIncident ? [maintenanceIncident, ...current.incidents] : current.incidents,
        rewardPoints: current.rewardPoints + uphillPoints,
        brokenScooterIds:
          feedback === 'broken'
            ? [...new Set([...current.brokenScooterIds, scooterId])]
            : current.brokenScooterIds,
        scooterPositions: {
          ...current.scooterPositions,
          [current.ride.scooterId!]: {
            latitude: endPlace.latitude, longitude: endPlace.longitude,
            parkingZoneId: trip.parking?.zoneId ?? null,
            placeId: trip.destinationId ?? current.destinationId, updatedAt: Date.now(),
          },
        },
        ride: { ...INITIAL_STATE.ride },
      };
      });
    })();
  }, [commitState]);

  /** Reporting a breakdown must remain possible even if the final fare cannot yet be settled. */
  const reportActiveBreakdown = useCallback(() => commitState((current) => {
    const scooterId = current.ride.scooterId;
    const requestId = current.ride.request?.id;
    const stop = rideEndpoint(current);
    if (current.ride.status !== 'active' || !scooterId || !requestId || !stop ||
      current.incidents.some((i) => i.kind === 'vehicle-maintenance' && i.rideId === requestId)) return null;
    const incident: TerrainIncident = { id: newId('maintenance'), kind: 'vehicle-maintenance',
      rideId: requestId, scooterId, routeId: current.ride.routeId, status: 'service-required', creditAwarded: false,
      createdAt: Date.now(), snapshot: { ...stop, progress: current.ride.progress,
        batteryPercent: Math.max(0, (current.ride.availableEnergyWh - current.ride.tripEnergyWh * current.ride.progress) / current.ride.usableEnergyWh * 100),
        tripEnergyWh: current.ride.tripEnergyWh, riderWeightKg: current.riderWeightKg, weather: current.weather, capturedAt: Date.now() } };
    return { ...current, simulationPaused: true, brokenScooterIds: [...new Set([...current.brokenScooterIds, scooterId])],
      incidents: [incident, ...current.incidents] };
  }), [commitState]);

  /** Compatibility entry point: never settle money separately from parking, inventory and receipt. */
  const finishFreeRide = useCallback((expectedTotal: number) => {
    if (!stateRef.current.ride.freeRide || !Number.isFinite(expectedTotal)) return Promise.resolve(false);
    return finishRide('smooth', stateRef.current.ride.parkingTarget, expectedTotal);
  }, [finishRide]);

  const reserveRoute = useCallback(async (routeId: RouteId, displayedFare: number, scheduledAt?: number) => {
    if (reservationLock.current) return false;
    reservationLock.current = true;
    try {
      return await commitState((current) => {
        const existing = current.bookings.some((booking) => booking.status === 'booked');
        if (current.freeRide) return null;
        const fareJod = quotedFare({ ...current, routeId });
        if (!isFutureSchedule(scheduledAt) || !Number.isFinite(displayedFare) || Math.abs(displayedFare - fareJod) > 0.00001) return null;
        const candidate = nearbyFleet(current, endpoint(current, 'pickup'))
          .map((scooter) => eligibleAssessment(
            current,
            scooter.id,
            routeId,
            current.walkAndSave,
            current.reverseDirection,
          ))
          .find((assessment) => assessment !== null);
        if (existing || !candidate || isRideBusy(current) || current.walletJod < fareJod) return null;
        const booking: Booking = {
          id: newId('booking'),
          routeId,
          fareJod,
          status: 'booked',
          createdAt: Date.now(),
          walkAndSave: current.walkAndSave,
          reverseDirection: current.reverseDirection,
          reservedScooterId: candidate.scooter.id,
          journey: snapshotJourney({ ...current, routeId }),
          pricing: fareQuote({ ...current, routeId }),
          distanceKm: plannedRoute(current, routeId).distanceKm,
          scheduledAt,
          timeZone: localTimeZone(scheduledAt),
          utcOffsetMinutes: new Date(scheduledAt).getTimezoneOffset(),
        };
        return {
          ...current,
          walletJod: Number((current.walletJod - fareJod).toFixed(2)),
          bookings: [booking, ...current.bookings],
        };
      });
    } finally {
      reservationLock.current = false;
    }
  }, [commitState]);

  const cancelBooking = useCallback((bookingId: string) => {
    return commitState((current) => {
      const booking = current.bookings.find((item) => item.id === bookingId);
      if (!booking || booking.status !== 'booked') return null;
      return {
        ...current,
        walletJod: Number((current.walletJod + booking.fareJod).toFixed(2)),
        bookings: current.bookings.map((item) =>
          item.id === bookingId ? { ...item, status: 'cancelled' } : item,
        ),
      };
    });
  }, [commitState]);

  const reassignBooking = useCallback((bookingId: string, scooterId: string) => {
    return commitState((current) => {
      const booking = current.bookings.find((item) => item.id === bookingId);
      if (!booking || isRideBusy(current)) return null;
      const candidates = bookingCandidates(current, booking);
      if (candidates.some((scooter) => scooter.id === booking.reservedScooterId) ||
          !candidates.some((scooter) => scooter.id === scooterId)) return null;
      return {
        ...current,
        bookings: current.bookings.map((item) => item.id === bookingId ? { ...item, reservedScooterId: scooterId } : item),
      };
    });
  }, [commitState]);

  const startBooking = useCallback((bookingId: string, scooterId: string) => {
    return commitState((current) => {
      const booking = current.bookings.find((item) => item.id === bookingId);
      if (
        !booking ||
        booking.status !== 'booked' ||
        booking.reservedScooterId !== scooterId ||
        isRideBusy(current)
      ) return null;
      const assessment = eligibleAssessment(
        stateForJourney(current, booking.journey),
        scooterId,
        booking.routeId,
        booking.walkAndSave,
        booking.reverseDirection,
        booking.id,
      );
      if (!assessment) return null;
      const scooter = currentFleet(current).find((item) => item.id === scooterId);
      if (!scooter) return null;
      const request: RideRequestSnapshot = {
        id: newId('request'),
        scooterId,
        routeId: booking.routeId,
        fareJod: booking.fareJod,
        weather: current.weather,
        riderWeightKg: current.riderWeightKg,
        walkAndSave: booking.walkAndSave,
        reverseDirection: booking.reverseDirection,
        requestedAt: Date.now(),
        tripEnergyWh: assessment.tripEnergyWh,
        availableEnergyWh: assessment.availableEnergyWh,
        usableEnergyWh: assessment.usableEnergyWh,
        startingChargePercent: scooter.stateOfCharge * 100,
        journey: booking.journey,
        pricing: booking.pricing,
      };
      return {
        ...current,
        ...(booking.journey ? {
          originId: booking.journey.originId,
          destinationId: booking.journey.destinationId,
          distanceScenario: booking.journey.distanceScenario,
          originPoint: booking.journey.originPoint,
          destinationPoint: booking.journey.destinationPoint,
        } : {}),
        freeRide: false,
        simulationPaused: false,
        routeId: booking.routeId,
        walkAndSave: booking.walkAndSave,
        reverseDirection: booking.reverseDirection,
        bookings: current.bookings.map((item) =>
          item.id === bookingId ? { ...item, status: 'started' } : item,
        ),
        ride: {
          ...INITIAL_STATE.ride,
          status: 'active',
          scooterId,
          prepaid: true,
          routeId: booking.routeId,
          fareJod: booking.fareJod,
          paidJod: booking.fareJod,
          tripEnergyWh: assessment.tripEnergyWh,
          availableEnergyWh: assessment.availableEnergyWh,
          usableEnergyWh: assessment.usableEnergyWh,
          walkAndSave: booking.walkAndSave,
          reverseDirection: booking.reverseDirection,
          request,
          journey: booking.journey,
        },
      };
    });
  }, [commitState]);

  const buyPass = useCallback(async (passType: Exclude<PassType, null>) => {
    if (passLock.current) return false;
    passLock.current = true;
    try {
      return await commitState((current) => {
        const passIsActive = hasActivePass(current);
        const cost = passType === 'weekly' ? 1.25 : 2.45;
        if (passIsActive || current.walletJod < cost) return null;
        const durationMs = passType === 'weekly' ? 7 : 30;
        return {
          ...current,
          walletJod: Number((current.walletJod - cost).toFixed(2)),
          passType,
          passExpiresAt: Date.now() + durationMs * 24 * 60 * 60 * 1000,
        };
      });
    } finally {
      passLock.current = false;
    }
  }, [commitState]);

  const claimDeficitReward = useCallback((rideId: string) => {
    void commitState((current) => {
      const trip = current.trips.find((item) => item.id === rideId);
      if (
        !trip ||
        !trip.deficitEligible ||
        trip.feedback === 'broken' ||
        current.claimedDeficitRideIds.includes(rideId)
      ) return null;
      return {
        ...current,
        rewardPoints: current.rewardPoints + 10,
        claimedDeficitRideIds: [...current.claimedDeficitRideIds, rideId],
      };
    });
  }, [commitState]);

  const confirmParking = useCallback((rideId: string) => {
    // Legacy trips cannot acquire evidence retrospectively. New parking is committed with completion.
    void rideId;
  }, [commitState]);

  const claimParkingReward = useCallback((rideId: string) => {
    void commitState((current) => {
      const trip = current.trips.find((item) => item.id === rideId);
      if (
        !trip ||
        !trip.parkingApproved ||
        trip.feedback === 'broken' ||
        current.claimedParkingRideIds.includes(rideId)
      ) return null;
      return {
        ...current,
        rewardPoints: current.rewardPoints + 5,
        claimedParkingRideIds: [...current.claimedParkingRideIds, rideId],
      };
    });
  }, [commitState]);


  const answerQuiz = useCallback((isCorrect: boolean) => {
    void commitState((current) => {
      if (!isCorrect || current.quizClaimed) return null;
      return {
        ...current,
        rewardPoints: current.rewardPoints + 10,
        quizClaimed: true,
      };
    });
  }, [commitState]);

  const resetRide = useCallback(() => {
    void commitState((current) => current.ride.status === 'feedback'
      ? { ...current, ride: INITIAL_STATE.ride }
      : null);
  }, [commitState]);

  const resetDemo = useCallback(async () => {
    if (resetLock.current || isRideBusy(stateRef.current)) return false;
    resetLock.current = true;
    try {
      return await commitState((current) => isRideBusy(current) ? null : ({
        ...INITIAL_STATE,
        language: current.language, riderWeightKg: current.riderWeightKg,
        weather: current.weather, rushHour: current.rushHour,
        scooterPositions: {}, fleetOverrides: {},
        ride: { ...INITIAL_STATE.ride },
      }));
    } finally { resetLock.current = false; }
  }, [commitState]);

  const retryStorage = useCallback(() => {
    if (loadFailedRef.current) {
      setStorageError(null);
      setLoadVersion((current) => current + 1);
      return;
    }
    void commitState((current) => ({ ...current }));
  }, [commitState]);

  const value = useMemo<RiderContextValue>(
    () => ({
      state,
      hydrated,
      storageError,
      retryStorage,
      setLanguage,
      setRiderWeight,
      setWeather,
      setRoute,
      setMode,
      setRushHour,
      setWalkAndSave,
      setReverseDirection,
      setPickup,
      setDestination,
      swapDirection,
      requestRide,
      startAssignedRide,
      advanceRide,
      reportHill,
      submitTripReport,
      setCustomPoint,
      setFreeRide,
      setSimulationPaused,
      changeDropOff,
      finishFreeRide,
      activateRecovery,
      finishRide,
      reportActiveBreakdown,
      travelToParking,
      reserveRoute,
      cancelBooking,
      startBooking,
      reassignBooking,
      buyPass,
      claimDeficitReward,
      claimParkingReward,
      answerQuiz,
      confirmParking,
      resetRide,
      resetDemo,
    }),
    [
      state,
      hydrated,
      storageError,
      retryStorage,
      setLanguage,
      setRiderWeight,
      setWeather,
      setRoute,
      setMode,
      setRushHour,
      setWalkAndSave,
      setReverseDirection,
      setPickup,
      setDestination,
      swapDirection,
      requestRide,
      startAssignedRide,
      advanceRide,
      reportHill,
      submitTripReport,
      setCustomPoint,
      setFreeRide,
      setSimulationPaused,
      changeDropOff,
      finishFreeRide,
      activateRecovery,
      finishRide,
      reportActiveBreakdown,
      travelToParking,
      reserveRoute,
      cancelBooking,
      startBooking,
      reassignBooking,
      buyPass,
      claimDeficitReward,
      claimParkingReward,
      answerQuiz,
      confirmParking,
      resetRide,
      resetDemo,
    ],
  );

  return <RiderContext.Provider value={value}>{children}</RiderContext.Provider>;
}

export function useRider() {
  const context = useContext(RiderContext);
  if (!context) throw new Error('useRider must be used inside RiderProvider');
  return context;
}
