/** Pure viewport math for CampusMap: fractional zoom, focal pinch/wheel, integer raster tiles. */
export const TILE = 256;
export const MIN_ZOOM = 12;
export const MAX_ZOOM = 19;
export const DRAG_SLOP = 6;

export interface Viewport { zoom: number; cx: number; cy: number }
export interface Size { w: number; h: number }
export interface Pt { x: number; y: number }
export interface TouchSummary extends Pt { d: number }
interface Geo { latitude: number; longitude: number }

export const clampZoom = (z: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));
export const worldSize = (z: number) => TILE * 2 ** z;
export const rasterZoom = (z: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(z)));
export const exceedsSlop = (dx: number, dy: number) => Math.abs(dx) > DRAG_SLOP || Math.abs(dy) > DRAG_SLOP;

/** Web Mercator in unit space (0..1). */
export function toUnit(p: Geo): Pt {
  const sin = Math.min(0.9999, Math.max(-0.9999, Math.sin((p.latitude * Math.PI) / 180)));
  return { x: (p.longitude + 180) / 360, y: 0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI) };
}
export function fromUnit(x: number, y: number): Geo {
  return { latitude: (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI, longitude: x * 360 - 180 };
}
export function unitAt(v: Viewport, s: Size, sx: number, sy: number): Pt {
  const W = worldSize(v.zoom);
  return { x: v.cx + (sx - s.w / 2) / W, y: v.cy + (sy - s.h / 2) / W };
}
export function panBy(v: Viewport, dx: number, dy: number): Viewport {
  const W = worldSize(v.zoom);
  return { zoom: v.zoom, cx: v.cx - dx / W, cy: v.cy - dy / W };
}
/** Reveal new area at the bottom/right without moving existing hit targets. */
export function resizeViewport(v: Viewport, before: Size, after: Size): Viewport {
  const W = worldSize(v.zoom);
  return { ...v, cx: v.cx + (after.w - before.w) / (2 * W), cy: v.cy + (after.h - before.h) / (2 * W) };
}
/** Keep the same geographic center and visible context when the bounded map yields space. */
export function resizeBoundedViewport(v: Viewport, before: Size, after: Size): Viewport {
  if (!before.w || !before.h || !after.w || !after.h) return v;
  const ratio = Math.min(after.w, after.h) / Math.min(before.w, before.h);
  return { ...v, zoom: clampZoom(v.zoom + Math.log2(ratio)) };
}
/** Keeps the unit point under (fx, fy) fixed while zooming. */
export function zoomAround(v: Viewport, s: Size, fx: number, fy: number, next: number): Viewport {
  const zoom = clampZoom(next);
  const u = unitAt(v, s, fx, fy);
  const W = worldSize(zoom);
  return { zoom, cx: u.x - (fx - s.w / 2) / W, cy: u.y - (fy - s.h / 2) / W };
}
export function touchSummary(pts: Pt[]): TouchSummary {
  if (!pts.length) return { x: 0, y: 0, d: 0 };
  if (pts.length === 1) return { ...pts[0], d: 0 };
  const [a, b] = pts;
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) };
}
/** One incremental pinch/pan step: scale about previous midpoint, then follow midpoint. */
export function pinchStep(v: Viewport, s: Size, prev: TouchSummary, next: TouchSummary): Viewport {
  const zoomed = prev.d > 4 && next.d > 4 ? zoomAround(v, s, prev.x, prev.y, v.zoom + Math.log2(next.d / prev.d)) : v;
  return panBy(zoomed, next.x - prev.x, next.y - prev.y);
}
export function wheelZoom(deltaY: number, deltaMode = 0) {
  const px = deltaMode === 1 ? deltaY * 16 : deltaMode === 2 ? deltaY * 400 : deltaY;
  return Math.max(-1, Math.min(1, -px * 0.0025));
}
export function tileGrid(v: Viewport, s: Size) {
  const z = rasterZoom(v.zoom);
  const scale = worldSize(v.zoom) / worldSize(z);
  const size = TILE * scale;
  const cx = v.cx * worldSize(z);
  const cy = v.cy * worldSize(z);
  const max = 2 ** z;
  const out: { key: string; left: number; top: number; size: number }[] = [];
  if (!s.w || !s.h) return out;
  const x0 = Math.floor((cx - s.w / 2 / scale) / TILE); const x1 = Math.floor((cx + s.w / 2 / scale) / TILE);
  const y0 = Math.floor((cy - s.h / 2 / scale) / TILE); const y1 = Math.floor((cy + s.h / 2 / scale) / TILE);
  for (let x = x0; x <= x1; x += 1) for (let y = y0; y <= y1; y += 1) {
    if (x < 0 || y < 0 || x >= max || y >= max) continue;
    out.push({ key: `${z}/${x}/${y}`, left: Math.floor((x * TILE - cx) * scale + s.w / 2), top: Math.floor((y * TILE - cy) * scale + s.h / 2), size: Math.ceil(size) + 1 });
  }
  return out;
}
export function fitViewport(points: Geo[], s: Size, maxZoom = 18): Viewport | null {
  if (!points.length || !s.w || !s.h) return null;
  let x0 = 1; let x1 = 0; let y0 = 1; let y1 = 0;
  points.forEach((p) => { const u = toUnit(p); x0 = Math.min(x0, u.x); x1 = Math.max(x1, u.x); y0 = Math.min(y0, u.y); y1 = Math.max(y1, u.y); });
  const spanX = Math.max(1e-9, x1 - x0); const spanY = Math.max(1e-9, y1 - y0);
  const z = Math.min(Math.log2(Math.max(20, s.w - 70) / (spanX * TILE)), Math.log2(Math.max(20, s.h - 60) / (spanY * TILE)));
  return { zoom: clampZoom(Math.min(maxZoom, z)), cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
}
export function lerpViewport(a: Viewport, b: Viewport, t: number): Viewport {
  return { zoom: a.zoom + (b.zoom - a.zoom) * t, cx: a.cx + (b.cx - a.cx) * t, cy: a.cy + (b.cy - a.cy) * t };
}
