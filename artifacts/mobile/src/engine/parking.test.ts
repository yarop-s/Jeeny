// @ts-ignore Node test runner is not part of the native runtime types.
import test from 'node:test';
// @ts-ignore Node test runner is not part of the native runtime types.
import assert from 'node:assert/strict';
import { insideZone, nearestParkingAlternative, PARKING_DEMO, PARKING_ZONES, parkingInventory, parkingOptions, parkingStatus } from './parking';
import { campusPlace, POINT_SNAP_TOLERANCE_M, supportedPoint } from './journey';
import { metres } from './campusStreets';
import { SCOOTERS } from './physics';

const idle = { scooterPositions: {}, ride: { status: 'idle', scooterId: null } };
test('editable status boundaries, inclusive containment and capacity counts', () => {
  assert.equal(parkingStatus(3, 5), 'available');
  assert.equal(parkingStatus(4, 5), 'nearly-full');
  assert.equal(parkingStatus(5, 5), 'full');
  for (const z of PARKING_ZONES) {
    assert.ok(insideZone(z.accessPoint, z));
    assert.ok(insideZone(z.polygon[0], z));
    assert.ok(!insideZone({ latitude: 0, longitude: 0 }, z));
    assert.ok(supportedPoint(z.accessPoint));
  }
  const atB = { ...campusPlace('SHAFA'), placeId: 'SHAFA' as const, updatedAt: 1 };
  const parked = { ...idle, scooterPositions: { B: atB } };
  assert.equal(parkingInventory(parked).find((z) => z.label === 'B')!.count, 5);
  const riding = { ...parked, ride: { status: 'active', scooterId: 'B' } };
  assert.equal(parkingInventory(riding).find((z) => z.label === 'B')!.count, 4);
  assert.deepEqual(parkingInventory(riding), parkingInventory(riding));
});
test('recommendations balance distance/capacity and deterministically exclude full/unreachable zones', () => {
  const destination = campusPlace('SHAFA');
  const options = parkingOptions(idle, destination);
  assert.equal(options.find((z) => z.label === 'C')!.usable, false);
  assert.ok(options.filter((z) => z.usable).every((z) => z.distanceM <= PARKING_DEMO.nearbyMetres));
  assert.deepEqual(options, parkingOptions(idle, destination));
  const clones = PARKING_ZONES.map((z) => ({ ...z, accessPoint: destination, backgroundCount: 0, capacity: 10 }));
  const noParkedUnits = { ...idle, scooterPositions: Object.fromEntries(SCOOTERS.map((s) => [s.id, { ...s, placeId: 'CUSTOM' as const, updatedAt: 0, parkingZoneId: null }])) };
  const tied = parkingOptions(noParkedUnits, destination, clones);
  assert.deepEqual(tied.map((z) => z.id), ['parking-A', 'parking-B', 'parking-C']);
  const capacityBalance = clones.map((z, i) => ({ ...z, backgroundCount: i === 0 ? 9 : 0 }));
  assert.equal(parkingOptions(noParkedUnits, destination, capacityBalance)[0].id, 'parking-B');
  assert.equal(parkingOptions(idle, destination, clones.map((z) => ({ ...z, backgroundCount: z.capacity }))).some((z) => z.usable), false);
  assert.equal(parkingOptions(idle, { latitude: 0, longitude: 0 }).some((z) => z.usable), false);
  assert.ok(nearestParkingAlternative(idle, destination));
});
test('snap tolerance rejects distant and invalid coordinates without invented road access', () => {
  const station = campusPlace('ASU');
  assert.ok(supportedPoint(station));
  const near = { latitude: station.latitude + 0.00001, longitude: station.longitude };
  const snapped = supportedPoint(near)!;
  assert.ok(snapped && metres(near, snapped) <= POINT_SNAP_TOLERANCE_M);
  assert.equal(supportedPoint({ latitude: NaN, longitude: 35.9 }), null);
  assert.equal(supportedPoint({ latitude: 0, longitude: 0 }), null);
});
