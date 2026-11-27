import type { Pt, Size } from './mapGestures';

/**
 * Spread overlapping tappable labels, not vehicle coordinates. Leader lines keep
 * the actual street position visible; the passport/selection still uses unit ID.
 */
export function fleetMarkerLabels<T extends { id: string; point: Pt }>(markers: T[], size: Size, stations: Pt[] = []) {
  const placed: Pt[] = [];
  return markers.map((marker) => {
    let label: Pt | undefined;
    const fits = (next: Pt) => placed.every((p) => Math.abs(p.x - next.x) >= 38 || Math.abs(p.y - next.y) >= 34) &&
      stations.every((p) => Math.abs(p.x - next.x) >= 34 || Math.abs(p.y - next.y) >= 30);
    outer: for (const radius of [0, 36, 60, 84, 108]) {
      for (let i = 0; i < 12; i++) {
        const angle = i * Math.PI / 6;
        const next = {
          x: Math.max(20, Math.min(size.w - 20, marker.point.x + radius * Math.cos(angle))),
          y: Math.max(68, Math.min(size.h - 30, marker.point.y - 20 + radius * Math.sin(angle))),
        };
        if (fits(next)) {
          label = next;
          break outer;
        }
      }
    }
    // Dense compact maps may need a label farther from its actual point.
    // Fill remaining clear slots rather than silently stacking unit identities.
    if (!label) {
      const slots: Pt[] = [];
      for (let y = 68; y <= size.h - 14; y += 34) {
        for (let x = 20; x <= size.w - 20; x += 38) slots.push({ x, y });
      }
      label = slots.sort((a, b) => Math.hypot(a.x - marker.point.x, a.y - marker.point.y) -
        Math.hypot(b.x - marker.point.x, b.y - marker.point.y)).find(fits);
    }
    label ??= marker.point;
    placed.push(label);
    return { ...marker, label };
  });
}
