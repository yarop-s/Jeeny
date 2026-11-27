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
import type { RouteId, TerrainWeather } from '@/engine/physics';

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
}

export interface CompletedTrip {
  id: string;
  routeId: RouteId;
  scooterId: string;
  feedback: RideFeedback;
  completedAt: number;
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
  },
};

interface RiderContextValue {
  state: RiderState;
  hydrated: boolean;
  setLanguage: (language: Language) => void;
  setRiderWeight: (weight: number) => void;
  setWeather: (weather: TerrainWeather) => void;
  setRoute: (routeId: RouteId) => void;
  setMode: (mode: RiderMode) => void;
  setRushHour: (rushHour: boolean) => void;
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
}

const RiderContext = createContext<RiderContextValue | null>(null);

function newId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function RiderProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<RiderState>(INITIAL_STATE);
  const [hydrated, setHydrated] = useState(false);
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
            setState(INITIAL_STATE);
          }
        }
        setHydrated(true);
      })
      .catch(() => {
        if (mounted) setHydrated(true);
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (hydrated) {
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state)).catch(() => {
        // Keep the in-memory ride usable if local storage becomes unavailable.
      });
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
    setState((current) => ({ ...current, routeId }));
  }, []);

  const setMode = useCallback((mode: RiderMode) => {
    setState((current) => ({ ...current, mode }));
  }, []);

  const setRushHour = useCallback((rushHour: boolean) => {
    setState((current) => ({ ...current, rushHour }));
  }, []);

  const requestRide = useCallback((scooterId: string) => {
    setState((current) => ({
      ...current,
      ride: {
        ...INITIAL_STATE.ride,
        status: 'evaluating',
        scooterId,
      },
    }));
    setTimeout(() => {
      setState((current) =>
        current.ride.status === 'evaluating'
          ? {
              ...current,
              ride: { ...current.ride, status: 'assigned' },
            }
          : current,
      );
    }, 900);
  }, []);

  const startAssignedRide = useCallback(() => {
    setState((current) =>
      current.ride.status === 'assigned'
        ? {
            ...current,
            ride: { ...current.ride, status: 'active', segment: 0 },
          }
        : current,
    );
  }, []);

  const advanceRide = useCallback(() => {
    setState((current) => ({
      ...current,
      ride: {
        ...current.ride,
        segment: Math.min(3, current.ride.segment + 1),
      },
    }));
  }, []);

  const reportHill = useCallback(() => {
    setState((current) => ({
      ...current,
      ride: { ...current.ride, incidentReported: true },
    }));
  }, []);

  const confirmHillReport = useCallback(() => {
    setState((current) => {
      if (!current.ride.incidentReported || current.ride.incidentApproved) {
        return current;
      }
      return {
        ...current,
        walletJod: Number((current.walletJod + 0.75).toFixed(2)),
        ride: { ...current.ride, incidentApproved: true },
      };
    });
  }, []);

  const activateRecovery = useCallback(() => {
    setState((current) => ({
      ...current,
      ride: { ...current.ride, recovered: true },
    }));
  }, []);

  const finishRide = useCallback((feedback: RideFeedback) => {
    setState((current) => {
      if (current.ride.status !== 'active' || !current.ride.scooterId) {
        return current;
      }
      const tripId = newId('trip');
      const trip: CompletedTrip = {
        id: tripId,
        routeId: current.routeId,
        scooterId: current.ride.scooterId,
        feedback,
        completedAt: Date.now(),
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
        rewardPoints: current.rewardPoints + (feedback === 'broken' ? 0 : 10),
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
      const existing = state.bookings.some((booking) => booking.status === 'booked');
      if (existing || state.walletJod < fareJod || !hydrated) return false;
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
      };
      setState((current) => ({
        ...current,
        walletJod: Number((current.walletJod - fareJod).toFixed(2)),
        bookings: [booking, ...current.bookings],
      }));
      return true;
    },
    [hydrated, state.bookings, state.walletJod],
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
    setState((current) => {
      const booking = current.bookings.find((item) => item.id === bookingId);
      if (!booking || booking.status !== 'booked') return current;
      return {
        ...current,
        routeId: booking.routeId,
        bookings: current.bookings.map((item) =>
          item.id === bookingId ? { ...item, status: 'started' } : item,
        ),
        ride: {
          ...INITIAL_STATE.ride,
          status: 'active',
          scooterId,
          prepaid: true,
        },
      };
    });
  }, []);

  const buyPass = useCallback(
    (passType: Exclude<PassType, null>) => {
      if (passLock.current || state.passType) return false;
      const cost = passType === 'weekly' ? 1.25 : 2.45;
      if (state.walletJod < cost || !hydrated) return false;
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
    [hydrated, state.passType, state.walletJod],
  );

  const claimDeficitReward = useCallback((rideId: string) => {
    setState((current) => {
      const trip = current.trips.find((item) => item.id === rideId);
      if (
        !trip ||
        trip.feedback === 'broken' ||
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

  const value = useMemo<RiderContextValue>(
    () => ({
      state,
      hydrated,
      setLanguage,
      setRiderWeight,
      setWeather,
      setRoute,
      setMode,
      setRushHour,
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
    }),
    [
      state,
      hydrated,
      setLanguage,
      setRiderWeight,
      setWeather,
      setRoute,
      setMode,
      setRushHour,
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
    ],
  );

  return <RiderContext.Provider value={value}>{children}</RiderContext.Provider>;
}

export function useRider() {
  const context = useContext(RiderContext);
  if (!context) throw new Error('useRider must be used inside RiderProvider');
  return context;
}
