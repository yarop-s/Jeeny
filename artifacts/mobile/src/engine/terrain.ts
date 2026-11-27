import { geometryMetres, metres, type StreetPoint } from './campusStreets';

export type TerrainSource = 'modeled-demo' | 'cached-elevation' | 'unavailable';
export interface ElevationSample {
  elevationM: number | null;
  source: TerrainSource;
  validity: 'valid' | 'missing' | 'invalid' | 'unreliable';
}
export interface TerrainProfile {
  version: 1;
  geometryKey: string;
  samples: ElevationSample[];
}
export const TERRAIN_COLORS = { downhill: '#0EA5E9', gentle: '#10B981', moderate: '#F59E0B', steep: '#EF4444', unavailable: '#6B7280' } as const;
export function terrainBand(grade: number | null): keyof typeof TERRAIN_COLORS {
  if (grade === null || !Number.isFinite(grade)) return 'unavailable';
  return grade < 0 ? 'downhill' : grade < 3.5 ? 'gentle' : grade < 8 ? 'moderate' : 'steep';
}
export const geometryKey = (geometry: StreetPoint[]) => geometry.map((p) => `${p.latitude},${p.longitude}`).join(';');
const unknownSample = (): ElevationSample => ({ elevationM: null, source: 'unavailable', validity: 'missing' });
export const unavailableProfile = (geometry: StreetPoint[]): TerrainProfile => ({
  version: 1, geometryKey: geometryKey(geometry), samples: geometry.map(unknownSample),
});
const valid = (s?: ElevationSample) => s?.validity === 'valid' &&
  (s.source === 'modeled-demo' || s.source === 'cached-elevation') && typeof s.elevationM === 'number' && Number.isFinite(s.elevationM);
export function profileAligned(geometry: StreetPoint[], profile?: TerrainProfile): profile is TerrainProfile {
  return profile?.version === 1 && profile.geometryKey === geometryKey(geometry) && Array.isArray(profile.samples) && profile.samples.length === geometry.length;
}
function buildTerrainSegments(geometry: StreetPoint[], profile?: TerrainProfile) {
  const aligned = profileAligned(geometry, profile);
  return geometry.slice(1).flatMap((b, i) => {
    const a = geometry[i];
    const distanceM = metres(a, b);
    if (!Number.isFinite(distanceM) || distanceM <= 0.000001) return [];
    const start = aligned ? profile.samples[i] : undefined;
    const end = aligned ? profile.samples[i + 1] : undefined;
    const rawGrade = valid(start) && valid(end) && start!.source === end!.source
      ? (end!.elevationM! - start!.elevationM!) / distanceM * 100 : null;
    // Remove only distance-interpolation noise on explicit demo data.
    // Keep even arbitrarily small descents negative, never flatten them into green.
    const rounded = rawGrade === null ? null : start!.source === 'modeled-demo'
      ? Math.round(rawGrade * 1e9) / 1e9 : Number(rawGrade.toPrecision(15));
    const gradePct = rounded === 0 && rawGrade !== 0 ? rawGrade : rounded;
    return [{ a, b, distanceM, gradePct, source: gradePct === null ? 'unavailable' as const : start!.source,
      color: TERRAIN_COLORS[terrainBand(gradePct)] }];
  });
}
type Segments = ReturnType<typeof buildTerrainSegments>;
const segmentCache = new WeakMap<StreetPoint[], { profile?: TerrainProfile; segments: Segments }>();
/** Geometry/profile snapshots are immutable; ride ticks and map drags reuse derived grades. */
export function terrainSegments(geometry: StreetPoint[], profile?: TerrainProfile): Segments {
  const cached = segmentCache.get(geometry);
  if (cached && cached.profile === profile) return cached.segments;
  const segments = buildTerrainSegments(geometry, profile);
  segmentCache.set(geometry, { profile, segments });
  return segments;
}
export function terrainMetrics(geometry: StreetPoint[], profile?: TerrainProfile) {
  const segments = terrainSegments(geometry, profile);
  const known = geometry.every((p) => Number.isFinite(p.latitude) && Number.isFinite(p.longitude)) &&
    segments.length > 0 && segments.every((s) => s.gradePct !== null && Number.isFinite(s.gradePct));
  return {
    known,
    modeled: segments.some((s) => s.source === 'modeled-demo'),
    ascentM: Math.round(segments.reduce((sum, s) => sum + Math.max(0, (s.gradePct ?? 0) * s.distanceM / 100), 0) * 1e6) / 1e6,
    descentM: Math.round(segments.reduce((sum, s) => sum + Math.max(0, -(s.gradePct ?? 0) * s.distanceM / 100), 0) * 1e6) / 1e6,
    maxClimbPct: Math.max(0, ...segments.map((s) => s.gradePct ?? 0)),
    maxDescentPct: Math.max(0, ...segments.map((s) => -(s.gradePct ?? 0))),
  };
}
const lerp = (a: StreetPoint, b: StreetPoint, t: number): StreetPoint => ({
  latitude: a.latitude + (b.latitude - a.latitude) * t,
  longitude: a.longitude + (b.longitude - a.longitude) * t,
});
/** Insert exact distance transitions, retaining the connected road polyline. */
export function modeledClimb(points: StreetPoint[], climbM: number, gradePct: number) {
  const geometry: StreetPoint[] = points.length ? [points[0]] : [];
  const distances = [0];
  let covered = 0;
  for (let i = 1; i < points.length; i++) {
    const length = metres(points[i - 1], points[i]);
    if (covered < climbM && covered + length > climbM) {
      // Linear latitude/longitude fractions are not exactly geodesic distance fractions.
      let lo = 0; let hi = 1;
      for (let n = 0; n < 50; n++) {
        const mid = (lo + hi) / 2;
        if (metres(points[i - 1], lerp(points[i - 1], points[i], mid)) < climbM - covered) lo = mid;
        else hi = mid;
      }
      geometry.push(lerp(points[i - 1], points[i], (lo + hi) / 2));
      distances.push(climbM);
    }
    covered += length;
    geometry.push(points[i]); distances.push(covered);
  }
  const profile: TerrainProfile = { version: 1, geometryKey: geometryKey(geometry),
    samples: distances.map((d) => ({ elevationM: Math.min(d, climbM) * gradePct / 100, source: 'modeled-demo', validity: 'valid' })) };
  return { geometry, profile };
}
export function reverseTerrain(geometry: StreetPoint[], profile?: TerrainProfile) {
  const reversed = [...geometry].reverse();
  return { geometry: reversed, profile: profileAligned(geometry, profile)
    ? { ...profile, geometryKey: geometryKey(reversed), samples: [...profile.samples].reverse() }
    : unavailableProfile(reversed) };
}
/** Locate a point on an existing edge; never infer elevation from route endpoints. */
function edgeFraction(p: StreetPoint, a: StreetPoint, b: StreetPoint) {
  const dx = b.longitude - a.longitude; const dy = b.latitude - a.latitude;
  const den = dx * dx + dy * dy;
  if (!den) return null;
  const t = ((p.longitude - a.longitude) * dx + (p.latitude - a.latitude) * dy) / den;
  return t >= -1e-8 && t <= 1 + 1e-8 && metres(p, lerp(a, b, t)) < 0.02 ? Math.max(0, Math.min(1, t)) : null;
}
/** Reuse only covered edges, inserting source transitions. New streets stay unknown. */
export function alignTerrain(points: StreetPoint[], sourceGeometry: StreetPoint[], source?: TerrainProfile) {
  const geometry: StreetPoint[] = [];
  const edgeSamples: [ElevationSample, ElevationSample][] = [];
  const sampleOn = (edge: number, p: StreetPoint): ElevationSample => {
    if (!profileAligned(sourceGeometry, source)) return unknownSample();
    const t = edgeFraction(p, sourceGeometry[edge], sourceGeometry[edge + 1]);
    const a = source.samples[edge]; const b = source.samples[edge + 1];
    return t !== null && valid(a) && valid(b) && a.source === b.source
      ? { ...a, elevationM: a.elevationM! + (b.elevationM! - a.elevationM!) * t } : unknownSample();
  };
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]; const b = points[i];
    if (metres(a, b) <= 0.000001) continue;
    const inserts = sourceGeometry.map((p) => ({ p, t: edgeFraction(p, a, b) }))
      .filter((x): x is { p: StreetPoint; t: number } => x.t !== null && x.t > 1e-8 && x.t < 1 - 1e-8)
      .sort((x, y) => x.t - y.t);
    const edgePoints = [a, ...inserts.map((x) => x.p), b];
    if (!geometry.length) geometry.push(a);
    for (let j = 1; j < edgePoints.length; j++) {
      const start = edgePoints[j - 1]; const end = edgePoints[j];
      if (metres(start, end) <= 0.000001) continue;
      const edge = sourceGeometry.findIndex((p, k) => k < sourceGeometry.length - 1 &&
        edgeFraction(start, p, sourceGeometry[k + 1]) !== null && edgeFraction(end, p, sourceGeometry[k + 1]) !== null);
      edgeSamples.push(edge < 0 ? [unknownSample(), unknownSample()] : [sampleOn(edge, start), sampleOn(edge, end)]);
      geometry.push(end);
    }
  }
  // Samples at shared vertices must agree. Unknown adjacency stays unknown (conservative).
  const samples = geometry.map((_, i) => {
    const left = edgeSamples[i - 1]?.[1]; const right = edgeSamples[i]?.[0];
    if (left && right && (!valid(left) || !valid(right) || left.source !== right.source || Math.abs(left.elevationM! - right.elevationM!) > 0.01)) return unknownSample();
    return left ?? right ?? unknownSample();
  });
  const profile: TerrainProfile = { version: 1, geometryKey: geometryKey(geometry), samples };
  return { geometry, profile };
}

export function terrainRouteFields(geometry: StreetPoint[], terrain?: TerrainProfile) {
  const profile = profileAligned(geometry, terrain) ? terrain : unavailableProfile(geometry);
  const metrics = terrainMetrics(geometry, profile);
  return { terrain: profile, distanceKm: geometryMetres(geometry) / 1000,
    elevationGainM: metrics.ascentM, gradePct: Math.max(metrics.maxClimbPct, metrics.maxDescentPct),
    profileNote: metrics.known ? metrics.modeled ? 'Cached street distance · modeled demo terrain (not measured)' : 'Cached elevation estimates' : 'Terrain unavailable · eligibility cannot be verified' };
}

/** Join already profiled connected pieces; relative demo heights may have different datums. */
export function joinTerrain(a: { geometry: StreetPoint[]; terrain?: TerrainProfile }, b: { geometry: StreetPoint[]; terrain?: TerrainProfile }) {
  if (!a.geometry.length) return { geometry: b.geometry, profile: b.terrain ?? unavailableProfile(b.geometry) };
  if (!b.geometry.length) return { geometry: a.geometry, profile: a.terrain ?? unavailableProfile(a.geometry) };
  if (metres(a.geometry.at(-1)!, b.geometry[0]) > 0.02) throw new Error('Terrain pieces are not connected');
  const ap = profileAligned(a.geometry, a.terrain) ? a.terrain : unavailableProfile(a.geometry);
  const bp = profileAligned(b.geometry, b.terrain) ? b.terrain : unavailableProfile(b.geometry);
  const last = ap.samples.at(-1)!; const first = bp.samples[0];
  const offset = valid(last) && valid(first) ? last.elevationM! - first.elevationM! : null;
  const geometry = [...a.geometry, ...b.geometry.slice(1)];
  const samples = [...ap.samples, ...bp.samples.slice(1).map((s) => offset !== null && valid(s) ? { ...s, elevationM: s.elevationM! + offset } : unknownSample())];
  return { geometry, profile: { version: 1 as const, geometryKey: geometryKey(geometry), samples } };
}
