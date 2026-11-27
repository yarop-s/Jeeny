// @ts-ignore node test runner types are not in the mobile tsconfig
import test from 'node:test';
// @ts-ignore node assert types are not in the mobile tsconfig
import assert from 'node:assert/strict';
import { fitViewport, fromUnit, pinchStep, rasterZoom, resizeViewport, tileGrid, toUnit, unitAt, wheelZoom, zoomAround, MAX_ZOOM } from './mapGestures';

const size = { w: 400, h: 300 };
const start = { zoom: 15.3, ...toUnit({ latitude: 32.0435, longitude: 35.9012 }) };
const v = { zoom: start.zoom, cx: start.x, cy: start.y };

test('inline resize preserves points under fingers and round-trips without refitting', () => {
  const expanded = { ...size, h: size.h + 120 };
  let resized = v;
  let previous = size;
  for (let h = size.h + 5; h <= expanded.h; h += 5) {
    const next = { ...size, h };
    resized = resizeViewport(resized, previous, next);
    previous = next;
    for (const p of [{ x: 80, y: 70 }, { x: 200, y: 180 }]) {
      const before = unitAt(v, size, p.x, p.y);
      const after = unitAt(resized, next, p.x, p.y);
      assert.ok(Math.abs(before.x - after.x) < 1e-12 && Math.abs(before.y - after.y) < 1e-12);
    }
    assert.equal(resized.zoom, v.zoom);
  }
  const collapsed = resizeViewport(resized, expanded, size);
  assert.ok(Math.abs(collapsed.cx - v.cx) < 1e-12 && Math.abs(collapsed.cy - v.cy) < 1e-12);
});

test('focal zoom keeps the point under the cursor fixed', () => {
  const before = unitAt(v, size, 90, 70);
  const after = unitAt(zoomAround(v, size, 90, 70, 16.7), size, 90, 70);
  assert.ok(Math.abs(before.x - after.x) < 1e-12 && Math.abs(before.y - after.y) < 1e-12);
});
test('pinch doubles scale by one zoom level and follows midpoint', () => {
  const next = pinchStep(v, size, { x: 200, y: 150, d: 50 }, { x: 210, y: 150, d: 100 });
  assert.ok(Math.abs(next.zoom - (v.zoom + 1)) < 1e-9);
  const anchor = unitAt(v, size, 200, 150);
  const moved = unitAt(next, size, 210, 150);
  assert.ok(Math.abs(anchor.x - moved.x) < 1e-12);
});
test('zoom clamps and raster zoom is integer', () => {
  assert.equal(zoomAround(v, size, 0, 0, 40).zoom, MAX_ZOOM);
  assert.equal(rasterZoom(15.6), 16);
  assert.ok(tileGrid(v, size).every((t) => t.key.startsWith('15/')));
});
test('wheel zoom bounded, round trip projection', () => {
  assert.ok(wheelZoom(-10000) <= 1 && wheelZoom(100) < 0);
  const u = toUnit({ latitude: 32.04, longitude: 35.9 });
  const g = fromUnit(u.x, u.y);
  assert.ok(Math.abs(g.latitude - 32.04) < 1e-9);
  assert.ok(fitViewport([{ latitude: 32.04, longitude: 35.89 }, { latitude: 32.05, longitude: 35.91 }], size));
});
