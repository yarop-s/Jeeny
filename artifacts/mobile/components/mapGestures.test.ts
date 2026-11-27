// @ts-ignore node test runner types are not in the mobile tsconfig
import test from 'node:test';
// @ts-ignore node assert types are not in the mobile tsconfig
import assert from 'node:assert/strict';
import { fitViewport, fromUnit, pinchStep, rasterZoom, resizeBoundedViewport, resizeViewport, tileGrid, toUnit, unitAt, wheelZoom, zoomAround, MAX_ZOOM } from './mapGestures';
import { fleetMarkerLabels } from './fleetMarkers';

const size = { w: 400, h: 300 };
const start = { zoom: 15.3, ...toUnit({ latitude: 32.0435, longitude: 35.9012 }) };
const v = { zoom: start.zoom, cx: start.x, cy: start.y };

test('bounded mode resize preserves center and visible context without cropping', () => {
  const smaller = { w: size.w, h: size.h / 2 };
  const compact = resizeBoundedViewport(v, size, smaller);
  assert.equal(compact.cx, v.cx);
  assert.equal(compact.cy, v.cy);
  assert.equal(compact.zoom, v.zoom - 1);
  assert.deepEqual(resizeBoundedViewport(compact, smaller, size), v);
  assert.deepEqual(resizeBoundedViewport(v, { w: 0, h: 0 }, size), v);
});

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

test('nearby fleet labels remain individually tappable without changing actual marker coordinates', () => {
  const markers = ['B', 'P01', 'P02', 'P06', 'P07', 'P08', 'A'].map((id) => ({ id, point: { x: 180, y: 90 } }));
  const labels = fleetMarkerLabels(markers, { w: 360, h: 150 }, [{ x: 180, y: 90 }]);
  assert.deepEqual(labels, fleetMarkerLabels(markers, { w: 360, h: 150 }, [{ x: 180, y: 90 }]));
  labels.forEach((marker, i) => {
    assert.deepEqual(marker.point, markers[i].point);
    assert.ok(marker.label.x >= 20 && marker.label.x <= 340 && marker.label.y >= 68 && marker.label.y <= 136);
    assert.ok(Math.abs(marker.label.x - 180) >= 34 || Math.abs(marker.label.y - 90) >= 30);
    labels.slice(0, i).forEach((other) => assert.ok(
      Math.abs(marker.label.x - other.label.x) >= 38 || Math.abs(marker.label.y - other.label.y) >= 34));
  });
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
