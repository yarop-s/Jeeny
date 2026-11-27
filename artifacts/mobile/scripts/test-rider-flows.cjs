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
    if (id.startsWith('.')) {
      const base = path.resolve(path.dirname(filename), id);
      if (base.endsWith('.json')) return JSON.parse(fs.readFileSync(base, 'utf8'));
      const extension = ['.ts', '.tsx'].find((ext) => fs.existsSync(base + ext));
      return load(path.relative(root, base + extension));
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
const scheduling = load('src/engine/scheduling.ts');
const options = load('src/engine/routeOptions.ts');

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
  const journey = load('src/engine/journey.ts');
  const pricing = load('src/engine/pricing.ts');
  const streets = load('src/engine/campusStreets.ts');
  const routeA = journey.journeyRoute('A', 'ASU', 'SHAFA');
  const baseFare = pricing.calculateFare(routeA.distanceKm).fareJod;
  const afterStart = pricing.roundJod(3.25 - baseFare);
  const afterCredit = pricing.roundJod(afterStart + 0.75);
  check('shared fares match the requested distance, pass and car examples', () => {
    assert.equal(pricing.calculateFare(1.2).fareJod, 0.45);
    assert.equal(pricing.calculateFare(1.2, true).fareJod, 0.27);
    assert.equal(pricing.calculateFare(1.2).carEstimateJod, 1.1);
    assert.equal(pricing.calculateFare(1.2).savingsJod, 0.65);
    assert.equal(pricing.calculateFare(1.2, true).savingsJod, 0.83);
    assert.equal(pricing.calculateFare(1.8).fareJod, 0.6);
    assert.equal(pricing.calculateFare(1.8).carEstimateJod, 1.25);
  });
  check('route distance, energy, duration and fare come from measured street geometry', () => {
    assert.ok(Math.abs(routeA.distanceKm * 1000 - streets.geometryMetres(routeA.geometry)) < 0.001);
    assert.equal(rider.fareQuote(h.value.state).minutes, routeA.distanceKm / 18 * 60);
    assert.equal(rider.quotedFare(h.value.state), baseFare);
    assert.equal(h.value.setDistanceScenario, undefined);
    assert.ok(routeA.geometry.length > 7);
  });
  await h.act('setDestination', 'ENGINEERING');
  check('new destinations change real geometry, distance and all derived values', () => {
    const route = rider.plannedRoute(h.value.state);
    assert.notEqual(route.distanceKm, routeA.distanceKm);
    assert.notDeepEqual(route.geometry, routeA.geometry);
    assert.equal(rider.quotedFare(h.value.state), pricing.calculateFare(route.distanceKm).fareJod);
    assert.equal(route.elevationGainM, 0);
    assert.equal(journey.journeyRoute('A', 'ENGINEERING', 'ASU').elevationGainM, 8);
  });
  await h.act('setDestination', 'SHAFA');
  check('disconnected or out-of-coverage points never produce a straight-line road route', () => {
    const disconnected = [[1, 0, 0, [[32, 35], [32.0001, 35]]], [1, 0, 0, [[32.002, 35], [32.0021, 35]]]];
    assert.equal(streets.campusStreetPath({ latitude:32, longitude:35 }, { latitude:32.0021, longitude:35 }, false, disconnected), null);
    assert.equal(streets.campusStreetPath({ latitude:0, longitude:0 }, journey.campusPlace('ASU')), null);
    assert.equal(physics.assessScooter(physics.SCOOTERS[1], { ...routeA, available:false }, 75, 'dry').eligible, false);
  });
  await h.act('swapDirection');
  check('swap changes both endpoints, reverses the street path and removes positive climb', () => {
    assert.equal(h.value.state.originId, 'SHAFA');
    assert.equal(h.value.state.destinationId, 'ASU');
    assert.equal(rider.plannedRoute(h.value.state).elevationGainM, 0);
    const reversed = journey.journeyGeometry('SHAFA', 'ASU');
    assert.equal(reversed[0].latitude, journey.campusPlace('SHAFA').latitude);
    assert.equal(reversed[0].longitude, journey.campusPlace('SHAFA').longitude);
    assert.equal(reversed.at(-1).latitude, journey.campusPlace('ASU').latitude);
    assert.equal(reversed.at(-1).longitude, journey.campusPlace('ASU').longitude);
    assert.ok(Math.abs(streets.geometryMetres(reversed) / 1000 - routeA.distanceKm) < 0.000001);
  });
  await h.act('setPickup', 'ENGINEERING');
  await h.act('setDestination', 'SPORTS');
  check('station selection changes pickup and destination without charging the wallet', () => {
    assert.equal(h.value.state.originId, 'ENGINEERING');
    assert.equal(h.value.state.destinationId, 'SPORTS');
    assert.equal(h.value.state.walletJod, 3.25);
  });
  await h.act('setPickup', 'ASU');
  await h.act('setDestination', 'SHAFA');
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
    assert.equal(h.value.state.walletJod, afterStart);
    assert.equal(h.value.state.ride.fareJod, baseFare);
  });
  await h.act('advanceRide');
  h.value.reportHill();
  h.value.reportHill();
  await h.settle();
  check('hill report stores one pending telemetry snapshot', () => {
    assert.equal(h.value.state.incidents.length, 1);
    assert.equal(h.value.state.incidents[0].status, 'pending');
    assert.ok(h.value.state.incidents[0].snapshot.progress > 0);
    assert.equal(h.value.state.walletJod, afterStart);
  });
  await h.tick(4000);
  h.value.confirmHillReport();
  h.value.confirmHillReport();
  await h.settle();
  check('operator review credits a new report once', () => {
    assert.equal(h.value.state.walletJod, afterCredit);
    assert.equal(h.value.state.incidents[0].status, 'approved');
    assert.equal(h.value.state.incidents[0].creditAwarded, true);
  });
  await finish(h, 'smooth');
  const completed = h.value.state.trips[0];
  check('completion stores fare, battery and uphill reward once', () => {
    assert.equal(h.value.state.trips.length, 1);
    assert.equal(completed.fareJod, baseFare);
    assert.equal(completed.startBatteryPercent, 48);
    assert.equal(completed.arrivalPercent, physics.assessScooter(physics.SCOOTERS[1], routeA, 75, 'dry').arrivalPercent);
    assert.equal(h.value.state.rewardPoints, 10);
    assert.equal(h.value.state.ride.status, 'idle');
    assert.equal(h.value.state.mode, 'instant');
    assert.equal(completed.distanceKm, routeA.distanceKm);
    assert.deepEqual(completed.journey.route.geometry, routeA.geometry);
    assert.equal(completed.unlockFeeJod, 0.15);
    assert.equal(h.value.state.scooterPositions.B.placeId, 'SHAFA');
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
    assert.equal(h.value.state.walletJod, afterCredit);
    assert.equal(h.value.state.scooterPositions.B.placeId, 'SHAFA');
    assert.equal(h.value.state.scooterPositions.B.longitude, journey.campusPlace('SHAFA').longitude);
    assert.equal(rider.tripEstimatedSavings(completed), pricing.calculateFare(routeA.distanceKm).savingsJod);
    assert.equal(rider.tripEstimatedSavings({ ...completed, feedback: 'broken' }), null);
    assert.equal(rider.tripEstimatedSavings({ ...completed, distanceKm: undefined }), null);
  });
  await h.act('resetRide');
  await assigned(h);
  await h.act('startAssignedRide');
  await h.act('advanceRide');
  await h.act('reportHill');
  const balanceBeforeDuplicateReview = h.value.state.walletJod;
  await h.tick(4000);
  check('a report of the same hill on another ride does not earn new credit', () => {
    assert.equal(h.value.state.walletJod, balanceBeforeDuplicateReview);
    assert.equal(h.value.state.incidents[0].status, 'rejected');
  });
  h.destroy();

  h = await fresh();
  h.value.reserveRoute('A', baseFare, Date.now() + 86_400_000);
  h.value.reserveRoute('A', baseFare, Date.now() + 86_400_000);
  await h.settle();
  const booking = h.value.state.bookings[0];
  check('reservation locks exact unit and charges the confirmed current fare once', () => {
    assert.equal(h.value.state.walletJod, afterStart);
    assert.equal(h.value.state.bookings.length, 1);
    assert.equal(booking.fareJod, baseFare);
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
  await h.act('reserveRoute', 'A', baseFare, Date.now() + 86_400_000);
  const prepaid = h.value.state.bookings[0];
  await h.act('buyPass', 'weekly');
  await h.act('startBooking', prepaid.id, 'A');
  check('prepaid booking refuses a different scooter', () => assert.equal(h.value.state.ride.status, 'idle'));
  await h.act('startBooking', prepaid.id, 'B');
  await h.act('startBooking', prepaid.id, 'B');
  check('prepaid start preserves booking terms and does not charge twice', () => {
    assert.equal(h.value.state.ride.status, 'active');
    assert.equal(h.value.state.ride.prepaid, true);
    assert.equal(h.value.state.ride.fareJod, baseFare);
    assert.equal(h.value.state.walletJod, pricing.roundJod(afterStart - 1.25));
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
    assert.equal(rider.quotedFare(h.value.state), pricing.calculateFare(routeA.distanceKm, true).fareJod);
  });
  await h.act('setRushHour', true);
  check('obsolete rush flag does not apply an unimplemented rush fare', () => assert.equal(rider.quotedFare(h.value.state), pricing.calculateFare(routeA.distanceKm, true).fareJod));
  await h.act('setRushHour', false);
  await h.act('setWalkAndSave', true);
  check('walking distance derives from profile and re-evaluates route', () => {
    assert.equal(physics.calculateWalkMeters(physics.ROUTES.A, 6), 400);
    assert.equal(rider.plannedRoute(h.value.state).gradePct, 0);
    assert.ok(Math.abs(rider.plannedRoute(h.value.state).distanceKm - (routeA.distanceKm - 0.4)) < 0.001);
    assert.equal(rider.quotedFare(h.value.state), pricing.calculateFare(rider.plannedRoute(h.value.state).distanceKm, true, true).fareJod);
    assert.ok(Math.abs(streets.geometryMetres(rider.plannedRoute(h.value.state).geometry) / 1000 - rider.plannedRoute(h.value.state).distanceKm) < 0.001);
  });
  h.destroy();

  h = await fresh();
  h.failSave = true;
  await h.act('reserveRoute', 'A', baseFare, Date.now() + 86_400_000);
  check('failed reservation save leaves wallet, unit and booking unchanged', () => {
    assert.equal(h.value.state.walletJod, 3.25);
    assert.equal(h.value.state.bookings.length, 0);
    assert.ok(h.value.storageError);
  });
  h.failSave = false;
  await h.act('retryStorage');
  await h.act('reserveRoute', 'A', baseFare, Date.now() + 86_400_000);
  const failedRefundBooking = h.value.state.bookings[0];
  h.failSave = true;
  await h.act('cancelBooking', failedRefundBooking.id);
  check('failed refund save preserves paid reservation without phantom credit', () => {
    assert.equal(h.value.state.walletJod, afterStart);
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
    assert.equal(h.value.state.walletJod, afterStart);
    assert.equal(h.value.storageError, null);
  });
  await h.act('activateRecovery');
  check('recovery re-evaluates modeled route and retains assigned unit', () => {
    assert.equal(h.value.state.ride.scooterId, 'B');
    assert.equal(h.value.state.ride.routeId, 'B');
    assert.equal(h.value.state.ride.recovered, true);
    assert.equal(h.value.state.ride.request.routeId, 'A');
    const recovered = rider.plannedRoute(h.value.state);
    assert.notDeepEqual(recovered.geometry, routeA.geometry);
    assert.notEqual(recovered.distanceKm, routeA.distanceKm);
    assert.ok(Math.abs(streets.geometryMetres(recovered.geometry) / 1000 - recovered.distanceKm) < 0.000001);
    assert.equal(h.value.state.ride.fareJod, baseFare);
    assert.equal(h.value.state.walletJod, afterStart);
  });
  h.destroy();

  h = await fresh();
  await h.act('requestRide', 'B');
  await h.act('setWeather', 'wet');
  await h.tick(1300);
  check('automatic assignment recovery freezes the real detour quote before confirmation', () => {
    assert.equal(h.value.state.ride.status, 'assigned');
    assert.equal(h.value.state.ride.routeId, 'B');
    const route = rider.plannedRoute(h.value.state);
    const quote = pricing.calculateFare(route.distanceKm);
    assert.equal(h.value.state.walletJod, 3.25);
    assert.equal(h.value.state.ride.request.fareJod, quote.fareJod);
    assert.equal(h.value.state.ride.request.journey.distanceKm, route.distanceKm);
    assert.notDeepEqual(route.geometry, routeA.geometry);
  });
  const recoveredQuote = h.value.state.ride.request.fareJod;
  await h.act('startAssignedRide');
  await finish(h, 'smooth');
  check('recovered route distance and confirmed fare are recorded unchanged', () => {
    assert.equal(h.value.state.walletJod, pricing.roundJod(3.25 - recoveredQuote));
    assert.equal(h.value.state.trips[0].fareJod, recoveredQuote);
    const recorded = h.value.state.trips[0];
    assert.equal(recorded.distanceKm, recorded.journey.route.distanceKm);
    assert.ok(Math.abs(streets.geometryMetres(recorded.journey.route.geometry) / 1000 - recorded.distanceKm) < 0.000001);
  });
  h.destroy();

  const historicalTrip = { ...completed, fareJod: 0.34 };
  for (const field of ['journey', 'pricing', 'distanceKm', 'originId', 'destinationId', 'unlockFeeJod', 'carEstimateJod']) delete historicalTrip[field];
  const legacy = { ...savedTrip, walletJod: 2.17, trips: [historicalTrip], bookings: [{
    id: 'legacy-prepaid', routeId: 'A', fareJod: 0.34, status: 'booked', createdAt: 1,
    walkAndSave: false, reverseDirection: false, reservedScooterId: 'B',
  }] };
  for (const field of ['originId', 'destinationId', 'distanceScenario', 'scooterPositions']) delete legacy[field];
  h = await fresh(legacy);
  check('legacy saved wallet, rewards and paid history migrate without invented fare details', () => {
    assert.equal(h.value.state.walletJod, 2.17);
    assert.equal(h.value.state.rewardPoints, savedTrip.rewardPoints);
    assert.equal(h.value.state.trips[0].fareJod, 0.34);
    assert.equal(h.value.state.trips[0].distanceKm, undefined);
    assert.equal(h.value.state.trips[0].unlockFeeJod, undefined);
    assert.equal(h.value.state.scooterPositions.B.placeId, 'SHAFA');
    assert.equal(rider.tripEstimatedSavings(h.value.state.trips[0]), null);
    assert.equal(h.value.state.originId, 'ASU');
  });
  await h.act('setDestination', 'ENGINEERING');
  await h.act('startBooking', 'legacy-prepaid', 'B');
  check('legacy prepaid fare and route are preserved despite changing the selected destination', () => {
    assert.equal(h.value.state.ride.status, 'active');
    assert.equal(h.value.state.ride.fareJod, 0.34);
    assert.equal(h.value.state.walletJod, 2.17);
    assert.equal(h.value.state.distanceScenario, 'route');
  });
  h.destroy();

  const falseReview = await services.mockTerrainFitService.reviewHiddenHill({
    kind: 'hidden-hill', status: 'pending', routeId: 'A', creditAwarded: false,
    snapshot: { progress: 0, batteryPercent: 48, latitude: 32, longitude: 35 },
  });
  check('unsubstantiated hidden-hill report is not credited', () => assert.equal(falseReview.creditJod, 0));
  h = await fresh();
  const futureAt = Date.now() + 86_400_000;
  await h.act('reserveRoute', 'A', baseFare, Date.now() - 1);
  await h.act('reserveRoute', 'A', baseFare);
  await h.act('reserveRoute', 'A', baseFare + 0.01, futureAt);
  check('past or missing booking times and stale displayed fares never debit the wallet', () => {
    assert.equal(h.value.state.walletJod, 3.25);
    assert.equal(h.value.state.bookings.length, 0);
  });
  await h.act('reserveRoute', 'A', baseFare, futureAt);
  const scheduled = h.value.state.bookings[0];
  check('scheduled booking freezes selected timestamp, zone, distance, route, fare and unit', () => {
    assert.equal(scheduled.scheduledAt, futureAt);
    assert.equal(typeof scheduled.timeZone, 'string');
    assert.equal(scheduled.utcOffsetMinutes, new Date(futureAt).getTimezoneOffset());
    assert.equal(scheduled.distanceKm, routeA.distanceKm);
    assert.equal(scheduled.routeId, 'A');
    assert.equal(scheduled.fareJod, baseFare);
    assert.equal(scheduled.reservedScooterId, 'B');
    assert.equal(h.saved.bookings[0].scheduledAt, futureAt);
  });
  await h.act('setWeather', 'wet');
  await h.act('startBooking', scheduled.id, 'B');
  check('scheduled start rechecks all safety gates and leaves unsafe paid booking refundable', () => {
    assert.equal(h.value.state.ride.status, 'idle');
    assert.equal(h.value.state.bookings[0].status, 'booked');
    assert.equal(h.value.state.walletJod, afterStart);
    assert.equal(rider.bookingCandidates(h.value.state, h.value.state.bookings[0]).length, 0);
  });
  await h.act('cancelBooking', scheduled.id);
  await h.act('cancelBooking', scheduled.id);
  check('an unsafe scheduled ride receives exactly one complete prepaid refund', () => {
    assert.equal(h.value.state.walletJod, 3.25);
    assert.equal(h.value.state.bookings[0].status, 'cancelled');
  });
  h.destroy();
  h = await fresh();
  await h.act('setRoute', 'B');
  const detourFare = rider.fareQuote(h.value.state).fareJod;
  await h.act('reserveRoute', 'B', detourFare, futureAt);
  const held = h.saved;
  h.destroy();
  h = await fresh({ ...held, brokenScooterIds: ['B'] });
  const unavailableBooking = h.value.state.bookings[0];
  await h.act('startBooking', unavailableBooking.id, 'B');
  check('an unavailable reserved unit cannot start or cause a second charge', () => {
    assert.equal(h.value.state.ride.status, 'idle');
    assert.equal(h.value.state.walletJod, Number((3.25 - detourFare).toFixed(2)));
    assert.equal(rider.bookingCandidates(h.value.state, unavailableBooking).some((s) => s.id === 'A'), true);
  });
  await h.act('reassignBooking', unavailableBooking.id, 'A');
  check('rider-approved safe reassignment preserves prepaid time, route, distance and fare', () => {
    const replacement = h.value.state.bookings[0];
    assert.equal(replacement.reservedScooterId, 'A');
    assert.equal(replacement.scheduledAt, futureAt);
    assert.equal(replacement.distanceKm, unavailableBooking.distanceKm);
    assert.equal(replacement.fareJod, detourFare);
    assert.equal(h.value.state.walletJod, Number((3.25 - detourFare).toFixed(2)));
  });
  await h.act('startBooking', unavailableBooking.id, 'A');
  await h.act('startBooking', unavailableBooking.id, 'A');
  check('reassigned prepaid ride starts once using the confirmed fare without another debit', () => {
    assert.equal(h.value.state.ride.status, 'active');
    assert.equal(h.value.state.ride.scooterId, 'A');
    assert.equal(h.value.state.ride.fareJod, detourFare);
    assert.equal(h.value.state.walletJod, Number((3.25 - detourFare).toFixed(2)));
  });
  await finish(h, 'smooth');
  check('completed scheduled ride history keeps the exact prepaid fare and saved route distance', () => {
    assert.equal(h.value.state.trips[0].fareJod, detourFare);
    assert.equal(h.value.state.trips[0].distanceKm, unavailableBooking.distanceKm);
  });
  h.destroy();
  check('local date/time validation accepts a specific minute and rejects invalid or past dates', () => {
    const now = Date.UTC(2030, 0, 1);
    const parsed = scheduling.parseLocalSchedule('2031-05-06', '12:37', now);
    assert.equal(new Date(parsed).getHours(), 12);
    assert.equal(new Date(parsed).getMinutes(), 37);
    for (const [date, time] of [['2031-02-29','12:37'], ['2031-05-06','24:00'], ['2031-05-06','12:60'], ['2020-01-01','12:37']]) {
      assert.equal(scheduling.parseLocalSchedule(date, time, now), null);
    }
  });
  check('stored scheduling offset preserves chosen wall time and legacy records invent no time', () => {
    const text = scheduling.formatBookingTime({ scheduledAt: Date.UTC(2031, 4, 6, 9, 37), utcOffsetMinutes: -180, timeZone: 'Asia/Amman' }, 'en');
    assert.ok(text.includes('2031-05-06 12:37'));
    assert.ok(text.includes('Asia/Amman'));
    assert.ok(scheduling.formatBookingTime({}, 'en').includes('No time recorded'));
  });
  check('comparison badges follow displayed rounded values, allow both winners, and honestly show ties', () => {
    const v = (minutes, fare, available = true) => ({ displayMinutes: minutes, quote: { fareJod: fare }, available });
    const reversed = options.compareRouteValues([v('2.0', .5), v('1.0', .3)]);
    assert.equal(reversed[1].faster && reversed[1].cheaper, true);
    assert.equal(reversed[0].faster || reversed[0].cheaper, false);
    const tied = options.compareRouteValues([v('5.2', .54), v('5.2', .54)]);
    assert.equal(tied.every((r) => r.equalTime && r.equalFare && !r.faster && !r.cheaper), true);
    const single = options.compareRouteValues([v('2.0', .5), v('0.0', 0, false)]);
    assert.equal(single.some((r) => r.faster || r.cheaper || r.equalFare || r.equalTime), false);
  });
  h = await fresh();
  check('actual default route times and fares tie at displayed precision without misleading badges', () => {
    const compared = options.routeOptions(h.value.state);
    assert.equal(compared.every((r) => r.equalTime && r.equalFare), true);
  });
  await h.act('setDestination', 'ENGINEERING');
  check('choosing a different destination recalculates both badges from actual route distance and fare', () => {
    const compared = options.routeOptions(h.value.state);
    assert.equal(compared[0].faster && compared[0].cheaper, true);
    assert.equal(compared[0].displayDistance, '0.48');
    assert.equal(compared[1].displayDistance, '0.83');
  });
  h.destroy();
  console.log(`\n${checks} rider-flow checks passed.`);
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
