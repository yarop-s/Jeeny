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
  createElement(type, props, ...children) {
    if (type?.context) type.context.current = props.value;
    return { type, props: { ...props, children } };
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
    if (id === 'react-native') return {
      Platform: { OS: 'web' }, View: 'View', Text: 'Text', Pressable: 'Pressable',
      Modal: ({ visible, children }) => visible ? children : null,
      StyleSheet: { create: (styles) => styles },
    };
    if (id === 'lucide-react-native') return { Info: 'InfoIcon', X: 'CloseIcon' };
    if (id === 'expo-haptics') return {};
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
const rideModel = load('components/rider/model.ts');

class Harness {
  constructor(stored = null, trackModel = false) {
    this.trackModel = trackModel;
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
    if (this.trackModel) this.model = rideModel.useRideModel();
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

async function fresh(stored, trackModel = false) {
  const harness = new Harness(stored, trackModel);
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
  const stop = rider.rideEndpoint(harness.value.state);
  const parking = load('src/engine/parking.ts');
  const zone = parking.parkingOptions(harness.value.state, rider.parkingDestination(harness.value.state))
    .find((z) => z.usable && stop && parking.insideZone(stop, z));
  await harness.act('finishRide', feedback, zone?.id);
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
  const terrain = load('src/engine/terrain.ts');
  const routeB = journey.journeyRoute('B', 'ASU', 'SHAFA');
  {
    const demo = await fresh();
    const observations = [];
    for (const weather of ['dry', 'wet', 'dry']) {
      await demo.act('setWeather', weather);
      const compared = options.routeOptions(demo.value.state);
      check(`demo ${weather} preserves route figures and eligibility`, () => {
        assert.equal(demo.value.state.riderWeightKg, 75);
        assert.equal(compared.length, 2);
        assert.equal(compared[0].displayDistance, '1.55');
        assert.equal(compared[1].displayDistance, '1.56');
        assert.equal(compared[0].safe, weather === 'dry');
        assert.equal(compared[1].safe, true);
        for (const o of compared) {
          assert.equal(o.displayMinutes, '5.2');
          assert.equal(o.quote.fareJod, .54);
        }
      });
      observations.push({ weather, routes: compared.map(o => ({
        id: o.id, distance: o.displayDistance, minutes: o.displayMinutes,
        fare: o.quote.fareJod, eligible: o.safe,
      })) });
    }
    check('fare comparison stays illustrative and five gates fail closed', () => {
      const comparison = pricing.compareCarFare(routeA.distanceKm, .54);
      assert.equal(comparison.carJod, 1.16);
      assert.equal(comparison.percent, 53);
      const s = physics.SCOOTERS[1];
      const faults = [{ zonePermit: false }, { wetGradeCapPct: 0 },
        { stateOfCharge: .1 }, { motorW: 1 }, { brakesOk: false }];
      faults.forEach((patch, i) => {
        const result = physics.assessScooter({ ...s, ...patch }, routeA, 75, 'wet');
        assert.equal(result.gates.length, 5);
        assert.equal(result.gates[i].passed, false);
        assert.equal(result.eligible, false);
      });
      assert.equal(physics.assessScooter(s, { ...routeA, terrain: undefined }, 75, 'dry').eligible, false);
      assert.equal(demo.value.state.walletJod, 3.25);
      assert.equal(demo.value.state.trips.length, 0);
    });
    const output = path.resolve(root, '../../generated-artifacts/production-web');
    fs.mkdirSync(output, { recursive: true });
    fs.writeFileSync(path.join(output, 'prototype-regression.json'),
      JSON.stringify({ isolated: true, noTransactions: true, observations, fiveGateFaultsRejected: true,
        unknownTerrainRejected: true, illustrativeComparison: { scooter: .54, car: 1.16, percent: 53 } }, null, 2));
    demo.destroy();
  }
  check('terrain threshold boundaries are signed and exact', () => {
    for (const [grade, band] of [[-8, 'downhill'], [-.001, 'downhill'], [0, 'gentle'], [3.49999, 'gentle'], [3.5, 'moderate'], [7.9999, 'moderate'], [8, 'steep'], [12, 'steep'], [null, 'unavailable'], [NaN, 'unavailable'], [Infinity, 'unavailable']]) {
      assert.equal(terrain.terrainBand(grade), band);
    }
  });
  check('offline demo terrain retains exact climbs, flats and actual street lengths', () => {
    for (const [route, length, grade, ascent] of [[routeA, 400, 8, 32], [routeB, 600, 5, 30]]) {
      const segments = terrain.terrainSegments(route.geometry, route.terrain);
      assert.equal(terrain.terrainMetrics(route.geometry, route.terrain).ascentM, ascent);
      assert.ok(Math.abs(segments.filter((s) => s.gradePct === grade).reduce((n, s) => n + s.distanceM, 0) - length) < .001);
      assert.ok(segments.some((s) => s.gradePct === 0));
      assert.ok(segments.every((s) => [0, grade].includes(s.gradePct)));
      assert.ok(segments.every((s) => s.source === 'modeled-demo'));
      assert.ok(Math.abs(streets.geometryMetres(route.geometry) - route.distanceKm * 1000) < .001);
    }
  });
  check('direction reversal reverses signed samples and preserves the same connected geometry', () => {
    for (const id of ['A', 'B']) {
      const forward = journey.journeyRoute(id, 'ASU', 'SHAFA');
      const reverse = journey.journeyRoute(id, 'SHAFA', 'ASU');
      assert.deepEqual(Array.from(reverse.geometry), Array.from(forward.geometry).reverse());
      assert.deepEqual(Array.from(reverse.terrain.samples), Array.from(forward.terrain.samples).reverse());
      const segments = terrain.terrainSegments(reverse.geometry, reverse.terrain);
      assert.ok(segments.some((s) => s.gradePct < 0 && s.color === '#0EA5E9'));
      assert.equal(physics.assessScooter(physics.SCOOTERS[1], reverse, 75, 'wet').eligible, id === 'B');
      assert.equal(physics.assessScooter({ ...physics.SCOOTERS[1], brakesOk: false }, reverse, 75, 'dry').eligible, false);
    }
  });
  const fixtureGeometry = [0, .001, .002, .003].map((longitude) => ({ latitude: 32, longitude: 35 + longitude }));
  const fixtureSamples = [{ elevationM: 0, source: 'cached-elevation', validity: 'valid' }];
  for (let i = 1; i < fixtureGeometry.length; i++) {
    fixtureSamples.push({ elevationM: fixtureSamples[i - 1].elevationM + streets.metres(fixtureGeometry[i - 1], fixtureGeometry[i]) * [0, 2, 3.5, 8][i] / 100,
      source: 'cached-elevation', validity: 'valid' });
  }
  const fixtureProfile = { version: 1, geometryKey: terrain.geometryKey(fixtureGeometry), samples: fixtureSamples };
  check('synthetic uphill data spans green amber red without changing benchmark terrain', () => {
    assert.deepEqual(Array.from(terrain.terrainSegments(fixtureGeometry, fixtureProfile), (s) => s.color), ['#10B981', '#F59E0B', '#EF4444']);
    const reversed = terrain.reverseTerrain(fixtureGeometry, fixtureProfile);
    const roundtrip = terrain.reverseTerrain(reversed.geometry, reversed.profile);
    assert.deepEqual(Array.from(roundtrip.profile.samples), fixtureSamples);
  });
  check('missing nonfinite invalid unreliable and stale elevation stays gray and fails closed', () => {
    const variants = [undefined, { ...fixtureProfile, geometryKey: 'stale' }, { ...fixtureProfile, samples: [] }];
    for (const patch of [{ elevationM: null }, { elevationM: NaN }, { elevationM: Infinity }, { validity: 'invalid' }, { validity: 'unreliable' }, { source: 'unavailable' }]) {
      variants.push({ ...fixtureProfile, samples: fixtureSamples.map((s) => ({ ...s, ...patch })) });
    }
    for (const profile of variants) {
      const route = { ...physics.ROUTES.A, geometry: fixtureGeometry, terrain: profile };
      assert.ok(terrain.terrainSegments(fixtureGeometry, profile).every((s) => s.color === '#6B7280'));
      const assessment = physics.assessScooter(physics.SCOOTERS[1], route, 75, 'dry');
      assert.equal(assessment.eligible, false);
      assert.equal(assessment.gates[1].passed, false);
      assert.ok(Number.isNaN(assessment.tripEnergyWh));
    }
  });
  check('zero-distance edges are ignored and cached grades are reused without resampling', () => {
    const geometry = [fixtureGeometry[0], fixtureGeometry[0], ...fixtureGeometry.slice(1)];
    const profile = { ...fixtureProfile, geometryKey: terrain.geometryKey(geometry), samples: [fixtureSamples[0], ...fixtureSamples] };
    assert.equal(terrain.terrainSegments(geometry, profile).length, 3);
    assert.equal(terrain.terrainSegments(geometry, profile), terrain.terrainSegments(geometry, profile));
  });
  check('walking and clipped geometry carry only their own aligned elevations', () => {
    const walking = journey.walkingJourney(routeA, 6);
    assert.ok(Math.abs(streets.geometryMetres(walking.walkingGeometry) - 400) < .001);
    assert.equal(walking.elevationGainM, 0);
    assert.equal(walking.gradePct, 0);
    assert.equal(terrain.terrainMetrics(walking.geometry, walking.terrain).known, true);
    const physicsWalk = physics.walkAdjustedRoute(routeA, 6);
    assert.equal(terrain.profileAligned(physicsWalk.geometry, physicsWalk.terrain), true);
    assert.equal(physics.routeTerrain(physicsWalk).ascentM, 0);
    const prefix = journey.geometryPrefix(routeA.geometry, .1);
    const clipped = terrain.alignTerrain(prefix, routeA.geometry, routeA.terrain);
    assert.ok(Math.abs(terrain.terrainMetrics(clipped.geometry, clipped.profile).ascentM - routeA.distanceKm * 1000 * .1 * .08) < .001);
    assert.equal(terrain.profileAligned(prefix, routeA.terrain), false);
    const stale = journey.snapshotRoute({ originId: 'ASU', destinationId: 'SHAFA', distanceScenario: 'route', distanceKm: routeA.distanceKm,
      route: { ...routeA, geometry: prefix } }, 'A');
    assert.equal(terrain.terrainMetrics(stale.geometry, stale.terrain).known, false);
  });
  check('recovery owns its colors, safety profile and connected travelled prefix', () => {
    const recovered = journey.recoveryJourney(routeA, routeB, .1);
    assert.equal(terrain.profileAligned(recovered.geometry, recovered.terrain), true);
    const segments = terrain.terrainSegments(recovered.geometry, recovered.terrain);
    assert.ok(segments.some((s) => s.color === '#F59E0B'));
    assert.ok(segments.some((s) => s.color === '#10B981'));
    const before = journey.geometryPrefix(routeA.geometry, .1).at(-1);
    const after = journey.geometryPrefix(recovered.geometry, routeA.distanceKm * .1 / recovered.distanceKm).at(-1);
    assert.ok(streets.metres(before, after) < .01);
    assert.equal(physics.assessScooter(physics.SCOOTERS[1], recovered, 75, 'wet').eligible, true);
    assert.equal(physics.assessScooter({ ...physics.SCOOTERS[1], specificationsVerified: false }, recovered, 75, 'dry').eligible, false);
  });
  const baseFare = pricing.calculateFare(routeA.distanceKm).fareJod;
  const afterStart = pricing.roundJod(3.25 - baseFare);
  const afterCredit = afterStart; // No rider-authorized review credit.
  check('shared scooter fares retain calibrated distance and pass examples', () => {
    assert.equal(pricing.calculateFare(1.2).fareJod, 0.45);
    assert.equal(pricing.calculateFare(1.2, true).fareJod, 0.27);
    assert.equal(pricing.calculateFare(1.8).fareJod, 0.6);
  });
  check('car comparison matches all supplied examples with rounded displayed currency', () => {
    for (const [km, pass, scooter, car, saving, percent] of [
      [1.2, false, .45, 1.10, .65, 59],
      [1.2, true, .27, 1.10, .83, 75],
      [1.8, false, .60, 1.25, .65, 52],
    ]) {
      const quote = pricing.calculateFare(km, pass);
      assert.equal(quote.fareJod, scooter);
      const result = pricing.compareCarFare(km, quote.fareJod);
      assert.equal(result.carJod, car);
      assert.equal(result.differenceJod, saving);
      assert.equal(result.percent, percent);
    }
    const boundary = (1.10 - .48 - .086) / .38;
    assert.equal(pricing.compareCarFare(boundary - .001, .45).carJod, 1.10);
    assert.equal(pricing.compareCarFare(boundary, .45).carJod, 1.10);
    assert.equal(pricing.compareCarFare(boundary + .02, .45).carJod, 1.11);
    assert.equal(pricing.compareCarFare(1.2, 1.10).differenceJod, 0);
    assert.equal(pricing.compareCarFare(1.2, 1.10).percent, 0);
    assert.equal(pricing.compareCarFare(1.2, 1.65).differenceJod, -.55);
    assert.equal(pricing.compareCarFare(1.2, 1.65).percent, -50);
    assert.equal(pricing.compareCarFare(1.2, .454).differenceJod, .65);
    for (const invalid of [-1, NaN, Infinity, -Infinity, undefined, null, '1.2']) {
      assert.equal(pricing.compareCarFare(invalid, .45), null);
      assert.equal(pricing.compareCarFare(1.2, invalid), null);
    }
    assert.equal(pricing.compareCarFare(Number.MAX_VALUE, .45), null);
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
    assert.equal(physics.routeTerrain(route).known, false);
    assert.equal(physics.assessScooter(physics.SCOOTERS[1], route, 75, 'dry').eligible, false);
    assert.equal(physics.routeTerrain(journey.journeyRoute('A', 'ENGINEERING', 'ASU')).known, false);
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
  await h.settle();
  check('pending reports never auto-approve and the rider has no review capability', () => {
    assert.equal(h.value.state.walletJod, afterCredit);
    assert.equal(h.value.state.incidents[0].status, 'pending');
    assert.equal(h.value.state.incidents[0].creditAwarded, false);
    assert.equal(h.value.confirmHillReport, undefined);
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
  check('parking reward uses persisted simulated endpoint evidence', () => assert.equal(h.value.state.rewardPoints, 15));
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
    assert.equal(h.value.state.incidents[0].status, 'pending');
    assert.equal(h.value.state.rewardPoints, 35);
    assert.equal(h.value.state.walletJod, afterCredit);
    assert.equal(h.value.state.scooterPositions.B.placeId, 'SHAFA');
    assert.equal(h.value.state.scooterPositions.B.longitude, journey.campusPlace('SHAFA').longitude);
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
    assert.equal(h.value.state.incidents[0].status, 'pending');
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
  const beforeReservedRequest = h.saved;
  await h.act('requestRide', 'B');
  check('reserved unit cannot be dispatched again and another unit is requested', () => {
    assert.equal(h.value.state.ride.status, 'requested');
    assert.notEqual(h.value.state.ride.scooterId, 'B');
  });
  h.destroy(); h = await fresh(beforeReservedRequest);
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
  check('grounded unit cannot be dispatched and a safe replacement is requested', () => {
    assert.equal(h.value.state.ride.status, 'requested');
    assert.notEqual(h.value.state.ride.scooterId, 'B');
  });
  check('rider cannot perform maintenance or release a grounded scooter', () => {
    assert.equal(h.value.runMaintenanceCheck, undefined);
    assert.equal(h.value.state.brokenScooterIds.includes('B'), true);
    assert.equal(h.value.state.incidents[0].status, 'service-required');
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
  await assigned(h);
  await h.act('startAssignedRide');
  await h.tick(1000);
  const priorWetPoint = journey.geometryPrefix(rider.plannedRoute(h.value.state).geometry, h.value.state.ride.progress).at(-1);
  await h.act('setWeather', 'wet');
  await h.tick(1000);
  check('active wet-weather recovery retains position fare and authoritative safety gates', () => {
    assert.equal(h.value.state.ride.recovered, true);
    const route = rider.plannedRoute(h.value.state);
    assert.equal(physics.assessScooter(physics.SCOOTERS[1], route, 75, 'wet').eligible, true);
    assert.equal(h.value.state.ride.fareJod, baseFare);
    assert.equal(h.value.state.walletJod, afterStart);
    const point = journey.geometryPrefix(route.geometry, h.value.state.ride.progress).at(-1);
    assert.ok(streets.metres(priorWetPoint, point) <= 21);
  });
  const beforeWeightEnergy = h.value.state.ride.tripEnergyWh;
  await h.act('setRiderWeight', 80);
  await h.tick(1000);
  check('active conditions refresh energy and battery inputs without changing terrain or paid fare', () => {
    const route = rider.plannedRoute(h.value.state);
    assert.ok(h.value.state.ride.tripEnergyWh > beforeWeightEnergy);
    assert.equal(h.value.state.ride.tripEnergyWh, physics.calculateTripEnergyWh(80, route));
    assert.equal(h.value.state.ride.fareJod, baseFare);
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
    assert.equal('carEstimateJod' in pricing.calculateFare(1.2), false);
    assert.equal(h.value.state.originId, 'ASU');
  });
  await h.act('setDestination', 'ENGINEERING');
  await h.act('startBooking', 'legacy-prepaid', 'B');
  assert.equal(h.value.state.ride.status, 'idle'); // B is now physically at Shafa, outside pickup range.
  const legacyReplacement = rider.bookingCandidates(h.value.state, h.value.state.bookings[0])[0];
  assert.ok(legacyReplacement);
  await h.act('reassignBooking', 'legacy-prepaid', legacyReplacement.id);
  await h.act('startBooking', 'legacy-prepaid', legacyReplacement.id);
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
  h = await fresh();
  const flex = load('src/engine/locationFees.ts');
  const customPoints = routeA.geometry.filter((p) => journey.CAMPUS_PLACES.every((station) => streets.metres(station, p) > 60));
  const customPickup = customPoints[0];
  const customDrop = customPoints[customPoints.length - 1];
  assert.ok(customPickup && customDrop);
  await h.act('setCustomPoint', 'pickup', customPickup);
  await h.act('setCustomPoint', 'destination', customDrop);
  const flexibleQuote = rider.fareQuote(h.value.state);
  check('custom connected pickup and drop-off use measured streets and transparent configured fees', () => {
    assert.equal(h.value.state.originId, 'CUSTOM');
    assert.equal(h.value.state.destinationId, 'CUSTOM');
    assert.equal(flexibleQuote.pickupFlexFeeJod, flex.FLEX_LOCATION_DEMO.pickupJod);
    assert.equal(flexibleQuote.dropoffFlexFeeJod, flex.FLEX_LOCATION_DEMO.dropoffJod);
    assert.equal(flexibleQuote.fareJod, pricing.roundJod(flexibleQuote.rideFareJod + .20));
    assert.equal(flexibleQuote.distanceKm, rider.plannedRoute(h.value.state).distanceKm);
  });
  const originalPickup = h.value.state.originPoint;
  await h.act('swapDirection');
  check('custom direction swap exchanges actual coordinates, not just labels', () => {
    assert.equal(h.value.state.destinationPoint.latitude, originalPickup.latitude);
    assert.equal(h.value.state.originPoint.latitude, customDrop.latitude);
  });
  await h.act('swapDirection');
  await h.act('setCustomPoint', 'destination', { latitude: 0, longitude: 0 });
  check('outside-coverage selection never replaces the supported point or invents a route', () => {
    assert.equal(h.value.state.destinationPoint.latitude, customDrop.latitude);
  });
  await h.act('requestRide', 'B');
  await h.act('requestRide', 'B', flexibleQuote.fareJod + .01);
  check('flexible fees require the exact explicitly confirmed total before requesting', () => {
    assert.equal(h.value.state.ride.status, 'idle');
    assert.equal(h.value.state.walletJod, 3.25);
  });
  await h.act('requestRide', 'B', flexibleQuote.fareJod);
  await h.tick(1300);
  await h.act('startAssignedRide');
  await h.act('setSimulationPaused', true);
  check('confirmed flexible total is the exact one-time starting wallet charge', () => {
    assert.equal(h.value.state.ride.status, 'active');
    assert.equal(h.value.state.walletJod, pricing.roundJod(3.25 - flexibleQuote.fareJod));
  });
  const beforeDropChange = h.value.state.walletJod;
  check('an unmodeled drop-off cannot silently pass terrain-dependent safety checks', () => {
    assert.equal(rider.previewDropOff(h.value.state, journey.campusPlace('ENGINEERING')), null);
  });
  const dropPreview = rider.previewDropOff(h.value.state, journey.campusPlace('SHAFA'));
  assert.ok(dropPreview);
  await h.act('changeDropOff', dropPreview.point, dropPreview.quote.fareJod + .01);
  check('an unconfirmed or stale active drop-off quote changes neither destination nor wallet', () => {
    assert.equal(h.value.state.walletJod, beforeDropChange);
    assert.equal(h.value.state.destinationPoint.latitude, customDrop.latitude);
  });
  await h.act('changeDropOff', dropPreview.point, dropPreview.quote.fareJod);
  check('confirmed active drop-off charges or refunds only the displayed difference', () => {
    assert.equal(h.value.state.walletJod, pricing.roundJod(beforeDropChange - dropPreview.additionalCharge));
    assert.equal(h.value.state.ride.fareJod, dropPreview.quote.fareJod);
    assert.equal(h.value.state.ride.journey.distanceKm, dropPreview.route.distanceKm);
    assert.equal(h.value.state.ride.request.pricing.dropoffFlexFeeJod, 0);
  });
  await finish(h, 'smooth');
  const customTrip = h.value.state.trips[0];
  check('custom endpoint, measured distance and confirmed fee breakdown survive in trip history', () => {
    assert.equal(customTrip.fareJod, dropPreview.quote.fareJod);
    assert.equal(customTrip.distanceKm, dropPreview.route.distanceKm);
    assert.equal(h.value.state.scooterPositions.B.latitude, dropPreview.point.latitude);
  });
  const reportWallet = h.value.state.walletJod;
  await h.act('submitTripReport', customTrip.id, 'brakes');
  await h.act('submitTripReport', customTrip.id, 'brakes');
  await h.tick(5000);
  check('post-trip safety reports persist pending locally, ground the unit, and never self-award credit', () => {
    assert.equal(h.value.state.incidents.length, 1);
    assert.equal(h.value.state.incidents[0].status, 'pending');
    assert.equal(h.value.state.incidents[0].syncStatus, 'local-only');
    assert.equal(h.value.state.brokenScooterIds.includes('B'), true);
    assert.equal(h.value.state.walletJod, reportWallet);
    assert.equal(h.value.state.trips[0].fareJod, customTrip.fareJod);
  });
  h.destroy();
  h = await fresh();
  await h.act('setFreeRide', true);
  const unlockQuote = rider.fareQuote(h.value.state);
  check('free ride has no priced destination and quotes only unlock plus any pickup fee', () => {
    assert.equal(unlockQuote.distanceKm, 0);
    assert.equal(unlockQuote.minutes, 0);
    assert.equal(unlockQuote.fareJod, .15);
    assert.equal(unlockQuote.dropoffFlexFeeJod, 0);
  });
  await h.act('requestRide', 'B', unlockQuote.fareJod);
  await h.tick(1300);
  await h.act('startAssignedRide');
  await h.tick(3000);
  await h.act('setSimulationPaused', true);
  const stoppedPrefix = journey.geometryPrefix(rider.plannedRoute(h.value.state).geometry, h.value.state.ride.progress);
  const freeQuote = rider.freeRideQuote(h.value.state);
  check('free simulated movement, elapsed minutes, travelled distance and current quote agree', () => {
    assert.equal(h.value.state.ride.freeRide, true);
    assert.equal(h.value.state.walletJod, 3.10);
    assert.ok(freeQuote.distanceKm > 0);
    assert.ok(Math.abs(freeQuote.minutes * 60 - h.value.state.ride.elapsedSeconds) < .001);
    assert.equal(freeQuote.distanceKm, streets.geometryMetres(stoppedPrefix) / 1000);
  });
  await h.act('finishFreeRide', freeQuote.fareJod + .01);
  check('free ending rejects an unconfirmed total without charging', () => assert.equal(h.value.state.walletJod, 3.10));
  await h.act('finishRide', 'smooth', 'parking-B', freeQuote.fareJod);
  check('selecting a distant zone cannot teleport or settle a free ride', () => {
    assert.equal(h.value.state.walletJod, 3.10);
    assert.equal(h.value.state.trips.length, 0);
    assert.equal(h.value.state.ride.freeRideSettled, undefined);
  });
  // Safe breakdown keeps the real stopping point and does not claim approved parking.
  await h.act('finishRide', 'broken', undefined, freeQuote.fareJod);
  const freeTrip = h.value.state.trips[0];
  const freeSaved = h.saved;
  h.destroy();
  h = await fresh(freeSaved);
  check('free receipt and actual scooter stopping point persist unchanged after reload', () => {
    assert.equal(h.value.state.trips[0].distanceKm, freeQuote.distanceKm);
    assert.equal(h.value.state.trips[0].fareJod, freeQuote.fareJod);
    assert.equal(h.value.state.scooterPositions.B.latitude, freeTrip.journey.destinationPoint.latitude);
    assert.equal(h.value.state.walletJod, pricing.roundJod(3.25 - freeQuote.fareJod));
  });
  h.destroy();
  check('all fee and discount rows add up exactly to the confirmed currency total', () => {
    for (const distance of [.48, 1.55, 2, 3]) {
      const q = pricing.calculateFare(distance, true, true, { pickup: .1, dropoff: .1 });
      assert.equal(pricing.roundJod(q.standardFareJod - q.passDiscountJod - q.walkDiscountJod + .2), q.fareJod);
      const comparison = pricing.compareCarFare(q.distanceKm, q.fareJod);
      assert.equal(comparison.differenceJod, pricing.roundJod(comparison.carJod - q.fareJod));
      assert.equal(comparison.percent, Math.round(comparison.differenceJod / comparison.carJod * 100));
    }
  });
  h = await fresh();
  await h.act('setFreeRide', true);
  await h.act('requestRide', 'B', rider.fareQuote(h.value.state).fareJod);
  await h.tick(1300);
  await h.act('startAssignedRide');
  await h.tick(1000);
  await h.act('setSimulationPaused', true);
  const chosenStop = rider.previewDropOff(h.value.state, journey.campusPlace('SHAFA'));
  assert.ok(chosenStop);
  const pointBefore = journey.geometryPrefix(rider.plannedRoute(h.value.state).geometry, h.value.state.ride.progress).at(-1);
  await h.act('changeDropOff', chosenStop.point, chosenStop.quote.fareJod);
  check('a free rider can confirm a specific stopping point and its additional cost', () => {
    assert.equal(h.value.state.freeRide, false);
    assert.equal(h.value.state.ride.freeRide, false);
    assert.equal(h.value.state.walletJod, pricing.roundJod(3.25 - chosenStop.quote.fareJod));
    const pointAfter = journey.geometryPrefix(rider.plannedRoute(h.value.state).geometry, h.value.state.ride.progress).at(-1);
    assert.ok(streets.metres(pointBefore, pointAfter) < .01);
  });
  await finish(h, 'smooth');
  check('chosen free-ride endpoint persists as the used scooter location without teleporting', () => {
    assert.equal(h.value.state.trips[0].fareJod, chosenStop.quote.fareJod);
    assert.equal(h.value.state.scooterPositions.B.latitude, chosenStop.point.latitude);
  });
  h.destroy();
  h = await fresh();
  await h.act('setCustomPoint', 'pickup', customPickup);
  const bookedCustomQuote = rider.fareQuote(h.value.state);
  await h.act('reserveRoute', 'A', bookedCustomQuote.fareJod, Date.now() + 86_400_000);
  check('scheduled custom pickup stores and charges exactly the confirmed flexible fee', () => {
    assert.equal(h.value.state.bookings[0].pricing.pickupFlexFeeJod, .10);
    assert.equal(h.value.state.bookings[0].journey.originPoint.latitude, customPickup.latitude);
    assert.equal(h.value.state.walletJod, pricing.roundJod(3.25 - bookedCustomQuote.fareJod));
  });
  await h.act('cancelBooking', h.value.state.bookings[0].id);
  check('scheduled cancellation refunds the full fare including all prepaid flexible fees once', () => assert.equal(h.value.state.walletJod, 3.25));
  h.destroy();
  h = await fresh();
  await h.act('setDestination', 'ASU');
  check('selecting a destination never silently moves pickup or invents a zero-length street route', () => {
    assert.equal(h.value.state.originId, 'ASU');
    assert.equal(h.value.state.destinationId, 'ASU');
    assert.equal(rider.plannedRoute(h.value.state).available, false);
  });
  await h.act('setFreeRide', true);
  await h.act('requestRide', 'B', .15);
  await h.tick(1300);
  await h.act('startAssignedRide');
  await h.act('setSimulationPaused', true);
  await h.act('finishRide', 'smooth', 'parking-A', .15);
  check('a free ride can start without a destination and end immediately without a second unlock', () => {
    assert.equal(h.value.state.walletJod, 3.10);
    assert.equal(h.value.state.trips[0].distanceKm, 0);
    assert.equal(h.value.state.trips[0].fareJod, .15);
    assert.ok(Math.abs(h.value.state.trips[0].arrivalPercent - physics.SCOOTERS.find((s) => s.id === 'B').stateOfCharge * 100) < 1e-10);
    assert.equal(h.value.state.scooterPositions.B.placeId, 'ASU');
  });
  check('approved station endpoints retain their names and custom endpoints without coordinates are unavailable', () => {
    assert.equal(journey.placeIdAt(journey.campusPlace('SPORTS')), 'SPORTS');
    assert.equal(journey.journeyRoute('A', 'CUSTOM', 'SHAFA').available, false);
  });
  h.destroy();
  for (const completion of ['timer', 'continue']) {
    let circuit = await fresh();
    await circuit.act('setFreeRide', true);
    await circuit.act('requestRide', 'B', rider.fareQuote(circuit.value.state).fareJod);
    await circuit.tick(1300);
    await circuit.act('startAssignedRide');
    const fullRoute = rider.plannedRoute(circuit.value.state);
    const actualEndpoint = fullRoute.geometry.at(-1);
    assert.ok(streets.metres(actualEndpoint, journey.campusPlace('ASU')) < .01);
    if (completion === 'timer') {
      await circuit.tick((Math.ceil(fullRoute.distanceKm / (18 / 3600 * 4)) + 1) * 1000);
    } else {
      await circuit.act('advanceRide');
      await circuit.act('advanceRide');
      await circuit.act('advanceRide');
    }
    await circuit.act('finishRide', 'smooth');
    check(`${completion} circuit completion cannot bypass confirmed free-ride settlement`, () => {
      assert.equal(circuit.value.state.ride.progress, 1);
      assert.equal(circuit.value.state.ride.status, 'active');
      assert.equal(circuit.value.state.ride.freeRideSettled, undefined);
      assert.equal(circuit.value.state.trips.length, 0);
      assert.equal(circuit.value.state.walletJod, 3.10);
      assert.equal(circuit.value.state.scooterPositions.B, undefined);
    });
    const pendingSettlement = circuit.saved;
    circuit.destroy();
    circuit = await fresh(pendingSettlement);
    await circuit.act('finishRide', 'broken');
    check(`${completion} completed circuit remains unsettled across reload and blocks all feedback`, () => {
      assert.equal(circuit.value.state.ride.status, 'active');
      assert.equal(circuit.value.state.trips.length, 0);
      assert.equal(circuit.value.state.incidents.length, 0);
      assert.equal(circuit.value.state.walletJod, 3.10);
      assert.equal(circuit.value.storageError, null);
    });
    const settledQuote = rider.freeRideQuote(circuit.value.state);
    assert.ok(settledQuote.fareJod > .15);
    await circuit.act('finishFreeRide', NaN);
    await circuit.act('finishFreeRide', settledQuote.fareJod + .01);
    assert.equal(circuit.value.state.walletJod, 3.10);
    circuit.failSave = true;
    await circuit.act('finishRide', 'smooth', 'parking-A', settledQuote.fareJod);
    check(`${completion} failed settlement save cannot expose feedback or lose the pending charge`, () => {
      assert.equal(circuit.value.state.ride.freeRideSettled, undefined);
      assert.equal(circuit.value.state.walletJod, 3.10);
    });
    circuit.failSave = false;
    await circuit.act('retryStorage');
    await circuit.act('finishRide', 'smooth', 'parking-A', settledQuote.fareJod);
    const afterSettlement = circuit.saved;
    circuit.destroy();
    circuit = await fresh(afterSettlement);
    await circuit.act('finishRide', 'smooth', 'parking-A', settledQuote.fareJod);
    check(`${completion} settlement freezes actual circuit endpoint and collects usage exactly once`, () => {
      assert.equal(circuit.value.state.trips.length, 1);
      assert.equal(circuit.value.state.walletJod, pricing.roundJod(3.25 - settledQuote.fareJod));
      assert.equal(circuit.value.state.trips[0].fareJod, settledQuote.fareJod);
      assert.ok(streets.metres(circuit.value.state.trips[0].journey.destinationPoint, actualEndpoint) < .01);
      assert.ok(Math.abs(circuit.value.state.trips[0].journey.distanceKm - fullRoute.distanceKm) < .000001);
    });
    await circuit.act('finishRide', 'smooth');
    await circuit.act('finishRide', 'smooth');
    check(`${completion} receipt and saved scooter coordinates match the paid completed circuit`, () => {
      assert.equal(circuit.value.state.trips.length, 1);
      const receipt = circuit.value.state.trips[0];
      assert.equal(receipt.fareJod, settledQuote.fareJod);
      assert.ok(Math.abs(receipt.distanceKm - fullRoute.distanceKm) < .000001);
      assert.ok(streets.metres(receipt.journey.destinationPoint, actualEndpoint) < .01);
      assert.ok(streets.metres(circuit.value.state.scooterPositions.B, actualEndpoint) < .01);
      assert.ok(streets.metres(circuit.value.state.scooterPositions.B, journey.campusPlace('SHAFA')) > 100);
      assert.equal(circuit.value.state.walletJod, pricing.roundJod(3.25 - settledQuote.fareJod));
    });
    circuit.destroy();
  }
  // Campus parking uses the actual simulated endpoint and one atomic persisted completion.
  const parking = load('src/engine/parking.ts');
  h = await fresh();
  await assigned(h);
  await h.act('startAssignedRide');
  await h.act('setSimulationPaused', true);
  const departureWallet = h.value.state.walletJod;
  await h.act('finishRide', 'smooth', 'parking-B');
  check('selecting a polygon alone never confirms parking or teleports', () => {
    assert.equal(h.value.state.trips.length, 0);
    assert.equal(h.value.state.walletJod, departureWallet);
    assert.equal(h.value.state.scooterPositions.B, undefined);
  });
  await h.act('advanceRide'); await h.act('advanceRide'); await h.act('advanceRide');
  h.failSave = true;
  await h.act('finishRide', 'smooth', 'parking-B');
  check('failed parking save leaves inventory rewards and trip history unchanged', () => {
    assert.equal(h.value.state.trips.length, 0);
    assert.equal(h.value.state.rewardPoints, 0);
    assert.equal(parking.parkingInventory(h.value.state).find((z) => z.id === 'parking-B').count, 4);
    assert.ok(h.value.storageError);
  });
  h.failSave = false;
  await h.act('retryStorage');
  h.value.finishRide('smooth', 'parking-B'); h.value.finishRide('smooth', 'parking-B');
  await h.settle();
  const parkedId = h.value.state.trips[0].id;
  check('duplicate parking completion commits one arrival and one reward', () => {
    assert.equal(h.value.state.trips.length, 1);
    assert.equal(h.value.state.rewardPoints, 10);
    assert.equal(h.value.state.trips[0].parking.zoneId, 'parking-B');
    assert.equal(parking.parkingInventory(h.value.state).find((z) => z.id === 'parking-B').count, 5);
  });
  const parkedState = h.saved; h.destroy(); h = await fresh(parkedState);
  check('parking evidence and full occupancy hydrate successfully without storage errors', () => {
    assert.equal(h.value.hydrated, true); assert.equal(h.value.storageError, null);
    assert.equal(parking.parkingInventory(h.value.state).find((z) => z.id === 'parking-B').status, 'full');
    assert.equal(h.value.state.trips[0].parking.zoneId, 'parking-B');
  });
  await h.act('claimParkingReward', parkedId); await h.act('claimParkingReward', parkedId);
  assert.equal(h.value.state.rewardPoints, 15);
  await h.act('swapDirection'); await assigned(h); await h.act('startAssignedRide'); await h.act('startAssignedRide');
  check('subsequent ride removes origin-zone occupancy exactly once', () => {
    assert.equal(parking.parkingInventory(h.value.state).find((z) => z.id === 'parking-B').count, 4);
  });
  h.destroy();
  // Another unit now occupies the last place. Commit must reject stale capacity.
  const fullState = JSON.parse(JSON.stringify(parkedState));
  fullState.ride = { ...fullState.ride, status: 'active', scooterId: 'B', progress: 1,
    routeId: 'A', walkAndSave: false, reverseDirection: false, request: { id: 'capacity-race', scooterId: 'B', journey: fullState.trips[0].journey },
    journey: fullState.trips[0].journey };
  fullState.scooterPositions.A = { ...journey.campusPlace('SHAFA'), placeId: 'SHAFA', updatedAt: 1 };
  fullState.trips = []; fullState.rewardPoints = 0;
  h = await fresh(fullState);
  await h.act('finishRide', 'smooth', 'parking-B');
  check('capacity is rechecked at commit and a full zone cannot overflow', () => {
    assert.equal(h.value.state.trips.length, 0);
    assert.equal(parking.parkingInventory(h.value.state).find((z) => z.id === 'parking-B').count, 5);
    assert.equal(rider.previewParking(h.value.state, 'parking-B'), null);
  });
  h.destroy();
  h = await fresh();
  await assigned(h); await h.act('startAssignedRide');
  await h.act('setSimulationPaused', true);
  await h.act('advanceRide'); await h.act('advanceRide'); await h.act('advanceRide');
  const beforeParkingTravel = rider.rideEndpoint(h.value.state);
  const movement = rider.previewParking(h.value.state, 'parking-A');
  assert.ok(movement && !movement.arrived && movement.movement);
  const travelQuote = movement.movement.quote.fareJod;
  const walletBeforeParkingTravel = h.value.state.walletJod;
  await h.act('travelToParking', 'parking-A', travelQuote + .01);
  check('parking travel refuses a stale price without changing geometry or wallet', () => {
    assert.equal(h.value.state.walletJod, walletBeforeParkingTravel);
    assert.ok(streets.metres(rider.rideEndpoint(h.value.state), beforeParkingTravel) < .01);
    assert.equal(h.value.state.ride.parkingTarget, undefined);
  });
  await h.act('travelToParking', 'parking-A', travelQuote);
  check('confirmed parking travel preserves the real endpoint and intended destination', () => {
    assert.equal(h.value.state.ride.parkingTarget, 'parking-A');
    assert.ok(h.value.state.ride.progress < 1);
    assert.ok(streets.metres(rider.rideEndpoint(h.value.state), beforeParkingTravel) < .01);
    assert.ok(streets.metres(h.value.state.ride.intendedDestinationPoint, journey.campusPlace('SHAFA')) < .01);
    assert.equal(h.value.state.trips.length, 0);
    assert.equal(rider.plannedRoute(h.value.state).available, true);
  });
  await h.act('finishRide', 'smooth', 'parking-A');
  assert.equal(h.value.state.trips.length, 0);
  await h.act('advanceRide'); await h.act('advanceRide'); await h.act('advanceRide');
  await h.act('finishRide', 'smooth', 'parking-A');
  check('connected parking continuation completes only after simulated arrival', () => {
    assert.equal(h.value.state.trips.length, 1);
    assert.equal(h.value.state.trips[0].parking.zoneId, 'parking-A');
    assert.ok(streets.metres(h.value.state.scooterPositions.B, journey.campusPlace('ASU')) < .01);
  });
  h.destroy();
  h = await fresh({ walletJod: 3.25, trips: [{ id: 'old-no-evidence', parkingApproved: false, feedback: 'smooth', eligibleAtCompletion: true, destinationZone: 'SHAFA' }] });
  await h.act('confirmParking', 'old-no-evidence'); await h.act('claimParkingReward', 'old-no-evidence');
  check('legacy station names never fabricate parking evidence or new reward eligibility', () => {
    assert.equal(h.value.storageError, null); assert.equal(h.value.state.trips[0].parkingApproved, false);
    assert.equal(h.value.state.trips[0].parking, undefined); assert.equal(h.value.state.rewardPoints, 0);
  });
  h.destroy();
  h = await fresh({ walletJod: .15 });
  await h.act('setFreeRide', true);
  await h.act('requestRide', 'B', .15); await h.tick(1300); await h.act('startAssignedRide');
  await h.act('advanceRide'); await h.act('setSimulationPaused', true);
  const unsafeStop = rider.rideEndpoint(h.value.state);
  const outstanding = rider.freeRideQuote(h.value.state).fareJod;
  await h.act('finishRide', 'broken', undefined, outstanding);
  assert.equal(h.value.state.trips.length, 0);
  h.failSave = true;
  await h.act('reportActiveBreakdown');
  assert.equal(h.value.state.brokenScooterIds.length, 0);
  h.failSave = false; await h.act('retryStorage');
  await h.act('reportActiveBreakdown'); await h.act('reportActiveBreakdown');
  await h.act('setSimulationPaused', false); await h.act('advanceRide'); await h.tick(4000);
  check('unsettled breakdowns can be reported safely without negative balance or unsafe movement', () => {
    assert.equal(h.value.state.walletJod, 0);
    assert.equal(h.value.state.trips.length, 0);
    assert.equal(h.value.state.rewardPoints, 0);
    assert.equal(h.value.state.incidents.length, 1);
    assert.equal(h.value.state.incidents[0].status, 'service-required');
    assert.equal(h.value.state.simulationPaused, true);
    assert.equal(h.value.state.brokenScooterIds.length, 1);
    assert.equal(h.value.state.brokenScooterIds[0], 'B');
    assert.ok(streets.metres(rider.rideEndpoint(h.value.state), unsafeStop) < .01);
  });
  h.destroy();
  const fleet = load('src/engine/fleet.ts');
  h = await fresh();
  const baselineState = h.value.state;
  check('each of five demo zones has three distinct nearby verified benchmark-eligible Pros', () => {
    assert.equal(physics.SCOOTERS.length, 16);
    const positions = new Set();
    for (const zone of journey.CAMPUS_PLACES) {
      const nearby = fleet.nearbyFleet(baselineState, zone).filter((s) =>
        s.motorW === 600 && physics.assessScooter(s, physics.ROUTES.A, 110, 'dry').eligible);
      assert.ok(nearby.length >= 3, zone.id);
      for (const s of nearby) {
        assert.ok(journey.supportedPoint(s));
        assert.ok(fleet.pickupDistance(zone, s) <= fleet.PICKUP_LIMIT_M);
        positions.add(`${s.latitude}:${s.longitude}`);
      }
    }
    assert.ok(positions.size >= 15);
    for (const zone of parking.parkingInventory(baselineState)) assert.ok(zone.count <= zone.capacity);
  });
  const allIds = physics.SCOOTERS.map((s) => s.id);
  check('shared availability excludes grounded held and active units and honors actual locations', () => {
    const s = { ...baselineState, brokenScooterIds: ['B'],
      bookings: [{ id: 'hold', status: 'booked', reservedScooterId: 'P01' }],
      ride: { ...baselineState.ride, status: 'active', scooterId: 'P02' } };
    const ids = fleet.nearbyFleet(s, journey.campusPlace('ASU')).map((s) => s.id);
    assert.ok(!ids.includes('B') && !ids.includes('P01') && !ids.includes('P02'));
    assert.equal(fleet.fleetStatus(s, 'B'), 'grounded');
    const moved = { ...baselineState, scooterPositions: { B: { ...journey.campusPlace('SHAFA'), placeId: 'SHAFA', updatedAt: 1 } } };
    assert.ok(!fleet.nearbyFleet(moved, journey.campusPlace('ASU')).some((s) => s.id === 'B'));
    assert.ok(fleet.nearbyFleet(moved, journey.campusPlace('SHAFA')).some((s) => s.id === 'B'));
    const overridden = fleet.currentFleet({ ...baselineState, fleetOverrides: { B: { stateOfCharge: .05 } } }).find((s) => s.id === 'B');
    assert.equal(overridden.stateOfCharge, .05);
  });
  h.destroy();
  for (const [name, override] of [
    ['zone', { zonePermit: false }], ['grip', { dryGradeCapPct: 0 }],
    ['reserve', { stateOfCharge: .01 }], ['power', { motorW: 1 }],
    ['thermal', { motorTempC: 66 }], ['brakes', { brakesOk: false }],
    ['verification', { specificationsVerified: false }],
  ]) {
    h = await fresh({ ...baselineState, fleetOverrides: Object.fromEntries(allIds.map((id) => [id, override])) });
    await h.act('requestRide', 'B'); await h.tick(2000); await h.act('startAssignedRide');
    check(`fleet exhaustion at ${name} cannot assign unlock or debit`, () => {
      assert.equal(h.value.state.ride.status, 'rejected');
      assert.equal(h.value.state.walletJod, 3.25);
      assert.equal(h.value.state.ride.scooterId, null);
    });
    h.destroy();
  }
  h = await fresh({ ...baselineState, brokenScooterIds: ['B'] });
  await assigned(h);
  const replacementId = h.value.state.ride.scooterId;
  check('grounded preferred unit is automatically replaced on the same confirmed route', () => {
    assert.notEqual(replacementId, 'B');
    assert.equal(h.value.state.ride.routeId, 'A');
    assert.equal(h.value.state.ride.request.scooterId, replacementId);
    assert.equal(h.value.state.ride.request.startingChargePercent, 80);
  });
  await h.act('startAssignedRide'); await finish(h, 'broken');
  await h.act('requestRide', replacementId); await h.tick(1300);
  check('after a breakdown the next safe nearby reserve remains requestable', () => {
    assert.equal(h.value.state.ride.status, 'assigned');
    assert.notEqual(h.value.state.ride.scooterId, replacementId);
    assert.ok(h.value.state.brokenScooterIds.includes(replacementId));
    assert.equal(h.value.state.incidents[0].scooterId, replacementId);
  });
  h.destroy();
  // Mutate authoritative state while the service promise is in flight.
  const service = load('src/services/terrainfitRepository.ts').mockTerrainFitService;
  const evaluate = service.evaluateRequest;
  let releaseDecision;
  service.evaluateRequest = () => new Promise((resolve) => { releaseDecision = resolve; });
  h = await fresh(); await h.act('requestRide', 'B'); await h.tick(1300);
  await h.act('setWeather', 'wet');
  releaseDecision({ assigned: true, reason: 'eligible', pickupEtaMinutes: 2 }); await h.settle();
  check('an asynchronous stale safety approval rechecks current weather and explains a quoted detour', () => {
    assert.equal(h.value.state.ride.status, 'assigned');
    assert.equal(h.value.state.ride.routeId, 'B');
    assert.equal(h.value.state.ride.recovered, true);
    assert.equal(h.value.state.ride.request.weather, 'wet');
    assert.equal(h.value.state.walletJod, 3.25);
  });
  service.evaluateRequest = evaluate;
  h.destroy();
  h = await fresh({ ...baselineState, trips: [completed],
    scooterPositions: { B: { ...journey.campusPlace('ASU'), placeId: 'ASU', updatedAt: 1 } } });
  service.evaluateRequest = () => new Promise((resolve) => { releaseDecision = resolve; });
  await h.act('requestRide', 'B'); await h.tick(1300);
  await h.act('submitTripReport', completed.id, 'brakes');
  releaseDecision({ assigned: true, reason: 'eligible', pickupEtaMinutes: 2 }); await h.settle();
  check('grounding during asynchronous evaluation selects another current eligible unit on the requested route', () => {
    assert.equal(h.value.state.ride.status, 'assigned');
    assert.notEqual(h.value.state.ride.scooterId, 'B');
    assert.equal(h.value.state.ride.routeId, 'A');
    assert.equal(h.value.state.incidents[0].status, 'pending');
    assert.equal(h.value.state.incidents[0].syncStatus, 'local-only');
  });
  service.evaluateRequest = evaluate;
  h.destroy();
  h = await fresh({ ...baselineState, trips: [completed],
    scooterPositions: { B: { ...journey.campusPlace('ASU'), placeId: 'ASU', updatedAt: 1 } } });
  await assigned(h); await h.act('submitTripReport', completed.id, 'brakes');
  await h.act('startAssignedRide');
  check('unlock rejects a unit grounded after assignment without charging or ungrounding it', () => {
    assert.equal(h.value.state.ride.status, 'rejected');
    assert.equal(h.value.state.walletJod, 3.25);
    assert.ok(h.value.state.brokenScooterIds.includes('B'));
  });
  h.destroy();
  h = await fresh();
  h.value.requestRide('B');
  const queuedReset = h.value.resetDemo();
  await h.settle();
  check('reset commit rechecks a request queued before it even when the visible state was idle', () => {
    assert.equal(h.value.state.ride.status, 'requested');
  });
  assert.equal(await queuedReset, false);
  h.destroy();
  h = await fresh();
  h.value.requestRide('B'); h.value.requestRide('B'); await h.settle();
  const requestOnce = h.value.state.ride.request.id;
  check('rapid requests hold only one unit and reset cannot interrupt requested or evaluating state', () => {
    assert.equal(h.value.state.ride.request.id, requestOnce);
    assert.equal(h.value.state.walletJod, 3.25);
  });
  assert.equal(await h.value.resetDemo(), false);
  await h.tick(650); assert.equal(await h.value.resetDemo(), false);
  await h.tick(650); assert.equal(await h.value.resetDemo(), false);
  await h.act('startAssignedRide'); assert.equal(await h.value.resetDemo(), false);
  await h.act('setWeather', 'wet'); await h.act('startAssignedRide');
  h.destroy();
  const dirtyReset = { ...baselineState, walletJod: 1.11, rewardPoints: 25, passType: 'weekly',
    passExpiresAt: Date.now() + 10000, language: 'ar', weather: 'wet', riderWeightKg: 110, rushHour: true,
    brokenScooterIds: ['B'], fleetOverrides: { B: { stateOfCharge: .01 } },
    bookings: [{ id: 'reset-hold', status: 'booked', reservedScooterId: 'P01', routeId: 'A' }],
    scooterPositions: { B: { ...journey.campusPlace('SHAFA'), placeId: 'SHAFA', updatedAt: 1 } },
    incidents: [{ id: 'local-pending', status: 'pending' }], trips: [completed],
    claimedDeficitRideIds: ['old'], claimedParkingRideIds: ['old'], quizClaimed: true };
  h = await fresh(dirtyReset);
  const beforeResetFailure = JSON.stringify(h.value.state);
  h.failSave = true; assert.equal(await h.value.resetDemo(), false); await h.settle();
  check('failed reset leaves all prior in-memory and persisted data intact with actionable error', () => {
    assert.equal(JSON.stringify(h.value.state), beforeResetFailure);
    assert.equal(h.saved.walletJod, 1.11);
    assert.ok(h.value.storageError);
  });
  h.failSave = false;
  const resetFirst = h.value.resetDemo(); const resetSecond = h.value.resetDemo();
  await h.settle();
  assert.equal(await resetFirst, true); assert.equal(await resetSecond, false);
  const resetSnapshot = h.saved;
  h.destroy(); h = await fresh(resetSnapshot);
  check('atomic reset survives reload restores full inventory and finances and keeps adverse conditions', () => {
    const s = h.value.state;
    assert.equal(s.walletJod, 3.25); assert.equal(s.rewardPoints, 0); assert.equal(s.passType, null);
    assert.equal(s.language, 'ar'); assert.equal(s.weather, 'wet'); assert.equal(s.riderWeightKg, 110);
    assert.equal(s.rushHour, true); assert.equal(s.ride.status, 'idle');
    for (const key of ['bookings', 'trips', 'incidents', 'brokenScooterIds', 'claimedDeficitRideIds', 'claimedParkingRideIds']) assert.equal(s[key].length, 0);
    assert.equal(Object.keys(s.scooterPositions).length, 0); assert.equal(Object.keys(s.fleetOverrides).length, 0);
    assert.equal(fleet.currentFleet(s).find((s) => s.id === 'B').stateOfCharge, .48);
    assert.deepEqual(parking.parkingInventory(s), parking.parkingInventory(baselineState));
  });
  h.destroy();
  h = await fresh({ ...dirtyReset, trips: [] });
  check('legacy hydration adds reserves without losing wallet grounding holds positions or batteries', () => {
    const s = h.value.state;
    assert.equal(s.walletJod, 1.11); assert.ok(s.brokenScooterIds.includes('B'));
    assert.equal(fleet.fleetStatus(s, 'P01'), 'reserved');
    assert.equal(fleet.currentFleet(s).find((s) => s.id === 'B').stateOfCharge, .01);
    assert.equal(s.scooterPositions.B.placeId, 'SHAFA');
    assert.equal(fleet.currentFleet(s).length, 16);
  });
  h.destroy();
  h.destroy();
  h = await fresh(undefined, true);
  check('comparison is absent during initial route calculation', () => assert.equal(h.model.comparison, null));
  await h.tick(20);
  const initialComparison = h.model.comparison;
  check('comparison uses current measured quote distance and exact displayed fare', () => {
    assert.ok(initialComparison);
    assert.equal(h.model.fare, h.model.quote.fareJod);
    assert.deepEqual(initialComparison, pricing.compareCarFare(h.model.quote.distanceKm, h.model.fare));
  });
  await h.act('setRoute', 'B');
  check('changing route hides stale comparisons until resolved', () => assert.equal(h.model.comparison, null));
  await h.tick(20);
  check('resolved route refreshes comparison distance', () => {
    assert.equal(h.model.quote.distanceKm, routeB.distanceKm);
    assert.deepEqual(h.model.comparison, pricing.compareCarFare(routeB.distanceKm, h.model.fare));
    assert.equal(h.model.route.id, 'B');
  });
  await h.act('setCustomPoint', 'destination', customDrop);
  check('a new measured destination hides the previous comparison', () => assert.equal(h.model.comparison, null));
  await h.tick(20);
  check('destination changes update measured car distance and include any extra fee', () => {
    assert.notEqual(h.model.quote.distanceKm, routeB.distanceKm);
    assert.equal(h.model.quote.dropoffFlexFeeJod, .1);
    assert.deepEqual(h.model.comparison, pricing.compareCarFare(h.model.quote.distanceKm, h.model.quote.fareJod));
  });
  await h.act('setDestination', 'SHAFA');
  await h.tick(20);
  await h.act('buyPass', 'weekly');
  check('buying Campus Pass refreshes an unconfirmed comparison without a ride debit', () => {
    assert.equal(h.model.quote.passDiscount, true);
    assert.equal(h.model.fare, pricing.calculateFare(routeB.distanceKm, true).fareJod);
    assert.deepEqual(h.model.comparison, pricing.compareCarFare(routeB.distanceKm, h.model.fare));
    assert.equal(h.value.state.walletJod, 2);
  });
  await h.act('setWalkAndSave', true);
  await h.tick(20);
  check('Walk & Save refreshes both comparison distance and total', () => {
    assert.equal(h.model.quote.walkDiscount, true);
    assert.equal(h.model.quote.passDiscount, true);
    assert.deepEqual(h.model.comparison, pricing.compareCarFare(h.model.quote.distanceKm, h.model.fare));
  });
  const beforeRequest = h.value.state.walletJod;
  const quoted = h.model.quote;
  await h.act('requestRide', 'B', quoted.fareJod);
  await h.tick(1300);
  const confirmedComparison = h.model.comparison;
  check('assigned comparison uses frozen quote and exact confirmed total', () => {
    assert.equal(h.value.state.ride.status, 'assigned');
    assert.deepEqual(h.model.quote, quoted);
    assert.equal(h.model.fare, h.value.state.ride.fareJod);
    assert.deepEqual(confirmedComparison, pricing.compareCarFare(quoted.distanceKm, quoted.fareJod));
  });
  // Expire the pass in the persisted snapshot, as if reloading after it expired.
  const frozenState = JSON.parse(JSON.stringify(h.saved));
  frozenState.passExpiresAt = 1;
  h.destroy();
  h = await fresh(frozenState, true);
  await h.tick(20);
  check('pass expiry cannot reprice a confirmed comparison', () => {
    assert.equal(h.model.passActive, false);
    assert.deepEqual(h.model.comparison, confirmedComparison);
    assert.equal(h.model.fare, quoted.fareJod);
  });
  h.value.startAssignedRide();
  h.value.startAssignedRide();
  await h.settle();
  check('compared total is the one-time wallet debit, not a discounted subtotal', () => {
    assert.equal(h.value.state.walletJod, pricing.roundJod(beforeRequest - quoted.fareJod));
    assert.equal(h.value.state.ride.fareJod, quoted.fareJod);
  });
  h.destroy();
  h = await fresh({ walletJod: 3.25, passType: 'weekly', passExpiresAt: null,
    originId: 'CUSTOM', destinationId: 'CUSTOM', originPoint: customPickup, destinationPoint: customDrop,
    scooterPositions: { B: { ...customPickup, placeId: 'CUSTOM', updatedAt: 1 } },
    walkAndSave: true }, true);
  await h.tick(20);
  const stacked = h.model.quote;
  check('stacked discounts and flexible location fees compare the final displayed total', () => {
    assert.equal(stacked.passDiscount, true);
    assert.equal(stacked.walkDiscount, true);
    assert.equal(stacked.pickupFlexFeeJod + stacked.dropoffFlexFeeJod, .2);
    assert.equal(h.model.fare, pricing.roundJod(stacked.rideFareJod + .2));
    assert.deepEqual(h.model.comparison, pricing.compareCarFare(stacked.distanceKm, h.model.fare));
  });
  await h.act('requestRide', 'B', stacked.fareJod);
  await h.tick(1300);
  h.value.startAssignedRide();
  h.value.startAssignedRide();
  await h.settle();
  check('stacked comparison total equals confirmed flexible fare and single debit', () => {
    assert.equal(h.value.state.ride.status, 'active');
    assert.equal(h.value.state.ride.request.pricing.fareJod, stacked.fareJod);
    assert.equal(h.model.fare, stacked.fareJod);
    assert.equal(h.value.state.walletJod, pricing.roundJod(3.25 - stacked.fareJod));
  });
  h.destroy();
  h = await fresh({ walletJod: 3.25, originId: 'CUSTOM', originPoint: { latitude: 0, longitude: 0 } }, true);
  await h.tick(20);
  check('unavailable route has no comparison', () => {
    assert.equal(h.model.route.available, false);
    assert.equal(h.model.comparison, null);
  });
  h.destroy();
  h = await fresh(undefined, true);
  await h.act('setFreeRide', true);
  await h.tick(20);
  check('unlock-only free-ride entry has no comparison', () => {
    assert.equal(h.model.quote.distanceKm, 0);
    assert.equal(h.model.comparison, null);
  });
  // Render the real compact block in both languages, including neutral prices.
  const Comparison = load('components/rider/FareComparison.tsx').FareComparison;
  const kit = load('components/rider/kit.tsx');
  const colors = load('constants/colors.ts').default.light;
  function renderTree(node) {
    if (!node || typeof node !== 'object') return node;
    if (Array.isArray(node)) return node.map(renderTree);
    if (typeof node.type === 'function') return renderTree(node.type(node.props));
    return { ...node, props: { ...node.props, children: renderTree(node.props.children) } };
  }
  function nodes(tree) {
    if (!tree || typeof tree !== 'object') return [];
    if (Array.isArray(tree)) return tree.flatMap(nodes);
    return [tree, ...nodes(tree.props?.children)];
  }
  for (const language of ['en', 'ar']) {
    await h.act('setLanguage', language);
      check(`comparison renders percentage-only savings and neutral higher/equal prices / ${language}`, () => {
        assert.equal(Comparison({ comparison: null }), null);
        for (const [fare, label] of [[.45, 'youSave'], [1.10, 'samePrice'], [1.65, 'carCheaper']]) {
          const rendered = renderTree(React.createElement(Comparison, { comparison: pricing.compareCarFare(1.2, fare), scooterTotal: fare }));
          const all = nodes(rendered);
          const byId = (id) => all.find((node) => node.props?.testID === id);
          assert.equal(byId('comparison-label').props.children[0], kit.COPY[language][label]);
          assert.equal(byId('car-demo-disclaimer'), undefined, 'long explanation hidden until info is opened');
          const actions = all.filter((node) => node.type === 'Pressable');
          assert.equal(actions.length, 1, 'only the info button is interactive; no car booking');
          assert.equal(actions[0].props.testID, 'comparison-info');
          for (const id of ['quoted-fare', 'car-demo-fare', 'comparison-difference']) {
            const value = byId(id);
            assert.equal(value.props.dir, 'ltr');
            assert.equal(value.props.style[0].writingDirection, 'ltr');
          }
          assert.equal(byId('quoted-fare').props.children.flat(Infinity).join(''), `${fare.toFixed(2)} JOD`);
          assert.equal(byId('comparison-difference').props.children.flat(Infinity).join(''),
            fare === .45 ? '59%' : fare === 1.10 ? '0%' : '50%');
          assert.equal(byId('comparison-savings-pill').props.style[1].backgroundColor, fare === .45 ? colors.savingsMint : colors.onPurpleSurface);
        }
      });
  }
  h.destroy();
  console.log(`\n${checks} rider-flow checks passed.`);
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
