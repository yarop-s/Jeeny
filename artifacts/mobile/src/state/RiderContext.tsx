import AsyncStorage from '@react-native-async-storage/async-storage';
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

export type Language = 'en' | 'ar';
export type RiderMode = 'instant' | 'route' | 'trips';
export type RideStatus =
  | 'idle'
  | 'requested'
  | 'evaluating'
  | 'assigned'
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
  bookings: Booking[];
  trips: CompletedTrip[];
  brokenScooterIds: string[];
  claimedDeficitRideIds: string[];
  claimedParkingRideIds: string[];
  quizClaimed: boolean;
  walkAndSave: boolean;
  reverseDirection: boolean;
  ride: RideProgress;
}

const STORAGE_KEY = 'jeeny-terrainfit-state-v1';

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
  bookings: [],
  trips: [],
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
  },
};

interface RiderContextValue {
  state: RiderState;
  hydrated: boolean;
  storageError: string | null;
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
  reserveRoute: (routeId: RouteId, fareJod: number) => boolean;
  cancelBooking: (bookingId: string) => void;
  startBooking: (bookingId: string, scooterId: string) => void;
  buyPass: (passType: Exclude<PassType, null>) => boolean;
  claimDeficitReward: (rideId: string) => void;
  claimParkingReward: (rideId: string) => void;
  answerQuiz: (isCorrect: boolean) => void;
  resetRide: () => void;
}

const RiderContext = createContext<RiderContextValue | null>(null);

function newId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function quotedFare(state: RiderState) {
  const baseFare = state.rushHour ? 0.56 : 0.45;
  const passFare = state.passType ? Number((baseFare * 0.6).toFixed(2)) : baseFare;
  return state.walkAndSave ? Number((passFare * 0.7).toFixed(2)) : passFare;
}

export function plannedRoute(state: RiderState, routeId = state.routeId, walking = state.walkAndSave, reverse = state.reverseDirection) {
  const route = walking
    ? walkAdjustedRoute(ROUTES[routeId], state.weather === 'wet' ? 5 : 6)
    : ROUTES[routeId];
  return reverse ? { ...route, elevationGainM: 0 } : route;
}

function eligibleAssessment(state: RiderState, scooterId: string, routeId = state.routeId, walking = state.walkAndSave, reverse = state.reverseDirection) {
  const scooter = SCOOTERS.find((item) => item.id === scooterId);
  if (!scooter || state.brokenScooterIds.includes(scooter.id)) return null;
  const result = assessScooter(scooter, plannedRoute(state, routeId, walking, reverse), state.riderWeightKg, state.weather);
  return result.eligible ? result : null;
}

function isRideBusy(state: RiderState) {
  return ['requested', 'evaluating', 'assigned', 'active'].includes(state.ride.status);
}

export function RiderProvider({ children }: { children: React.ReactNode }) {
  const [state, setStoredState] = useState<RiderState>(INITIAL_STATE);
  const stateRef = useRef(state);
  const setState = useCallback((update: RiderState | ((current: RiderState) => RiderState)) => {
    const next = typeof update === 'function' ? update(stateRef.current) : update;
    stateRef.current = next;
    setStoredState(next);
  }, []);
  const [hydrated, setHydrated] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);
  const writeQueue = useRef(Promise.resolve());
  const reservationLock = useRef(false);
  const passLock = useRef(false);

  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((stored) => {
        if (!mounted) return;
        if (stored) {
          try {
            const parsed = JSON.parse(stored) as Partial<RiderState>;
            setState({
              ...INITIAL_STATE,
              ...parsed,
              ride: { ...INITIAL_STATE.ride, ...parsed.ride },
              bookings: Array.isArray(parsed.bookings) ? parsed.bookings : [],
              trips: Array.isArray(parsed.trips) ? parsed.trips : [],
            });
          } catch {
            setStorageError('Saved data could not be read. Restart the app before making wallet changes.');
            return;
          }
        }
        setHydrated(true);
      })
      .catch(() => {
        if (mounted) setStorageError('Local storage is unavailable. Restart the app to load your wallet safely.');
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (hydrated) {
      writeQueue.current = writeQueue.current
        .then(() => AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state)))
        .catch(() => setStorageError('Changes could not be saved to this device. Keep the app open and retry after storage is available.'));
    }
  }, [hydrated, state]);

  const setLanguage = useCallback((language: Language) => {
    setState((current) => ({ ...current, language }));
  }, []);

  const setRiderWeight = useCallback((weight: number) => {
    setState((current) => ({
      ...current,
      riderWeightKg: Math.min(130, Math.max(45, weight)),
    }));
  }, []);

  const setWeather = useCallback((weather: TerrainWeather) => {
    setState((current) => ({ ...current, weather }));
  }, []);

  const setRoute = useCallback((routeId: RouteId) => {
    setState((current) => isRideBusy(current) ? current : ({ ...current, routeId, walkAndSave: false }));
  }, []);

  const setMode = useCallback((mode: RiderMode) => {
    setState((current) => ({ ...current, mode }));
  }, []);

  const setRushHour = useCallback((rushHour: boolean) => {
    setState((current) => ({ ...current, rushHour }));
  }, []);

  const setWalkAndSave = useCallback((enabled: boolean) => {
    setState((current) => isRideBusy(current) ? current : ({ ...current, walkAndSave: enabled }));
  }, []);

  const setReverseDirection = useCallback((reverseDirection: boolean) => {
    setState((current) => isRideBusy(current) ? current : ({ ...current, reverseDirection }));
  }, []);

  const recoveredRide = useCallback((current: RiderState) => {
    const scooter = SCOOTERS.find((item) => item.id === current.ride.scooterId);
    if (!scooter || current.ride.status !== 'active') return current;
    const detour = assessScooter(scooter, ROUTES.B, current.riderWeightKg, current.weather);
    if (!detour.eligible) return current;
    return { ...current, ride: { ...current.ride, recovered: true, tripEnergyWh: Math.max(current.ride.tripEnergyWh, detour.tripEnergyWh) } };
  }, []);

  useEffect(() => {
    const status = state.ride.status;
    if (status !== 'requested' && status !== 'evaluating') return;
    const timer = setTimeout(() => {
      setState((current) => {
        if (current.ride.status !== status) return current;
        const valid = eligibleAssessment(current, current.ride.scooterId ?? '');
        return { ...current, ride: { ...current.ride, status: !valid ? 'idle' : status === 'requested' ? 'evaluating' : 'assigned' } };
      });
    }, 650);
    return () => clearTimeout(timer);
  }, [state.ride.status, setState]);

  useEffect(() => {
    if (state.ride.status !== 'active' || !hydrated) return;
    const timer = setInterval(() => {
      setState((current) => {
        if (current.ride.status !== 'active') return current;
        const progress = Math.min(1, current.ride.progress + 0.0125);
        const assessment = eligibleAssessment(current, current.ride.scooterId ?? '', current.ride.routeId, current.ride.walkAndSave, current.ride.reverseDirection);
        const recovered = !assessment && !current.ride.recovered ? recoveredRide(current) : current;
        // If no safe detour exists, pause simulated progress instead of
        // continuing to present an unsafe route as certified.
        if (!assessment && !recovered.ride.recovered) return current;
        return { ...recovered, ride: { ...recovered.ride, progress, segment: Math.min(3, Math.floor(progress * 3)) } };
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [state.ride.status, hydrated, setState, recoveredRide]);

  const requestRide = useCallback((scooterId: string) => {
    if (!hydrated || storageError || isRideBusy(stateRef.current)) return;
    const assessment = eligibleAssessment(stateRef.current, scooterId);
    if (!assessment || stateRef.current.walletJod < quotedFare(stateRef.current)) return;
    setState((current) => ({
      ...current,
      ride: {
        ...INITIAL_STATE.ride,
        status: 'requested',
        scooterId,
        routeId: current.routeId,
        fareJod: quotedFare(current),
        tripEnergyWh: assessment.tripEnergyWh,
        availableEnergyWh: assessment.availableEnergyWh,
        usableEnergyWh: assessment.usableEnergyWh,
        walkAndSave: current.walkAndSave,
        reverseDirection: current.reverseDirection,
      },
    }));
  }, [hydrated, storageError]);

  const startAssignedRide = useCallback(() => {
    setState((current) =>
      current.ride.status === 'assigned' && !storageError &&
      eligibleAssessment(current, current.ride.scooterId ?? '') &&
      current.walletJod >= current.ride.fareJod
        ? {
            ...current,
            walletJod: Number((current.walletJod - current.ride.fareJod).toFixed(2)),
            ride: { ...current.ride, status: 'active', segment: 0 },
          }
        : current,
    );
  }, [storageError]);

  const advanceRide = useCallback(() => {
    setState((current) => current.ride.status !== 'active' ? current : ({
      ...current,
      ride: {
        ...current.ride,
        segment: Math.min(3, current.ride.segment + 1),
        progress: Math.min(1, current.ride.progress + 1 / 3 + 0.001),
      },
    }));
  }, []);

  const reportHill = useCallback(() => {
    setState((current) => current.ride.status !== 'active' ? current : ({
      ...current,
      ride: { ...current.ride, incidentReported: true },
    }));
  }, []);

  const confirmHillReport = useCallback(() => {
    setState((current) => {
      if (!current.ride.incidentReported || current.ride.incidentApproved || current.ride.status !== 'active' || storageError) {
        return current;
      }
      return {
        ...current,
        walletJod: Number((current.walletJod + 0.75).toFixed(2)),
        ride: { ...current.ride, incidentApproved: true },
      };
    });
  }, [storageError]);

  const activateRecovery = useCallback(() => {
    setState(recoveredRide);
  }, [recoveredRide]);

  const finishRide = useCallback((feedback: RideFeedback) => {
    setState((current) => {
      if (current.ride.status !== 'active' || !current.ride.scooterId || current.ride.progress < 1) {
        return current;
      }
      const tripId = newId('trip');
      const uphillPoints = feedback === 'broken' || current.ride.reverseDirection || current.ride.walkAndSave ? 0 : 10;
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
      };
      const nextRide: RideProgress = {
        ...current.ride,
        status: 'feedback',
        feedback,
        completedRideId: tripId,
      };
      return {
        ...current,
        trips: [trip, ...current.trips],
        rewardPoints: current.rewardPoints + uphillPoints,
        brokenScooterIds:
          feedback === 'broken'
            ? [...new Set([...current.brokenScooterIds, current.ride.scooterId])]
            : current.brokenScooterIds,
        ride: nextRide,
      };
    });
  }, []);

  const reserveRoute = useCallback(
    (routeId: RouteId, fareJod: number) => {
      if (reservationLock.current) return false;
      const latest = stateRef.current;
      const existing = latest.bookings.some((booking) => booking.status === 'booked');
      fareJod = quotedFare(latest);
      const safe = SCOOTERS.some((scooter) => eligibleAssessment(latest, scooter.id, routeId));
      if (existing || !safe || isRideBusy(latest) || latest.walletJod < fareJod || !hydrated || storageError) return false;
      reservationLock.current = true;
      setTimeout(() => {
        reservationLock.current = false;
      }, 350);
      const booking: Booking = {
        id: newId('booking'),
        routeId,
        fareJod,
        status: 'booked',
        createdAt: Date.now(),
        walkAndSave: latest.walkAndSave,
        reverseDirection: latest.reverseDirection,
      };
      setState((current) => ({
        ...current,
        walletJod: Number((current.walletJod - fareJod).toFixed(2)),
        bookings: [booking, ...current.bookings],
      }));
      return true;
    },
    [hydrated, storageError],
  );

  const cancelBooking = useCallback((bookingId: string) => {
    setState((current) => {
      const booking = current.bookings.find((item) => item.id === bookingId);
      if (!booking || booking.status !== 'booked') return current;
      return {
        ...current,
        walletJod: Number((current.walletJod + booking.fareJod).toFixed(2)),
        bookings: current.bookings.map((item) =>
          item.id === bookingId ? { ...item, status: 'cancelled' } : item,
        ),
      };
    });
  }, []);

  const startBooking = useCallback((bookingId: string, scooterId: string) => {
    if (!hydrated || storageError) return;
    setState((current) => {
      const booking = current.bookings.find((item) => item.id === bookingId);
      if (!booking || booking.status !== 'booked' || isRideBusy(current)) return current;
      const assessment = eligibleAssessment(current, scooterId, booking.routeId, booking.walkAndSave, booking.reverseDirection);
      if (!assessment) return current;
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
        },
      };
    });
  }, [hydrated, storageError]);

  const buyPass = useCallback(
    (passType: Exclude<PassType, null>) => {
      const latest = stateRef.current;
      if (passLock.current || latest.passType) return false;
      const cost = passType === 'weekly' ? 1.25 : 2.45;
      if (latest.walletJod < cost || !hydrated || storageError) return false;
      passLock.current = true;
      setTimeout(() => {
        passLock.current = false;
      }, 350);
      setState((current) => ({
        ...current,
        walletJod: Number((current.walletJod - cost).toFixed(2)),
        passType,
      }));
      return true;
    },
    [hydrated, storageError],
  );

  const claimDeficitReward = useCallback((rideId: string) => {
    setState((current) => {
      const trip = current.trips.find((item) => item.id === rideId);
      if (
        !trip ||
        trip.feedback === 'broken' || trip.routeId !== 'A' ||
        current.claimedDeficitRideIds.includes(rideId)
      ) {
        return current;
      }
      return {
        ...current,
        rewardPoints: current.rewardPoints + 10,
        claimedDeficitRideIds: [...current.claimedDeficitRideIds, rideId],
      };
    });
  }, []);

  const claimParkingReward = useCallback((rideId: string) => {
    setState((current) => {
      const trip = current.trips.find((item) => item.id === rideId);
      if (
        !trip ||
        trip.feedback === 'broken' ||
        current.claimedParkingRideIds.includes(rideId)
      ) {
        return current;
      }
      return {
        ...current,
        rewardPoints: current.rewardPoints + 5,
        claimedParkingRideIds: [...current.claimedParkingRideIds, rideId],
      };
    });
  }, []);

  const answerQuiz = useCallback((isCorrect: boolean) => {
    setState((current) => {
      if (!isCorrect || current.quizClaimed) return current;
      return {
        ...current,
        rewardPoints: current.rewardPoints + 10,
        quizClaimed: true,
      };
    });
  }, []);

  const resetRide = useCallback(() => {
    setState((current) => current.ride.status === 'feedback' ? { ...current, ride: INITIAL_STATE.ride } : current);
  }, []);

  const value = useMemo<RiderContextValue>(
    () => ({
      state,
      hydrated,
      storageError,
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
      resetRide,
    }),
    [
      state,
      hydrated,
      storageError,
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
