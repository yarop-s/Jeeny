import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import {
  RiderProvider,
  useRider,
  fareQuote,
  type RiderState,
} from './RiderContext';

type RiderContextValue = ReturnType<typeof useRider>;

const STORAGE_KEY = 'jeeny-terrainfit-state-v1';
const storedValues = new Map<string, string>();
const cases: Array<{ name: string; run: () => Promise<void> }> = [];
const assert = {
  ok(value: unknown, message: string): asserts value {
    if (!value) throw new Error(message);
  },
  equal(actual: unknown, expected: unknown) {
    if (!Object.is(actual, expected)) {
      throw new Error(`Expected ${String(actual)} to equal ${String(expected)}`);
    }
  },
  deepEqual(actual: unknown, expected: unknown) {
    if (JSON.stringify(actual) !== JSON.stringify(expected)) {
      throw new Error(`Expected ${JSON.stringify(actual)} to deeply equal ${JSON.stringify(expected)}`);
    }
  },
};

function test(name: string, run: () => Promise<void>) {
  cases.push({ name, run });
}

const testStorage = AsyncStorage as unknown as {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
};

testStorage.getItem = async (key) => storedValues.get(key) ?? null;
testStorage.setItem = async (key, value) => {
  storedValues.set(key, value);
};

let renderer: ReactTestRenderer | null = null;
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

function ContextCapture({ onValue }: { onValue: (value: RiderContextValue) => void }) {
  onValue(useRider());
  return null;
}

async function mountProvider(seed?: Partial<RiderState>) {
  let value: RiderContextValue | undefined;
  if (seed) storedValues.set(STORAGE_KEY, JSON.stringify({ walletJod: 3.25, ...seed }));

  await act(async () => {
    renderer = create(
      <RiderProvider>
        <ContextCapture onValue={(next) => { value = next; }} />
      </RiderProvider>,
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

  if (!value?.hydrated) throw new Error('Provider should finish loading isolated test storage');
  if (value.storageError) throw new Error(value.storageError);
  return () => {
    if (!value) throw new Error('Provider context should be available');
    return value;
  };
}

async function flushPersistence() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

test('rapid reservation taps create one booking and one simulated debit', async () => {
  const getContext = await mountProvider();
  const initialWallet = getContext().state.walletJod;

  await act(async () => {
    const first = getContext().reserveRoute('A', fareQuote(getContext().state).fareJod, Date.now() + 86_400_000);
    const second = getContext().reserveRoute('A', fareQuote(getContext().state).fareJod, Date.now() + 86_400_000);
    assert.equal(await first, true);
    assert.equal(await second, false);
  });

  assert.equal(getContext().state.bookings.length, 1);
  assert.equal(getContext().state.walletJod, Number((initialWallet - getContext().state.bookings[0].fareJod).toFixed(2)));
});

test('a reserved booking and its debit survive provider reload', async () => {
  let getContext = await mountProvider();
  const initialWallet = getContext().state.walletJod;
  await act(async () => {
    assert.equal(await getContext().reserveRoute('A', fareQuote(getContext().state).fareJod, Date.now() + 86_400_000), true);
  });
  const savedBooking = getContext().state.bookings[0];
  if (!savedBooking) throw new Error('Booking should exist after reservation');
  await flushPersistence();

  await act(async () => renderer?.unmount());
  renderer = null;
  getContext = await mountProvider();

  assert.equal(getContext().state.bookings.length, 1);
  assert.deepEqual(getContext().state.bookings[0], savedBooking);
  assert.equal(getContext().state.walletJod, Number((initialWallet - savedBooking.fareJod).toFixed(2)));
});

test('repeated cancellation refunds a booking only once', async () => {
  const getContext = await mountProvider();
  const initialWallet = getContext().state.walletJod;
  await act(async () => {
    assert.equal(await getContext().reserveRoute('A', fareQuote(getContext().state).fareJod, Date.now() + 86_400_000), true);
  });
  const bookingId = getContext().state.bookings[0].id;

  await act(async () => {
    getContext().cancelBooking(bookingId);
    getContext().cancelBooking(bookingId);
  });

  assert.equal(getContext().state.walletJod, initialWallet);
  assert.equal(getContext().state.bookings[0].status, 'cancelled');
});

test('starting a prepaid booking does not charge the wallet again', async () => {
  const getContext = await mountProvider();
  await act(async () => {
    assert.equal(await getContext().reserveRoute('A', fareQuote(getContext().state).fareJod, Date.now() + 86_400_000), true);
  });
  const bookingId = getContext().state.bookings[0].id;
  const afterReservation = getContext().state.walletJod;

  await act(async () => {
    getContext().startBooking(bookingId, 'B');
    getContext().startBooking(bookingId, 'B');
  });

  assert.equal(getContext().state.walletJod, afterReservation);
  assert.equal(getContext().state.ride.status, 'active');
  assert.equal(getContext().state.ride.prepaid, true);
  assert.equal(getContext().state.bookings[0].status, 'started');
});

test('rapid pass purchase taps debit the weekly pass price once', async () => {
  const getContext = await mountProvider();
  const initialWallet = getContext().state.walletJod;

  await act(async () => {
    const first = getContext().buyPass('weekly');
    const second = getContext().buyPass('weekly');
    assert.equal(await first, true);
    assert.equal(await second, false);
  });

  assert.equal(getContext().state.passType, 'weekly');
  assert.equal(getContext().state.walletJod, Number((initialWallet - 1.25).toFixed(2)));
});

test('rider cannot review an incident, release a scooter, or award report credit', async () => {
  const initialWallet = 2;
  const getContext = await mountProvider({
    walletJod: initialWallet,
    ride: {
      status: 'active',
      scooterId: 'B',
      incidentReported: true,
      incidentId: 'test-pending-hill',
    } as RiderState['ride'],
    incidents: [{
      id: 'test-pending-hill', kind: 'hidden-hill', rideId: 'test-request',
      scooterId: 'B', routeId: 'A', status: 'pending', creditAwarded: false, createdAt: 1,
      snapshot: { latitude: 32.0435, longitude: 35.9012, progress: 0.5, batteryPercent: 45,
        tripEnergyWh: 19.6, riderWeightKg: 75, weather: 'dry', capturedAt: 1 },
    }],
  });

  assert.equal('confirmHillReport' in getContext(), false);
  assert.equal('runMaintenanceCheck' in getContext(), false);
  assert.equal(getContext().state.walletJod, initialWallet);
  assert.equal(getContext().state.ride.incidentApproved, false);
  assert.equal(getContext().state.incidents[0].status, 'pending');
});

test('each eligible ride can claim each available reward only once', async () => {
  const ride = {
    id: 'isolated-eligible-ride',
    routeId: 'A',
    scooterId: 'B',
    feedback: 'smooth',
    completedAt: 1,
    fareJod: 0.45,
    arrivalPercent: 30,
    incidentApproved: false,
    incidentReported: false,
    uphillPoints: 0,
    startBatteryPercent: 48,
    parkingApproved: true,
    deficitEligible: true,
    requestId: 'isolated-request',
    destinationZone: 'SHAFA',
    eligibleAtCompletion: true,
  } as const;
  const getContext = await mountProvider({
    trips: [ride],
    rewardPoints: 0,
  });

  await act(async () => {
    getContext().claimDeficitReward(ride.id);
    getContext().claimDeficitReward(ride.id);
    getContext().claimParkingReward(ride.id);
    getContext().claimParkingReward(ride.id);
  });
  await flushPersistence();

  assert.equal(getContext().state.rewardPoints, 15);
  assert.deepEqual(getContext().state.claimedDeficitRideIds, [ride.id]);
  assert.deepEqual(getContext().state.claimedParkingRideIds, [ride.id]);
});

test('starting an assigned ride twice debits the fare once', async () => {
  const getContext = await mountProvider({
    ride: {
      status: 'assigned',
      scooterId: 'B',
      segment: 0,
      incidentReported: false,
      incidentApproved: false,
      recovered: false,
      feedback: null,
      completedRideId: null,
      prepaid: false,
      routeId: 'A',
      fareJod: 0.45,
      tripEnergyWh: 0,
      availableEnergyWh: 0,
      usableEnergyWh: 1,
      walkAndSave: false,
      reverseDirection: false,
      progress: 0,
      request: null,
      incidentId: null,
      pickupEtaMinutes: 2,
    },
  });
  const initialWallet = getContext().state.walletJod;
  assert.equal(getContext().state.ride.status, 'assigned');
  const fare = getContext().state.ride.fareJod;

  await act(async () => {
    getContext().startAssignedRide();
    getContext().startAssignedRide();
  });

  assert.equal(getContext().state.walletJod, Number((initialWallet - fare).toFixed(2)));
  assert.equal(getContext().state.ride.status, 'active');
});

async function runTests() {
  for (const testCase of cases) {
    storedValues.clear();
    try {
      await testCase.run();
      console.log(`✔ ${testCase.name}`);
    } finally {
      if (renderer) {
        await act(async () => renderer?.unmount());
        renderer = null;
      }
    }
  }
  console.log(`Passed ${cases.length} wallet and booking regression checks.`);
}

void runTests().catch((error: unknown) => {
  console.error(error);
  throw error;
});
