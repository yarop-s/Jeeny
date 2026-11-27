import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, PanResponder, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import type { GestureResponderEvent, LayoutChangeEvent } from 'react-native';
import Svg, { Circle, G, Polyline } from 'react-native-svg';
import { CAMPUS_STREETS } from '@/src/engine/campusStreets';
import { Bike, LocateFixed, MapPin, Minus, Plus, Compass, WifiOff, X } from 'lucide-react-native';
import { useColors } from '@/hooks/useColors';
import { CAMPUS_PLACES, MAP_CENTER } from '@/src/engine/journey';
import type { MapCoordinate, PlaceId } from '@/src/engine/journey';
import { geometryKey, terrainSegments, type TerrainProfile } from '@/src/engine/terrain';

const TILE = 256;
const MIN_ZOOM = 12;
const MAX_ZOOM = 19;
const DEFAULT_ZOOM = 15;
const NATIVE = Platform.OS !== 'web';

function project(point: MapCoordinate, zoom: number) {
  const scale = TILE * 2 ** zoom;
  const sin = Math.sin((point.latitude * Math.PI) / 180);
  return {
    x: ((point.longitude + 180) / 360) * scale,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale,
  };
}
function unproject(x: number, y: number, zoom: number): MapCoordinate {
  const scale = TILE * 2 ** zoom;
  const longitude = (x / scale) * 360 - 180;
  const latitude = (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / scale))) * 180) / Math.PI;
  return { latitude, longitude };
}

/** Bounding box of the bundled street network = supported routing area. */
const COVERAGE = (() => {
  let s = 90; let n = -90; let w = 180; let e = -180;
  CAMPUS_STREETS.forEach((road) => road[3].forEach(([lat, lon]) => {
    s = Math.min(s, lat); n = Math.max(n, lat); w = Math.min(w, lon); e = Math.max(e, lon);
  }));
  return { s, n, w, e };
})();
const inCoverage = (p: MapCoordinate) => p.latitude >= COVERAGE.s && p.latitude <= COVERAGE.n && p.longitude >= COVERAGE.w && p.longitude <= COVERAGE.e;

export interface MapScooter {
  id: string;
  latitude: number;
  longitude: number;
  lastUsed: boolean;
}

type PickMode = 'pickup' | 'destination' | null;

interface CampusMapProps {
  geometry: MapCoordinate[];
  terrain?: TerrainProfile;
  walkingGeometry: MapCoordinate[];
  originId: PlaceId | string;
  destinationId: PlaceId | string;
  originPoint?: MapCoordinate | null;
  destinationPoint?: MapCoordinate | null;
  scooters: MapScooter[];
  movingScooterId?: string | null;
  movingScooterPoint?: MapCoordinate | null;
  pickMode: PickMode;
  arabic: boolean;
  disabled: boolean;
  height?: number;
  labels: { setPickup: string; setDest: string; tilesOffline: string; demoPath: string; stations: string; close: string; outside: string; recenter: string };
  onScooterPress: (id: string) => void;
  onPickStation: (mode: 'pickup' | 'destination', id: PlaceId) => void;
  onPickCoordinate?: (mode: 'pickup' | 'destination', point: MapCoordinate) => void;
}

/** Street network projected once per zoom; memoised so ride ticks never re-render ~900 polylines. */
const StreetLayer = memo(function StreetLayer({ streets, tx, ty, w, h, color }: { streets: { cls: number; pts: string }[]; tx: number; ty: number; w: number; h: number; color: string }) {
  return (
    <Svg pointerEvents="none" width={w} height={h} style={StyleSheet.absoluteFill}>
      <G transform={`translate(${tx} ${ty})`}>
        {streets.map((road, i) => (
          <Polyline key={i} points={road.pts} fill="none" stroke={color} strokeWidth={road.cls <= 2 ? 5 : 3} strokeLinecap="round" strokeLinejoin="round" />
        ))}
      </G>
    </Svg>
  );
});

function fitView(geometry: MapCoordinate[], w: number, h: number) {
  let s = 90; let n = -90; let we = 180; let e = -180;
  [...geometry, ...CAMPUS_PLACES].forEach((p) => { s = Math.min(s, p.latitude); n = Math.max(n, p.latitude); we = Math.min(we, p.longitude); e = Math.max(e, p.longitude); });
  const centerGeo = { latitude: (s + n) / 2, longitude: (we + e) / 2 };
  let zoom = MIN_ZOOM;
  for (let z = 18; z >= MIN_ZOOM; z -= 1) {
    const a = project({ latitude: n, longitude: we }, z);
    const b = project({ latitude: s, longitude: e }, z);
    if (Math.abs(b.x - a.x) <= w - 70 && Math.abs(b.y - a.y) <= h - 60) { zoom = z; break; }
  }
  return { zoom, center: project(centerGeo, zoom) };
}

export function CampusMap({
  geometry, terrain, walkingGeometry, originId, destinationId, originPoint, destinationPoint, scooters, movingScooterId, movingScooterPoint,
  pickMode, arabic, disabled, height = 210, labels, onScooterPress, onPickStation, onPickCoordinate,
}: CampusMapProps) {
  const c = useColors();
  const [size, setSize] = useState({ w: 0, h: height });
  const [zoom, setZoom] = useState(DEFAULT_ZOOM);
  const [center, setCenter] = useState(() => project(MAP_CENTER, DEFAULT_ZOOM));
  const [drag, setDrag] = useState({ dx: 0, dy: 0 });
  const [failed, setFailed] = useState<Record<string, true>>({});
  const [callout, setCallout] = useState<PlaceId | null>(null);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const webDrag = useRef<{ x: number; y: number; dragging: boolean } | null>(null);
  const suppressTap = useRef(false);
  // Browsers may start native image dragging before RN's responder captures a mouse.
  // Pointer capture is web-only; native continues to use PanResponder.
  const webPointerHandlers = Platform.OS === 'web' ? {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      if (e.button !== 0 || (e.target as HTMLElement).closest?.('[role="button"]')) return;
      webDrag.current = { x: e.clientX, y: e.clientY, dragging: false };
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      const start = webDrag.current;
      if (!start) return;
      const dx = e.clientX - start.x; const dy = e.clientY - start.y;
      if (!start.dragging && Math.abs(dx) <= 6 && Math.abs(dy) <= 6) return;
      start.dragging = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      setDrag({ dx, dy });
    },
    onPointerUp: (e: React.PointerEvent<HTMLElement>) => {
      const start = webDrag.current;
      if (start?.dragging) {
        const dx = e.clientX - start.x; const dy = e.clientY - start.y;
        setCenter((prev) => ({ x: prev.x - dx, y: prev.y - dy }));
        suppressTap.current = true;
      }
      webDrag.current = null;
      setDrag({ dx: 0, dy: 0 });
    },
    onPointerCancel: () => { webDrag.current = null; setDrag({ dx: 0, dy: 0 }); },
  } : {};

  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 6 || Math.abs(g.dy) > 6,
      onMoveShouldSetPanResponderCapture: (_e, g) => Math.abs(g.dx) > 6 || Math.abs(g.dy) > 6,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_e, g) => setDrag({ dx: g.dx, dy: g.dy }),
      onPanResponderRelease: (_e, g) => {
        setCenter((prev) => ({ x: prev.x - g.dx, y: prev.y - g.dy }));
        setDrag({ dx: 0, dy: 0 });
      },
      onPanResponderTerminate: () => setDrag({ dx: 0, dy: 0 }),
    }),
  ).current;

  // Fit each newly selected route exactly once (by geometry key). Never on progress or pan.
  const geomKey = useMemo(() => geometry.length > 1 ? geometryKey(geometry) : '', [geometry]);
  const fittedKey = useRef('');
  const geometryRef = useRef(geometry);
  geometryRef.current = geometry;
  useEffect(() => {
    if (!size.w || !geomKey || fittedKey.current === geomKey) return;
    fittedKey.current = geomKey;
    const v = fitView(geometryRef.current, size.w, size.h);
    setZoom(v.zoom);
    setCenter(v.center);
  }, [geomKey, size.w, size.h]);

  const cx = center.x - drag.dx;
  const cy = center.y - drag.dy;
  const tx = size.w / 2 - cx;
  const ty = size.h / 2 - cy;
  const toScreen = (p: MapCoordinate) => {
    const w = project(p, zoom);
    return { x: w.x + tx, y: w.y + ty };
  };

  const tiles = useMemo(() => {
    if (!size.w) return [];
    const list: { key: string; left: number; top: number }[] = [];
    const max = 2 ** zoom;
    const x0 = Math.floor((cx - size.w / 2) / TILE);
    const x1 = Math.floor((cx + size.w / 2) / TILE);
    const y0 = Math.floor((cy - size.h / 2) / TILE);
    const y1 = Math.floor((cy + size.h / 2) / TILE);
    for (let x = x0; x <= x1; x += 1) {
      for (let y = y0; y <= y1; y += 1) {
        if (x < 0 || y < 0 || x >= max || y >= max) continue;
        list.push({ key: `${zoom}/${x}/${y}`, left: x * TILE - cx + size.w / 2, top: y * TILE - cy + size.h / 2 });
      }
    }
    return list;
  }, [cx, cy, size.w, size.h, zoom]);

  const streets = useMemo(() => CAMPUS_STREETS.map((road) => ({
    cls: road[0],
    pts: road[3].map(([lat, lon]) => { const w = project({ latitude: lat, longitude: lon }, zoom); return `${w.x.toFixed(1)},${w.y.toFixed(1)}`; }).join(' '),
  })), [zoom]);

  const changeZoom = (delta: number) => {
    const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoomRef.current + delta));
    if (next === zoomRef.current) return;
    const factor = 2 ** (next - zoomRef.current);
    setCenter((prev) => ({ x: prev.x * factor, y: prev.y * factor }));
    setZoom(next);
  };
  const recenter = () => {
    if (geometry.length > 1 && size.w) {
      const v = fitView(geometry, size.w, size.h);
      setZoom(v.zoom); setCenter(v.center);
    } else {
      setZoom(DEFAULT_ZOOM); setCenter(project(MAP_CENTER, DEFAULT_ZOOM));
    }
  };

  const segments = useMemo(() => terrainSegments(geometry, terrain), [geometry, terrain]);
  const projectedSegments = useMemo(() => segments.map((s) => {
    const a = project(s.a, zoom); const b = project(s.b, zoom);
    return { color: s.color, points: `${a.x},${a.y} ${b.x},${b.y}` };
  }), [segments, zoom]);
  const route = geometry.map(toScreen);
  const anyFailed = Object.keys(failed).length > 0;
  const viewCenter = unproject(cx, cy, zoom);
  const outside = !inCoverage(viewCenter);
  const onLayout = (e: LayoutChangeEvent) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height });

  const stationTap = (id: PlaceId) => {
    if (disabled && !pickMode) return;
    if (pickMode) onPickStation(pickMode, id);
    else setCallout((cur) => (cur === id ? null : id));
  };
  const backgroundTap = (e: GestureResponderEvent) => {
    if (suppressTap.current) { suppressTap.current = false; return; }
    if (!pickMode) { setCallout(null); return; }
    let { locationX, locationY } = e.nativeEvent;
    if (Platform.OS === 'web') {
      const rect = (e.currentTarget as unknown as HTMLElement).getBoundingClientRect();
      const event = e.nativeEvent as unknown as MouseEvent;
      locationX = event.clientX - rect.left;
      locationY = event.clientY - rect.top;
    }
    if (typeof locationX !== 'number' || typeof locationY !== 'number') return;
    const point = unproject(locationX - tx, locationY - ty, zoom);
    onPickCoordinate?.(pickMode, point);
  };

  const calloutPlace = callout ? CAMPUS_PLACES.find((p) => p.id === callout) : null;
  const calloutPos = calloutPlace ? toScreen(calloutPlace) : null;
  const staticScooters = movingScooterPoint && movingScooterId ? scooters.filter((s) => s.id !== movingScooterId) : scooters;

  const pins: { key: string; point: MapCoordinate; color: string }[] = [];
  if (originPoint) pins.push({ key: 'origin', point: originPoint, color: c.success });
  if (destinationPoint) pins.push({ key: 'dest', point: destinationPoint, color: c.magenta });

  return (
    <View
      {...(Platform.OS === 'web' ? ({ dir: 'ltr' } as object) : {})}
      style={[styles.container, { height, backgroundColor: c.mapBase, borderColor: pickMode ? c.magenta : c.border }, Platform.OS !== 'web' ? { direction: 'ltr' } : { userSelect: 'none', touchAction: 'none' } as object]}
      onLayout={onLayout}
      accessibilityLabel={arabic ? 'خريطة الحرم الجامعي، اسحب للتنقل' : 'Campus map, drag to pan'}
      {...(Platform.OS === 'web' ? webPointerHandlers as object : pan.panHandlers)}
    >
      {size.w ? <StreetLayer streets={streets} tx={tx} ty={ty} w={size.w} h={size.h} color={c.white} /> : null}
      {tiles.map((tile) =>
        failed[tile.key] ? null : (
          <Image
            key={tile.key}
            source={{ uri: `https://tile.openstreetmap.org/${tile.key}.png` }}
            {...(Platform.OS === 'web' ? { draggable: false } as object : {})}
            onError={() => setFailed((prev) => ({ ...prev, [tile.key]: true }))}
            style={[styles.tile, { left: tile.left, top: tile.top }]}
            accessibilityIgnoresInvertColors
          />
        ),
      )}
      <Pressable
        testID="map-surface"
        accessibilityLabel={pickMode ? (arabic ? 'اضغط لاختيار نقطة' : 'Tap to choose a point') : undefined}
        onPress={backgroundTap}
        style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(243,244,247,0.18)' }]}
      />
      {size.w ? (
        <Svg pointerEvents="none" width={size.w} height={size.h} style={StyleSheet.absoluteFill}>
          <Polyline points={walkingGeometry.map(toScreen).map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke={c.slateSoft} strokeWidth={4} strokeDasharray="5 5" />
          <G transform={`translate(${tx} ${ty})`}>
            {projectedSegments.map((s, i) => <Polyline key={`outline-${i}`} points={s.points} fill="none" stroke={c.slate} strokeWidth={10} strokeLinecap="round" strokeLinejoin="round" />)}
            {projectedSegments.map((s, i) => <Polyline key={`halo-${i}`} points={s.points} fill="none" stroke={c.white} strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" />)}
            {projectedSegments.map((s, i) => <Polyline key={`terrain-${i}`} points={s.points} fill="none" stroke={s.color} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />)}
          </G>
          {route.length ? <Circle cx={route[0].x} cy={route[0].y} r={5} fill={c.success} stroke={c.white} strokeWidth={2} /> : null}
          {route.length ? <Circle cx={route[route.length - 1].x} cy={route[route.length - 1].y} r={5} fill={c.magenta} stroke={c.white} strokeWidth={2} /> : null}
        </Svg>
      ) : null}

      {size.w ? CAMPUS_PLACES.map((place, index) => {
        const p = toScreen(place);
        const role = place.id === originId && !originPoint ? 'origin' : place.id === destinationId && !destinationPoint ? 'dest' : null;
        const ring = role === 'origin' ? c.success : role === 'dest' ? c.magenta : c.purple;
        return (
          <Pressable
            key={place.id}
            accessibilityRole="button"
            accessibilityLabel={`${arabic ? 'محطة تجريبية' : 'Demo station'} ${index + 1}: ${arabic ? place.nameAr : place.name}`}
            testID={`map-station-${place.id.toLowerCase()}`}
            onPress={() => stationTap(place.id)}
            hitSlop={8}
            style={[styles.station, { left: p.x - 15, top: p.y - 15, borderColor: ring, backgroundColor: role ? ring : c.white }]}
          >
            <Text style={[styles.stationNum, { color: role ? c.white : c.purple }]}>{index + 1}</Text>
          </Pressable>
        );
      }) : null}

      {size.w ? pins.map((pin) => {
        const p = toScreen(pin.point);
        return (
          <View key={pin.key} pointerEvents="none" testID={`map-pin-${pin.key}`} style={[styles.pin, { left: p.x - 14, top: p.y - 30 }]}>
            <View style={[styles.pinHead, { backgroundColor: pin.color, borderColor: c.white }]}><MapPin size={14} color={c.white} /></View>
            <View style={[styles.pinTail, { backgroundColor: pin.color }]} />
          </View>
        );
      }) : null}

      {size.w ? staticScooters.map((s) => {
        const p = toScreen(s);
        return (
          <Pressable
            key={s.id}
            accessibilityRole="button"
            accessibilityLabel={`${arabic ? 'سكوتر' : 'Scooter'} ${s.id}${s.lastUsed ? (arabic ? '، استُخدم وتُرك هنا' : ', used and left here') : ''}`}
            testID={`map-scooter-${s.id.toLowerCase()}`}
            onPress={() => onScooterPress(s.id)}
            hitSlop={8}
            style={[styles.scooter, { left: p.x - 16, top: p.y - 34, backgroundColor: c.magenta }]}
          >
            <Bike size={14} color={c.white} />
            <Text style={styles.scooterId}>{s.id}</Text>
            {s.lastUsed ? <View style={[styles.lastDot, { backgroundColor: c.purple, borderColor: c.white }]} /> : null}
          </Pressable>
        );
      }) : null}

      {size.w && movingScooterId && movingScooterPoint ? (
        <View pointerEvents="box-none" style={[styles.layer, { transform: [{ translateX: tx }, { translateY: ty }] }]}>
          <MovingMarker id={movingScooterId} point={movingScooterPoint} zoom={zoom} arabic={arabic} onPress={onScooterPress} />
        </View>
      ) : null}

      {calloutPlace && calloutPos ? (
        <View style={[styles.callout, { left: Math.min(Math.max(8, calloutPos.x - 95), size.w - 198), top: Math.max(6, calloutPos.y - 104), backgroundColor: c.card, borderColor: c.border }]}>
          <View style={styles.calloutHead}>
            <Text numberOfLines={1} style={[styles.calloutTitle, { color: c.slate }]}>{arabic ? calloutPlace.nameAr : calloutPlace.name}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={labels.close} hitSlop={10} onPress={() => setCallout(null)}>
              <X size={14} color={c.mutedForeground} />
            </Pressable>
          </View>
          <View style={styles.calloutRow}>
            <Pressable accessibilityRole="button" testID="callout-set-pickup" style={[styles.calloutBtn, { backgroundColor: c.purpleSoft }]} onPress={() => { setCallout(null); onPickStation('pickup', calloutPlace.id); }}>
              <Text style={[styles.calloutBtnText, { color: c.purple }]}>{labels.setPickup}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" testID="callout-set-destination" style={[styles.calloutBtn, { backgroundColor: c.magenta }]} onPress={() => { setCallout(null); onPickStation('destination', calloutPlace.id); }}>
              <Text style={[styles.calloutBtnText, { color: c.white }]}>{labels.setDest}</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      <View style={[styles.controls, height < 160 && { gap: 3 }]}>
        <MapButton compact={height < 160} label={arabic ? 'تكبير' : 'Zoom in'} testID="map-zoom-in" onPress={() => changeZoom(1)}><Plus size={17} color={c.slate} /></MapButton>
        <MapButton compact={height < 160} label={arabic ? 'تصغير' : 'Zoom out'} testID="map-zoom-out" onPress={() => changeZoom(-1)}><Minus size={17} color={c.slate} /></MapButton>
        <MapButton compact={height < 160} label={labels.recenter} testID="map-recenter" onPress={recenter}><LocateFixed size={16} color={c.purple} /></MapButton>
      </View>

      {outside ? (
        <Pressable accessibilityRole="button" testID="map-outside-area" onPress={recenter} style={[styles.offline, { backgroundColor: c.card }]}>
          <Compass size={12} color={c.magenta} />
          <Text style={[styles.offlineText, { color: c.slate }]} numberOfLines={2}>{labels.outside} · {labels.recenter}</Text>
        </Pressable>
      ) : anyFailed ? (
        <View style={[styles.offline, { backgroundColor: c.card }]}>
          <WifiOff size={12} color={c.warning} />
          <Text style={[styles.offlineText, { color: c.slateSoft }]} numberOfLines={1}>{labels.tilesOffline}</Text>
        </View>
      ) : (
        <View pointerEvents="none" style={[styles.legend, { backgroundColor: 'rgba(255,255,255,0.9)' }]}>
          <View style={[styles.legendStation, { borderColor: c.purple }]} />
          <Text style={[styles.legendText, { color: c.slateSoft }]}>{labels.stations}</Text>
          <View style={[styles.legendScooter, { backgroundColor: c.magenta }]} />
          <Text style={[styles.legendText, { color: c.slateSoft }]}>{arabic ? 'سكوتر' : 'Scooter'}</Text>
        </View>
      )}
      <Text pointerEvents="none" numberOfLines={1} style={[styles.attribution, { color: c.slateSoft, writingDirection: 'ltr' }]}>© OpenStreetMap contributors</Text>
    </View>
  );
}

/** Ride scooter glides between 1 s simulated positions; only this view animates. */
function MovingMarker({ id, point, zoom, arabic, onPress }: { id: string; point: MapCoordinate; zoom: number; arabic: boolean; onPress: (id: string) => void }) {
  const c = useColors();
  const pos = useRef(new Animated.ValueXY(project(point, zoom))).current;
  const lastZoom = useRef(zoom);
  useEffect(() => {
    const w = project(point, zoom);
    if (lastZoom.current !== zoom) {
      lastZoom.current = zoom;
      pos.stopAnimation();
      pos.setValue(w);
      return;
    }
    const anim = Animated.timing(pos, { toValue: w, duration: 950, easing: Easing.linear, useNativeDriver: NATIVE });
    anim.start();
    return () => anim.stop();
  }, [point.latitude, point.longitude, zoom, pos]);
  return (
    <Animated.View style={[styles.movingWrap, { transform: [{ translateX: pos.x }, { translateY: pos.y }] }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${arabic ? 'سكوترك (محاكاة)' : 'Your scooter (simulated)'} ${id}`}
        testID="map-moving-scooter"
        onPress={() => onPress(id)}
        hitSlop={8}
        style={[styles.scooter, styles.moving, { backgroundColor: c.purple, borderColor: c.white }]}
      >
        <Bike size={14} color={c.white} />
        <Text style={styles.scooterId}>{id}</Text>
      </Pressable>
    </Animated.View>
  );
}

function MapButton({ children, onPress, label, testID, compact }: { children: React.ReactNode; onPress: () => void; label: string; testID: string; compact?: boolean }) {
  const c = useColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} testID={testID} onPress={onPress} style={({ pressed }) => [styles.mapBtn, compact && { width: 30, height: 30, borderRadius: 9 }, { backgroundColor: c.card, opacity: pressed ? 0.75 : 1 }]}>
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { borderRadius: 22, overflow: 'hidden', borderWidth: 1.5, position: 'relative' },
  tile: { position: 'absolute', width: TILE, height: TILE },
  layer: { position: 'absolute', left: 0, top: 0, width: 0, height: 0, overflow: 'visible' },
  station: { position: 'absolute', width: 30, height: 30, borderRadius: 15, borderWidth: 2.5, alignItems: 'center', justifyContent: 'center' },
  stationNum: { fontSize: 13, fontWeight: '800' },
  pin: { position: 'absolute', width: 28, alignItems: 'center' },
  pinHead: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  pinTail: { width: 3, height: 6, borderRadius: 2 },
  scooter: { position: 'absolute', width: 32, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 1, shadowColor: '#3B0A2A', shadowOpacity: 0.22, shadowRadius: 4, shadowOffset: { width: 0, height: 2 }, elevation: 3 },
  movingWrap: { position: 'absolute', left: 0, top: 0 },
  moving: { left: -17, top: -34, width: 34, height: 30, borderWidth: 2 },
  scooterId: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
  lastDot: { position: 'absolute', top: -4, right: -4, width: 11, height: 11, borderRadius: 6, borderWidth: 2 },
  controls: { position: 'absolute', right: 8, top: 8, gap: 6 },
  mapBtn: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center', shadowColor: '#0F172A', shadowOpacity: 0.12, shadowRadius: 4, shadowOffset: { width: 0, height: 1 }, elevation: 2 },
  callout: { position: 'absolute', width: 190, borderRadius: 14, borderWidth: 1, padding: 8, gap: 6, shadowColor: '#0F172A', shadowOpacity: 0.16, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 5 },
  calloutHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  calloutTitle: { fontSize: 13, fontWeight: '700', flex: 1 },
  calloutRow: { flexDirection: 'row', gap: 6 },
  calloutBtn: { flex: 1, minHeight: 34, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  calloutBtnText: { fontSize: 11.5, fontWeight: '700', textAlign: 'center' },
  offline: { position: 'absolute', left: 8, top: 8, right: 52, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 5, borderRadius: 10 },
  offlineText: { fontSize: 11.5, fontWeight: '600', flex: 1 },
  legend: { position: 'absolute', left: 8, top: 8, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 10 },
  legendStation: { width: 10, height: 10, borderRadius: 5, borderWidth: 2, backgroundColor: '#FFFFFF' },
  legendScooter: { width: 10, height: 10, borderRadius: 3, marginLeft: 4 },
  legendText: { fontSize: 10.5, fontWeight: '600' },
  attribution: { position: 'absolute', left: 6, bottom: 4, fontSize: 9, backgroundColor: 'rgba(255,255,255,0.82)', paddingHorizontal: 5, paddingVertical: 1, borderRadius: 5, overflow: 'hidden' },
});
