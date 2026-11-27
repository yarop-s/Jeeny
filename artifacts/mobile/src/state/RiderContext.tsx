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
  ROUTES, SCOOTERS, assessScooter, walkAdjustedRoute,
} from '@/src/engine/physics';
import type { RouteId, TerrainWeather } from '@/src/engine/physics';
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
}

export interface CompletedTrip {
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
  destinationZone: 'ASU' | 'SHAFA';
  eligibleAtCompletion: boolean;
}

interface RideProgress {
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
}

export interface RiderState {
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
  ride: RideProgress;
}

const INITIAL_STATE: RiderState = {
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
  requestRide: (scooterId: string) => void;
  startAssignedRide: () => void;
  advanceRide: () => void;
  reportHill: () => void;
  confirmHillReport: () => void;
  activateRecovery: () => void;
  finishRide: (feedback: RideFeedback) => void;
  reserveRoute: (routeId: RouteId, fareJod: number) => Promise<boolean>;
  cancelBooking: (bookingId: string) => Promise<boolean>;
  startBooking: (bookingId: string, scooterId: string) => void;
  buyPass: (passType: Exclude<PassType, null>) => Promise<boolean>;
  claimDeficitReward: (rideId: string) => void;
  claimParkingReward: (rideId: string) => void;
  answerQuiz: (isCorrect: boolean) => void;
  confirmParking: (rideId: string) => void;
  runMaintenanceCheck: (scooterId: string) => void;
  resetRide: () => void;
}

const RiderContext = createContext<RiderContextValue | null>(null);

function newId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function quotedFare(state: RiderState) {
  const baseFare = state.rushHour ? 0.56 : 0.45;
  const passIsActive = hasActivePass(state);
  const passFare = passIsActive ? Number((baseFare * 0.6).toFixed(2)) : baseFare;
  return state.walkAndSave ? Number((passFare * 0.7).toFixed(2)) : passFare;
}

export function hasActivePass(state: RiderState) {
  return state.passType !== null && (state.passExpiresAt === null || state.passExpiresAt > Date.now());
}

export function plannedRoute(state: RiderState, routeId = state.routeId, walking = state.walkAndSave, reverse = state.reverseDirection) {
  const route = walking
    ? walkAdjustedRoute(ROUTES[routeId], state.weather === 'wet' ? 5 : 6)
    : ROUTES[routeId];
  return reverse ? { ...route, elevationGainM: 0 } : route;
}

function eligibleAssessment(state: RiderState, scooterId: string, routeId = state.routeId, walking = state.walkAndSave, reverse = state.reverseDirection, bookingId?: string) {
  const scooter = SCOOTERS.find((item) => item.id === scooterId);
  if (
    !scooter ||
    state.brokenScooterIds.includes(scooter.id) ||
    state.bookings.some((booking) => booking.id !== bookingId && booking.status === 'booked' && booking.reservedScooterId === scooter.id)
  ) return null;
  const result = assessScooter(scooter, plannedRoute(state, routeId, walking, reverse), state.riderWeightKg, state.weather);
  return result.eligible ? result : null;
}

function isRideBusy(state: RiderState) {
  return ['requested', 'evaluating', 'assigned', 'active'].includes(state.ride.status);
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
          const parsedRide = { ...INITIAL_STATE.ride, ...parsed.ride };
          const oldBookings = Array.isArray(parsed.bookings) ? parsed.bookings as Booking[] : [];
          const migratedBookings = oldBookings.map((booking) => ({
            ...booking,
            reservedScooterId: booking.reservedScooterId ??
              SCOOTERS.find((scooter) => scooter.id === 'B')!.id,
          }));
          if (parsedRide.scooterId && !parsedRide.request && parsedRide.status !== 'idle') {
            const scooter = SCOOTERS.find((item) => item.id === parsedRide.scooterId);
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
      : ({ ...current, reverseDirection }));
  }, [commitState]);

  const requestRide = useCallback((scooterId: string) => {
    void commitState((current) => {
      if (isRideBusy(current) || current.walletJod < quotedFare(current)) return null;
      const assessment = eligibleAssessment(current, scooterId);
      if (!assessment) return null;
      const scooter = SCOOTERS.find((item) => item.id === scooterId);
      if (!scooter) return null;
      const request: RideRequestSnapshot = {
        id: newId('request'),
        scooterId,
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
      };
      return {
        ...current,
        ride: {
          ...INITIAL_STATE.ride,
          status: 'requested',
          scooterId,
          routeId: request.routeId,
          fareJod: request.fareJod,
          tripEnergyWh: request.tripEnergyWh,
          availableEnergyWh: request.availableEnergyWh,
          usableEnergyWh: request.usableEnergyWh,
          walkAndSave: request.walkAndSave,
          reverseDirection: request.reverseDirection,
          request,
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
        const available = !current.bookings.some((booking) =>
          booking.status === 'booked' && booking.reservedScooterId === current.ride.scooterId,
        ) && !current.brokenScooterIds.includes(current.ride.scooterId ?? '');
        const decision = await mockTerrainFitService.evaluateRequest({
          ...current.ride.request!,
          weather: current.weather,
          riderWeightKg: current.riderWeightKg,
        }, available);
        await commitState((latest) => latest.ride.request?.id !== requestId
          ? null
          : ({
              ...latest,
              ride: {
                ...latest.ride,
                status: decision.assigned ? 'assigned' : 'rejected',
                pickupEtaMinutes: decision.pickupEtaMinutes,
              },
            }));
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
        current,
        request.scooterId,
        request.routeId,
        request.walkAndSave,
        request.reverseDirection,
      );
      if (!assessment) return { ...current, ride: { ...current.ride, status: 'rejected' } };
      return {
        ...current,
        walletJod: Number((current.walletJod - request.fareJod).toFixed(2)),
        routeId: request.routeId,
        walkAndSave: request.walkAndSave,
        reverseDirection: request.reverseDirection,
        ride: {
          ...current.ride,
          status: 'active',
          segment: 0,
          progress: 0,
          tripEnergyWh: assessment.tripEnergyWh,
          availableEnergyWh: assessment.availableEnergyWh,
          usableEnergyWh: assessment.usableEnergyWh,
        },
      };
    });
  }, [commitState]);

  useEffect(() => {
    if (state.ride.status !== 'active' || !hydrated || storageError) return;
    const timer = setInterval(() => {
      void commitState((current) => {
        if (current.ride.status !== 'active') return null;
        const availableAssessment = eligibleAssessment(
          current,
          current.ride.scooterId ?? '',
          current.ride.routeId,
          current.ride.walkAndSave,
          current.ride.reverseDirection,
        );
        let safeRide = current;
        if (!availableAssessment && !current.ride.recovered) {
          const scooter = SCOOTERS.find((item) => item.id === current.ride.scooterId);
          const detourRoute = current.ride.walkAndSave
            ? walkAdjustedRoute(ROUTES.B, current.weather === 'wet' ? 5 : 6)
            : ROUTES.B;
          const detour = scooter
            ? assessScooter(scooter, current.ride.reverseDirection ? { ...detourRoute, elevationGainM: 0 } : detourRoute, current.riderWeightKg, current.weather)
            : null;
          if (!detour?.eligible || !current.ride.request) return null;
          safeRide = {
            ...current,
            routeId: 'B',
            ride: {
              ...current.ride,
              routeId: 'B',
              recovered: true,
              tripEnergyWh: detour.tripEnergyWh,
              availableEnergyWh: detour.availableEnergyWh,
              usableEnergyWh: detour.usableEnergyWh,
            },
          };
        } else if (!availableAssessment) {
          return null;
        }
        const progress = Math.min(1, safeRide.ride.progress + 0.005);
        return {
          ...safeRide,
          ride: { ...safeRide.ride, progress, segment: Math.min(3, Math.floor(progress * 3)) },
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
        ride: { ...current.ride, progress, segment: Math.min(3, Math.floor(progress * 3)) },
      };
    });
  }, [commitState]);

  const reportHill = useCallback(() => {
    let incidentId: string | null = null;
    void commitState((current) => {
      const scooterId = current.ride.scooterId;
      if (current.ride.status !== 'active' || !scooterId || current.ride.incidentId) return null;
      incidentId = newId('incident');
      const scooter = SCOOTERS.find((item) => item.id === scooterId);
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
      };
      return {
        ...current,
        incidents: [incident, ...current.incidents],
        ride: { ...current.ride, incidentReported: true, incidentId },
      };
    });
  }, [commitState]);

  const confirmHillReport = useCallback((incidentId = stateRef.current.ride.incidentId) => {
    void (async () => {
      const current = stateRef.current;
      const incident = current.incidents.find((item) => item.id === incidentId);
      if (!incident || incident.status !== 'pending') return;
      const duplicateLocation = current.incidents.some((item) =>
        item.id !== incident.id &&
        item.kind === 'hidden-hill' &&
        item.routeId === incident.routeId &&
        item.status === 'approved' &&
        Math.abs(item.snapshot.progress - incident.snapshot.progress) < 0.15,
      );
      const review = duplicateLocation
        ? { approved: false, creditJod: 0 }
        : await mockTerrainFitService.reviewHiddenHill(incident);
      if (!review.approved || review.creditJod <= 0) {
        await commitState((latest) => {
          const pending = latest.incidents.find((item) => item.id === incident.id);
          if (!pending || pending.status !== 'pending') return null;
          return {
            ...latest,
            incidents: latest.incidents.map((item) =>
              item.id === incident.id ? { ...item, status: 'rejected' } : item,
            ),
          };
        });
        return;
      }
      await commitState((latest) => {
        const pending = latest.incidents.find((item) => item.id === incident.id);
        if (!pending || pending.status !== 'pending' || pending.creditAwarded) return null;
        if (latest.incidents.some((item) =>
          item.id !== pending.id &&
          item.kind === 'hidden-hill' &&
          item.routeId === pending.routeId &&
          item.status === 'approved' &&
          Math.abs(item.snapshot.progress - pending.snapshot.progress) < 0.15,
        )) {
          return {
            ...latest,
            incidents: latest.incidents.map((item) =>
              item.id === pending.id ? { ...item, status: 'rejected' } : item,
            ),
          };
        }
        return {
          ...latest,
          walletJod: Number((latest.walletJod + review.creditJod).toFixed(2)),
          incidents: latest.incidents.map((item) =>
            item.id === incident.id ? { ...item, status: 'approved', creditAwarded: true } : item,
          ),
          ride: latest.ride.incidentId === incident.id
            ? { ...latest.ride, incidentApproved: true }
            : latest.ride,
          trips: latest.trips.map((trip) =>
            trip.requestId === incident.rideId ? { ...trip, incidentApproved: true } : trip,
          ),
        };
      });
    })();
  }, [commitState]);

  useEffect(() => {
    const pending = state.incidents.filter((incident) =>
      incident.kind === 'hidden-hill' && incident.status === 'pending',
    );
    if (!hydrated || pending.length === 0 || storageError) return;
    const timer = setTimeout(() => {
      pending.forEach((incident) => confirmHillReport(incident.id));
    }, 1400);
    return () => clearTimeout(timer);
  }, [state.incidents, hydrated, storageError, confirmHillReport]);

  const activateRecovery = useCallback(() => {
    void commitState((current) => {
      if (current.ride.status !== 'active' || current.ride.recovered || !current.ride.scooterId || !current.ride.request) return null;
      const scooter = SCOOTERS.find((item) => item.id === current.ride.scooterId);
      if (!scooter) return null;
      const detourRoute = current.ride.walkAndSave
        ? walkAdjustedRoute(ROUTES.B, current.weather === 'wet' ? 5 : 6)
        : ROUTES.B;
      const assessment = assessScooter(
        scooter,
        current.ride.reverseDirection ? { ...detourRoute, elevationGainM: 0 } : detourRoute,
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
          tripEnergyWh: assessment.tripEnergyWh,
          availableEnergyWh: assessment.availableEnergyWh,
          usableEnergyWh: assessment.usableEnergyWh,
        },
      };
    });
  }, [commitState]);

  const finishRide = useCallback((feedback: RideFeedback) => {
    void (async () => {
      const latest = stateRef.current;
      const requestId = latest.ride.request?.id;
      const operatorRequestedZoneA = await mockTerrainFitService.checkZoneADeficitRequest(
        latest.ride.routeId,
        latest.ride.reverseDirection,
        latest.ride.walkAndSave,
      );
      await commitState((current) => {
      if (current.ride.status !== 'active' || current.ride.request?.id !== requestId || !current.ride.scooterId || current.ride.progress < 1) return null;
      const tripId = newId('trip');
      const eligibleAtCompletion = Boolean(eligibleAssessment(
        current,
        current.ride.scooterId,
        current.ride.routeId,
        current.ride.walkAndSave,
        current.ride.reverseDirection,
      ));
      const zoneDeficitEligible =
        operatorRequestedZoneA &&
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
        scooterId: current.ride.scooterId,
        feedback,
        completedAt: Date.now(),
        fareJod: current.ride.fareJod,
        arrivalPercent: Math.max(0, (current.ride.availableEnergyWh - current.ride.tripEnergyWh) / current.ride.usableEnergyWh * 100),
        incidentApproved: current.ride.incidentApproved,
        incidentReported: current.ride.incidentReported,
        uphillPoints,
        startBatteryPercent: current.ride.request?.startingChargePercent ?? 0,
        parkingApproved: false,
        deficitEligible: zoneDeficitEligible,
        requestId: current.ride.request?.id ?? '',
        destinationZone: current.ride.reverseDirection ? 'ASU' : 'SHAFA',
        eligibleAtCompletion,
      };
      const nextRide: RideProgress = {
        ...current.ride,
        status: 'feedback',
        feedback,
        completedRideId: tripId,
      };
      const maintenanceIncident: TerrainIncident | null = feedback === 'broken'
        ? {
            id: newId('maintenance'),
            kind: 'vehicle-maintenance',
            rideId: current.ride.request?.id ?? 'request-unavailable',
            scooterId: current.ride.scooterId,
            routeId: current.ride.routeId,
            status: 'service-required',
            snapshot: {
              latitude: SCOOTERS.find((item) => item.id === current.ride.scooterId)?.latitude ?? 32.0431,
              longitude: SCOOTERS.find((item) => item.id === current.ride.scooterId)?.longitude ?? 35.901,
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
        trips: [trip, ...current.trips],
        incidents: maintenanceIncident ? [maintenanceIncident, ...current.incidents] : current.incidents,
        rewardPoints: current.rewardPoints + uphillPoints,
        brokenScooterIds:
          feedback === 'broken'
            ? [...new Set([...current.brokenScooterIds, current.ride.scooterId])]
            : current.brokenScooterIds,
        ride: nextRide,
      };
      });
    })();
  }, [commitState]);

  const reserveRoute = useCallback(async (routeId: RouteId, _fareJod: number) => {
    if (reservationLock.current) return false;
    reservationLock.current = true;
    try {
      return await commitState((current) => {
        const existing = current.bookings.some((booking) => booking.status === 'booked');
        const fareJod = quotedFare({ ...current, routeId });
        const candidate = SCOOTERS
          .map((scooter) => eligibleAssessment(
            current,
            scooter.id,
            routeId,
            current.walkAndSave,
            current.reverseDirection,
          ))
          .filter((assessment) => assessment !== null)
          .sort((first, second) => second.scooter.motorW - first.scooter.motorW)[0];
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

  const startBooking = useCallback((bookingId: string, scooterId: string) => {
    void commitState((current) => {
      const booking = current.bookings.find((item) => item.id === bookingId);
      if (
        !booking ||
        booking.status !== 'booked' ||
        booking.reservedScooterId !== scooterId ||
        isRideBusy(current)
      ) return null;
      const assessment = eligibleAssessment(
        current,
        scooterId,
        booking.routeId,
        booking.walkAndSave,
        booking.reverseDirection,
        booking.id,
      );
      if (!assessment) return null;
      const scooter = SCOOTERS.find((item) => item.id === scooterId);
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
      };
      return {
        ...current,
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
          tripEnergyWh: assessment.tripEnergyWh,
          availableEnergyWh: assessment.availableEnergyWh,
          usableEnergyWh: assessment.usableEnergyWh,
          walkAndSave: booking.walkAndSave,
          reverseDirection: booking.reverseDirection,
          request,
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
    void (async () => {
      const trip = stateRef.current.trips.find((item) => item.id === rideId);
      if (!trip || trip.parkingApproved || trip.feedback === 'broken') return;
      const approved = await mockTerrainFitService.confirmParking(trip);
      if (!approved) return;
      await commitState((current) => ({
        ...current,
        trips: current.trips.map((item) => item.id === rideId
          ? { ...item, parkingApproved: true }
          : item),
      }));
    })();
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

  const runMaintenanceCheck = useCallback((scooterId: string) => {
    void (async () => {
      const incident = stateRef.current.incidents.find((item) =>
        item.kind === 'vehicle-maintenance' &&
        item.scooterId === scooterId &&
        item.status === 'service-required',
      );
      if (!incident || !(await mockTerrainFitService.completeMaintenanceCheck(incident))) return;
      await commitState((current) => {
        const ticket = current.incidents.find((item) => item.id === incident.id);
        if (!ticket || ticket.status !== 'service-required') return null;
        return {
          ...current,
          incidents: current.incidents.map((item) =>
            item.id === incident.id ? { ...item, status: 'cleared' } : item,
          ),
          brokenScooterIds: current.incidents.some((item) =>
            item.id !== incident.id &&
            item.scooterId === scooterId &&
            item.kind === 'vehicle-maintenance' &&
            item.status === 'service-required',
          )
            ? current.brokenScooterIds
            : current.brokenScooterIds.filter((item) => item !== scooterId),
        };
      });
    })();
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
      requestRide,
      startAssignedRide,
      advanceRide,
      reportHill,
      confirmHillReport,
      activateRecovery,
      finishRide,
      reserveRoute,
      cancelBooking,
      startBooking,
      buyPass,
      claimDeficitReward,
      claimParkingReward,
      answerQuiz,
      confirmParking,
      runMaintenanceCheck,
      resetRide,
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
      requestRide,
      startAssignedRide,
      advanceRide,
      reportHill,
      confirmHillReport,
      activateRecovery,
      finishRide,
      reserveRoute,
      cancelBooking,
      startBooking,
      buyPass,
      claimDeficitReward,
      claimParkingReward,
      answerQuiz,
      confirmParking,
      runMaintenanceCheck,
      resetRide,
    ],
  );

  return <RiderContext.Provider value={value}>{children}</RiderContext.Provider>;
}

export function useRider() {
  const context = useContext(RiderContext);
  if (!context) throw new Error('useRider must be used inside RiderProvider');
  return context;
}
