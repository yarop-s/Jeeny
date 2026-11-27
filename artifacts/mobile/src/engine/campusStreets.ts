import bundledData from '../../assets/data/asu-map.json';

export interface StreetPoint { latitude: number; longitude: number }
export type CachedRoad = [number, number, number, [number, number][]];
export const CAMPUS_STREETS = (bundledData as unknown as { roads: CachedRoad[] }).roads;

interface StreetNode extends StreetPoint { edges: Map<number, number> }
let nodes: StreetNode[] | undefined;
const pointKey = (latitude: number, longitude: number) => `${latitude.toFixed(6)},${longitude.toFixed(6)}`;
export function metres(a: StreetPoint, b: StreetPoint) {
  const rad = Math.PI / 180;
  const dLat = (b.latitude - a.latitude) * rad;
  const dLon = (b.longitude - a.longitude) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLon / 2) ** 2;
  return 6_371_000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
}
export const geometryMetres = (points: StreetPoint[]) =>
  points.reduce((sum, point, i) => i ? sum + metres(points[i - 1], point) : 0, 0);

function streetGraph(roads = CAMPUS_STREETS) {
  if (roads === CAMPUS_STREETS && nodes) return nodes;
  const result: StreetNode[] = [];
  const ids = new Map<string, number>();
  const nodeId = ([latitude, longitude]: [number, number]) => {
    const key = pointKey(latitude, longitude);
    let index = ids.get(key);
    if (index === undefined) {
      index = result.length;
      ids.set(key, index);
      result.push({ latitude, longitude, edges: new Map() });
    }
    return index;
  };
  for (const road of roads) {
    const points = road[3];
    for (let i = 1; i < points.length; i++) {
      const a = nodeId(points[i - 1]);
      const b = nodeId(points[i]);
      const cost = metres(result[a], result[b]);
      result[a].edges.set(b, cost);
      result[b].edges.set(a, cost);
    }
  }
  if (roads === CAMPUS_STREETS) nodes = result;
  return result;
}

function nearestNode(point: StreetPoint, graph: StreetNode[], toleranceMetres = 150) {
  let best = -1;
  let bestDistance = toleranceMetres; // No invented access road to distant/disconnected points.
  graph.forEach((node, index) => {
    const distance = metres(point, node);
    if (distance < bestDistance) { best = index; bestDistance = distance; }
  });
  return best;
}

export function snapToStreet(point: StreetPoint, toleranceMetres = 150): StreetPoint {
  const graph = streetGraph();
  const index = nearestNode(point, graph, toleranceMetres);
  return index < 0 ? point : { latitude: graph[index].latitude, longitude: graph[index].longitude };
}

/** Local demo street routing, not a certified or live turn-by-turn service. */
export function campusStreetPath(origin: StreetPoint, destination: StreetPoint, detour = false, roads = CAMPUS_STREETS): StreetPoint[] | null {
  const graph = streetGraph(roads);
  const start = nearestNode(origin, graph);
  const end = nearestNode(destination, graph);
  if (start < 0 || end < 0 || start === end) return null;
  let blocked: [number, number] | null = null;
  if (detour) {
    const direct = campusStreetPath(origin, destination, false, roads);
    if (!direct || direct.length < 3) return null;
    const middle = Math.floor(direct.length / 2);
    blocked = [nearestNode(direct[middle - 1], graph), nearestNode(direct[middle], graph)];
  }
  const distance = new Map<number, number>([[start, 0]]);
  const previous = new Map<number, number>();
  const heap: [number, number][] = [[0, start]];
  const push = (entry: [number, number]) => {
    heap.push(entry);
    let i = heap.length - 1;
    while (i > 0) {
      const parent = Math.floor((i - 1) / 2);
      if (heap[parent][0] <= heap[i][0]) break;
      [heap[parent], heap[i]] = [heap[i], heap[parent]];
      i = parent;
    }
  };
  const pop = () => {
    const first = heap[0];
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      while (true) {
        let child = i * 2 + 1;
        if (child >= heap.length) break;
        if (child + 1 < heap.length && heap[child + 1][0] < heap[child][0]) child++;
        if (heap[i][0] <= heap[child][0]) break;
        [heap[i], heap[child]] = [heap[child], heap[i]];
        i = child;
      }
    }
    return first;
  };
  while (heap.length) {
    const [cost, current] = pop();
    if (cost !== distance.get(current)) continue;
    if (current === end) {
      const ids = [current];
      while (ids[ids.length - 1] !== start) ids.push(previous.get(ids[ids.length - 1])!);
      return ids.reverse().map((id) => ({
        latitude: graph[id].latitude, longitude: graph[id].longitude,
      }));
    }
    for (const [next, step] of graph[current].edges) {
      if (blocked && ((blocked[0] === current && blocked[1] === next) || (blocked[1] === current && blocked[0] === next))) continue;
      const candidate = cost + step;
      if (candidate < (distance.get(next) ?? Infinity)) {
        distance.set(next, candidate);
        previous.set(next, current);
        push([candidate, next]);
      }
    }
  }
  return null;
}
