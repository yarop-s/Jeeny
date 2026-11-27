const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
const modules = new Map();
let activeHarness;
const depsEqual = (a, b) => a && b && a.length === b.length && a.every((value, i) => Object.is(value, b[i]));

// Exercise the actual provider and repository without a native device runtime.
// This harness supplies hooks, a clock, and storage; all rider transitions are
// the production implementations, not copies of their business rules.
const React = {
  createContext: () => ({ current: null }),
  createElement(type, props) {
    if (type?.context) type.context.current = props.value;
    return { type, props };
  },
  useContext: (context) => context.current,
  useState(initial) {
    const harness = activeHarness;
    const index = harness.cursor++;
    if (!(index in harness.slots)) harness.slots[index] = typeof initial === 'function' ? initial() : initial;
    return [harness.slots[index], (update) => {
      harness.slots[index] = typeof update === 'function' ? update(harness.slots[index]) : update;
      harness.dirty = true;
    }];
  },
  useRef(initial) {
    const harness = activeHarness;
    const index = harness.cursor++;
    if (!(index in harness.slots)) harness.slots[index] = { current: initial };
    return harness.slots[index];
  },
  useCallback(callback, deps) {
    const harness = activeHarness;
    const index = harness.cursor++;
    if (!harness.slots[index] || !depsEqual(harness.slots[index].deps, deps)) {
      harness.slots[index] = { value: callback, deps };
    }
    return harness.slots[index].value;
  },
  useMemo(callback, deps) {
    const harness = activeHarness;
    const index = harness.cursor++;
    if (!harness.slots[index] || !depsEqual(harness.slots[index].deps, deps)) {
      harness.slots[index] = { value: callback(), deps };
    }
    return harness.slots[index].value;
  },
  useEffect(callback, deps) {
    const harness = activeHarness;
    const index = harness.cursor++;
    const previous = harness.slots[index];
    if (!previous || !depsEqual(previous.deps, deps)) {
      harness.effects.push(() => {
        previous?.cleanup?.();
        harness.slots[index] = { deps, cleanup: callback() };
      });
    }
  },
};
const createContext = React.createContext;
React.createContext = () => {
  const context = createContext();
  context.Provider = { context };
  return context;
};

let clock = 0;
let nextTimer = 0;
const timers = new Map();
const fakeSetTimeout = (callback, delay, interval = false) => {
  const id = ++nextTimer;
  timers.set(id, { callback, due: clock + delay, delay, interval });
  return id;
};
function load(relativeFile) {
  const filename = path.resolve(root, relativeFile);
  if (modules.has(filename)) return modules.get(filename).exports;
  const module = { exports: {} };
  modules.set(filename, module);
  const source = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, esModuleInterop: true },
  }).outputText;
  const localRequire = (id) => {
    if (id === 'react') return React;
    if (id === '@react-native-async-storage/async-storage') {
      return { getItem: async () => null, setItem: async () => {} };
    }
    if (id.startsWith('@/')) {
      const base = id.slice(2);
      const extension = ['.ts', '.tsx'].find((ext) => fs.existsSync(path.join(root, base + ext)));
      return load(base + extension);
    }
    return require(id);
  };
  const sandbox = {
    module, exports: module.exports, require: localRequire, console,
    setTimeout: fakeSetTimeout,
    clearTimeout: (id) => timers.delete(id),
    setInterval: (callback, delay) => fakeSetTimeout(callback, delay, true),
    clearInterval: (id) => timers.delete(id),
  };
  vm.runInNewContext(source, sandbox, { filename });
  return module.exports;
}

const rider = load('src/state/RiderContext.tsx');
const physics = load('src/engine/physics.ts');
const services = load('src/services/terrainfitRepository.ts');

class Harness {
  constructor(stored = null) {
    this.slots = [];
    this.effects = [];
    this.dirty = true;
    this.saved = stored;
    this.failSave = false;
    this.repository = {
      load: async () => this.saved === null ? null : JSON.parse(JSON.stringify(this.saved)),
      save: async (state) => {
        if (this.failSave) throw new Error('Simulated disk failure');
        this.saved = JSON.parse(JSON.stringify(state));
      },
    };
  }
  render() {
    activeHarness = this;
    this.cursor = 0;
    this.dirty = false;
    rider.RiderProvider({ children: null, repository: this.repository });
    this.value = rider.useRider();
    this.effects.splice(0).forEach((effect) => effect());
  }
  async settle() {
    for (let i = 0; i < 120; i++) {
      await Promise.resolve();
      if (this.dirty) this.render();
    }
    return this.value;
  }
  async act(name, ...args) {
    this.value[name](...args);
    await this.settle();
    return this.value.state;
  }
  async tick(ms) {
    const end = clock + ms;
    for (;;) {
      const upcoming = [...timers.entries()].filter(([, timer]) => timer.due <= end).sort((a, b) => a[1].due - b[1].due)[0];
      if (!upcoming) break;
      const [id, timer] = upcoming;
      clock = timer.due;
      if (timer.interval) timer.due += timer.delay;
      else timers.delete(id);
      timer.callback();
      await this.settle();
    }
    clock = end;
    await this.settle();
  }
  destroy() {
    this.slots.forEach((slot) => slot?.cleanup?.());
    timers.clear();
  }
}

let checks = 0;
function check(name, callback) {
  callback();
  checks++;
  console.log(`PASS ${name}`);
}

async function fresh(stored) {
  const harness = new Harness(stored);
  harness.render();
  await harness.settle();
  return harness;
}

async function assigned(harness) {
  await harness.act('requestRide', 'B');
  assert.equal(harness.value.state.ride.status, 'requested');
  await harness.tick(650);
  assert.equal(harness.value.state.ride.status, 'evaluating');
  await harness.tick(650);
  assert.equal(harness.value.state.ride.status, 'assigned');
}

async function finish(harness, feedback) {
  await harness.act('advanceRide');
  await harness.act('advanceRide');
  await harness.act('advanceRide');
  await harness.act('finishRide', feedback);
}

(async () => {
  const benchmark = physics.assessScooter(physics.SCOOTERS[1], physics.ROUTES.A, 75, 'dry');
  check('calibrated dry benchmark and five hard gates', () => {
    assert.equal(benchmark.availableEnergyWh, 138.24);
    assert.ok(Math.abs(benchmark.tripEnergyWh - 19.6) < 0.01);
    assert.ok(Math.abs(benchmark.remainingEnergyWh - 118.64) < 0.02);
    assert.equal(benchmark.reserveEnergyWh, 57.6);
    assert.ok(Math.abs(benchmark.arrivalPercent - 41.19) < 0.05);
    assert.equal(benchmark.gates.length, 5);
    assert.equal(benchmark.eligible, true);
    assert.equal(physics.assessScooter(physics.SCOOTERS[0], physics.ROUTES.A, 75, 'dry').eligible, false);
    assert.equal(physics.assessScooter(physics.SCOOTERS[1], physics.ROUTES.A, 110, 'dry').eligible, true);
    assert.equal(physics.assessScooter(physics.SCOOTERS[1], physics.ROUTES.A, 75, 'wet').eligible, false);
    assert.equal(physics.assessScooter({ ...physics.SCOOTERS[1], specificationsVerified: false }, physics.ROUTES.A, 75, 'dry').eligible, false);
  });

  let h = await fresh();
  check('English first launch and initial wallet', () => {
    assert.equal(h.value.state.language, 'en');
    assert.equal(h.value.state.walletJod, 3.25);
    assert.equal(h.value.hydrated, true);
  });
  await h.act('setLanguage', 'ar');
  await h.act('setRoute', 'B');
  const routeBEnergy = physics.calculateTripEnergyWh(75, rider.plannedRoute(h.value.state));
  await h.act('setReverseDirection', true);
  check('route change and direction swap recalculate', () => {
    assert.equal(h.value.state.routeId, 'B');
    assert.equal(rider.plannedRoute(h.value.state).elevationGainM, 0);
    assert.ok(physics.calculateTripEnergyWh(75, rider.plannedRoute(h.value.state)) < routeBEnergy);
  });
  const savedLanguage = h.saved;
  h.destroy();
  h = await fresh(savedLanguage);
  check('explicit Arabic selection survives reload', () => assert.equal(h.value.state.language, 'ar'));
  await h.act('setRoute', 'A');
  await h.act('setReverseDirection', false);
  await assigned(h);
  const exactRequest = h.value.state.ride.request;
  h.value.startAssignedRide();
  h.value.startAssignedRide();
  await h.settle();
  check('assignment freezes exact unit, route, fare and charges once', () => {
    assert.equal(h.value.state.ride.request.id, exactRequest.id);
    assert.equal(h.value.state.ride.scooterId, 'B');
    assert.equal(h.value.state.ride.routeId, 'A');
    assert.equal(h.value.state.walletJod, 2.8);
    assert.equal(h.value.state.ride.fareJod, 0.45);
  });
  await h.act('advanceRide');
  h.value.reportHill();
  h.value.reportHill();
  await h.settle();
  check('hill report stores one pending telemetry snapshot', () => {
    assert.equal(h.value.state.incidents.length, 1);
    assert.equal(h.value.state.incidents[0].status, 'pending');
    assert.ok(h.value.state.incidents[0].snapshot.progress > 0);
    assert.equal(h.value.state.walletJod, 2.8);
  });
  await h.tick(1400);
  h.value.confirmHillReport();
  h.value.confirmHillReport();
  await h.settle();
  check('operator review credits a new report once', () => {
    assert.equal(h.value.state.walletJod, 3.55);
    assert.equal(h.value.state.incidents[0].status, 'approved');
    assert.equal(h.value.state.incidents[0].creditAwarded, true);
  });
  await finish(h, 'smooth');
  const completed = h.value.state.trips[0];
  check('completion stores fare, battery and uphill reward once', () => {
    assert.equal(h.value.state.trips.length, 1);
    assert.equal(completed.fareJod, 0.45);
    assert.equal(completed.startBatteryPercent, 48);
    assert.ok(completed.arrivalPercent > 41 && completed.arrivalPercent < 42);
    assert.equal(h.value.state.rewardPoints, 10);
    assert.equal(completed.deficitEligible, true);
  });
  await h.act('claimParkingReward', completed.id);
  check('parking reward requires operator confirmation', () => assert.equal(h.value.state.rewardPoints, 10));
  await h.act('confirmParking', completed.id);
  h.value.claimParkingReward(completed.id);
  h.value.claimParkingReward(completed.id);
  h.value.claimDeficitReward(completed.id);
  h.value.claimDeficitReward(completed.id);
  h.value.answerQuiz(true);
  h.value.answerQuiz(true);
  await h.settle();
  check('parking, deficit and quiz rewards are one-time', () => {
    assert.equal(h.value.state.rewardPoints, 35);
    assert.equal(h.value.state.claimedParkingRideIds.length, 1);
    assert.equal(h.value.state.claimedDeficitRideIds.length, 1);
  });
  const savedTrip = h.saved;
  h.destroy();
  h = await fresh(savedTrip);
  check('trip, report, reward claims and wallet survive reload', () => {
    assert.equal(h.value.state.trips[0].id, completed.id);
    assert.equal(h.value.state.incidents[0].status, 'approved');
    assert.equal(h.value.state.rewardPoints, 35);
    assert.equal(h.value.state.walletJod, 3.55);
  });
  await h.act('resetRide');
  await assigned(h);
  await h.act('startAssignedRide');
  await h.act('advanceRide');
  await h.act('reportHill');
  const balanceBeforeDuplicateReview = h.value.state.walletJod;
  await h.tick(1400);
  check('a report of the same hill on another ride does not earn new credit', () => {
    assert.equal(h.value.state.walletJod, balanceBeforeDuplicateReview);
    assert.equal(h.value.state.incidents[0].status, 'rejected');
  });
  h.destroy();

  h = await fresh();
  h.value.reserveRoute('A', 0.01);
  h.value.reserveRoute('A', 0.01);
  await h.settle();
  const booking = h.value.state.bookings[0];
  check('reservation locks exact unit and ignores caller-supplied fare', () => {
    assert.equal(h.value.state.walletJod, 2.8);
    assert.equal(h.value.state.bookings.length, 1);
    assert.equal(booking.fareJod, 0.45);
    assert.equal(booking.reservedScooterId, 'B');
  });
  await h.act('requestRide', 'B');
  check('reserved unit cannot be dispatched again', () => assert.equal(h.value.state.ride.status, 'idle'));
  h.value.cancelBooking(booking.id);
  h.value.cancelBooking(booking.id);
  await h.settle();
  check('cancellation refunds once and releases unit', () => {
    assert.equal(h.value.state.walletJod, 3.25);
    assert.equal(h.value.state.bookings[0].status, 'cancelled');
  });
  await h.act('reserveRoute', 'A', 0.45);
  const prepaid = h.value.state.bookings[0];
  await h.act('buyPass', 'weekly');
  await h.act('startBooking', prepaid.id, 'A');
  check('prepaid booking refuses a different scooter', () => assert.equal(h.value.state.ride.status, 'idle'));
  await h.act('startBooking', prepaid.id, 'B');
  await h.act('startBooking', prepaid.id, 'B');
  check('prepaid start preserves booking terms and does not charge twice', () => {
    assert.equal(h.value.state.ride.status, 'active');
    assert.equal(h.value.state.ride.prepaid, true);
    assert.equal(h.value.state.ride.fareJod, 0.45);
    assert.equal(h.value.state.walletJod, 1.55);
  });
  await finish(h, 'broken');
  const brokenTrip = h.value.state.trips[0];
  await h.act('claimDeficitReward', brokenTrip.id);
  await h.act('confirmParking', brokenTrip.id);
  await h.act('claimParkingReward', brokenTrip.id);
  check('broken ride creates maintenance ticket and earns no safe-trip points', () => {
    assert.equal(h.value.state.rewardPoints, 0);
    assert.ok(h.value.state.brokenScooterIds.includes('B'));
    assert.equal(h.value.state.incidents[0].status, 'service-required');
    assert.equal(h.value.state.trips[0].feedback, 'broken');
  });
  await h.act('resetRide');
  await h.act('requestRide', 'B');
  check('grounded unit cannot be dispatched', () => assert.equal(h.value.state.ride.status, 'idle'));
  await h.act('runMaintenanceCheck', 'B');
  check('simulated maintenance check is required before release', () => {
    assert.equal(h.value.state.brokenScooterIds.length, 0);
    assert.equal(h.value.state.incidents[0].status, 'cleared');
  });
  h.destroy();

  h = await fresh();
  h.value.buyPass('weekly');
  h.value.buyPass('monthly');
  await h.settle();
  check('subscription purchase is charged once', () => {
    assert.equal(h.value.state.walletJod, 2);
    assert.equal(h.value.state.passType, 'weekly');
    assert.equal(rider.quotedFare(h.value.state), 0.27);
  });
  await h.act('setRushHour', true);
  check('lecture rush subscription fare rounds to 0.34 JOD', () => assert.equal(rider.quotedFare(h.value.state), 0.34));
  await h.act('setRushHour', false);
  await h.act('setWalkAndSave', true);
  check('walking distance derives from profile and re-evaluates route', () => {
    assert.equal(physics.calculateWalkMeters(physics.ROUTES.A, 6), 400);
    assert.equal(rider.plannedRoute(h.value.state).gradePct, 0);
    assert.ok(Math.abs(rider.plannedRoute(h.value.state).distanceKm - 0.8) < 0.001);
    assert.equal(rider.quotedFare(h.value.state), 0.19);
  });
  h.destroy();

  h = await fresh();
  h.failSave = true;
  await h.act('reserveRoute', 'A', 0.45);
  check('failed reservation save leaves wallet, unit and booking unchanged', () => {
    assert.equal(h.value.state.walletJod, 3.25);
    assert.equal(h.value.state.bookings.length, 0);
    assert.ok(h.value.storageError);
  });
  h.failSave = false;
  await h.act('retryStorage');
  await h.act('reserveRoute', 'A', 0.45);
  const failedRefundBooking = h.value.state.bookings[0];
  h.failSave = true;
  await h.act('cancelBooking', failedRefundBooking.id);
  check('failed refund save preserves paid reservation without phantom credit', () => {
    assert.equal(h.value.state.walletJod, 2.8);
    assert.equal(h.value.state.bookings[0].status, 'booked');
  });
  h.failSave = false;
  await h.act('cancelBooking', failedRefundBooking.id);
  h.failSave = true;
  await h.act('buyPass', 'weekly');
  check('failed subscription save leaves wallet and membership unchanged', () => {
    assert.equal(h.value.state.walletJod, 3.25);
    assert.equal(h.value.state.passType, null);
  });
  h.failSave = false;
  await h.act('retryStorage');
  await assigned(h);
  h.failSave = true;
  await h.act('startAssignedRide');
  check('failed start save does not deduct fare or start ride', () => {
    assert.equal(h.value.state.walletJod, 3.25);
    assert.equal(h.value.state.ride.status, 'assigned');
  });
  h.failSave = false;
  await h.act('retryStorage');
  await h.act('startAssignedRide');
  check('save retry allows one successful charge', () => {
    assert.equal(h.value.state.walletJod, 2.8);
    assert.equal(h.value.storageError, null);
  });
  await h.act('activateRecovery');
  check('recovery re-evaluates modeled route and retains assigned unit', () => {
    assert.equal(h.value.state.ride.scooterId, 'B');
    assert.equal(h.value.state.ride.routeId, 'B');
    assert.equal(h.value.state.ride.recovered, true);
    assert.equal(h.value.state.ride.request.routeId, 'A');
  });
  h.destroy();

  const falseReview = await services.mockTerrainFitService.reviewHiddenHill({
    kind: 'hidden-hill', status: 'pending', routeId: 'A', creditAwarded: false,
    snapshot: { progress: 0, batteryPercent: 48, latitude: 32, longitude: 35 },
  });
  check('unsubstantiated hidden-hill report is not credited', () => assert.equal(falseReview.creditJod, 0));
  console.log(`\n${checks} rider-flow checks passed.`);
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
