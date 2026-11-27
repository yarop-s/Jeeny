import React, { useMemo, useRef, useState } from 'react';
import { Image, PanResponder, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import type { LayoutChangeEvent } from 'react-native';
import Svg, { Circle, G, Polyline } from 'react-native-svg';
import { CAMPUS_STREETS } from '@/src/engine/campusStreets';
import { Bike, LocateFixed, Minus, Plus, WifiOff, X } from 'lucide-react-native';
import { useColors } from '@/hooks/useColors';
import { CAMPUS_PLACES, MAP_CENTER } from '@/src/engine/journey';
import type { MapCoordinate, PlaceId } from '@/src/engine/journey';

const TILE = 256;
const MIN_ZOOM = 14;
const MAX_ZOOM = 18;
const DEFAULT_ZOOM = 14;

function project(point: MapCoordinate, zoom: number) {
  const scale = TILE * 2 ** zoom;
  const sin = Math.sin((point.latitude * Math.PI) / 180);
  return {
    x: ((point.longitude + 180) / 360) * scale,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale,
  };
}

export interface MapScooter {
  id: string;
  latitude: number;
  longitude: number;
  lastUsed: boolean;
}

interface CampusMapProps {
  geometry: MapCoordinate[];
  walkingGeometry: MapCoordinate[];
  originId: PlaceId;
  destinationId: PlaceId;
  scooters: MapScooter[];
  pickMode: 'pickup' | 'destination' | null;
  arabic: boolean;
  disabled: boolean;
  height?: number;
  labels: { setPickup: string; setDest: string; tilesOffline: string; demoPath: string; stations: string; close: string };
  onScooterPress: (id: string) => void;
  onPickStation: (mode: 'pickup' | 'destination', id: PlaceId) => void;
}

export function CampusMap({
  geometry, walkingGeometry, originId, destinationId, scooters, pickMode, arabic, disabled, height = 214, labels, onScooterPress, onPickStation,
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

  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 5 || Math.abs(g.dy) > 5,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_e, g) => setDrag({ dx: g.dx, dy: g.dy }),
      onPanResponderRelease: (_e, g) => {
        setCenter((prev) => ({ x: prev.x - g.dx, y: prev.y - g.dy }));
        setDrag({ dx: 0, dy: 0 });
      },
      onPanResponderTerminate: () => setDrag({ dx: 0, dy: 0 }),
    }),
  ).current;

  const cx = center.x - drag.dx;
  const cy = center.y - drag.dy;
  const toScreen = (p: MapCoordinate) => {
    const w = project(p, zoom);
    return { x: w.x - cx + size.w / 2, y: w.y - cy + size.h / 2 };
  };

  const tiles = useMemo(() => {
    if (!size.w) return [];
    const list: { key: string; x: number; y: number; left: number; top: number }[] = [];
    const max = 2 ** zoom;
    const x0 = Math.floor((cx - size.w / 2) / TILE);
    const x1 = Math.floor((cx + size.w / 2) / TILE);
    const y0 = Math.floor((cy - size.h / 2) / TILE);
    const y1 = Math.floor((cy + size.h / 2) / TILE);
    for (let x = x0; x <= x1; x += 1) {
      for (let y = y0; y <= y1; y += 1) {
        if (x < 0 || y < 0 || x >= max || y >= max) continue;
        list.push({ key: `${zoom}/${x}/${y}`, x, y, left: x * TILE - cx + size.w / 2, top: y * TILE - cy + size.h / 2 });
      }
    }
    return list;
  }, [cx, cy, size.w, size.h, zoom]);

  // Bundled street network from the original asu-map.json, projected once per zoom level.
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
    setZoom(DEFAULT_ZOOM);
    setCenter(project(MAP_CENTER, DEFAULT_ZOOM));
  };

  const route = geometry.map(toScreen);
  const points = route.map((p) => `${p.x},${p.y}`).join(' ');
  const anyFailed = Object.keys(failed).length > 0;
  const onLayout = (e: LayoutChangeEvent) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height });

  const stationTap = (id: PlaceId) => {
    if (disabled) return;
    if (pickMode) onPickStation(pickMode, id);
    else setCallout((cur) => (cur === id ? null : id));
  };

  const calloutPlace = callout ? CAMPUS_PLACES.find((p) => p.id === callout) : null;
  const calloutPos = calloutPlace ? toScreen(calloutPlace) : null;

  return (
    <View
      {...(Platform.OS === 'web' ? ({ dir: 'ltr' } as object) : {})}
      style={[styles.container, { height, backgroundColor: c.mapBase, borderColor: pickMode ? c.purple : c.border }, Platform.OS !== 'web' && { direction: 'ltr' }]}
      onLayout={onLayout}
      accessibilityLabel={arabic ? 'خريطة الحرم الجامعي، اسحب للتنقل' : 'Campus map, drag to pan'}
      {...pan.panHandlers}
    >
      {size.w ? (
        <Svg pointerEvents="none" width={size.w} height={size.h} style={StyleSheet.absoluteFill}>
          <G transform={`translate(${size.w / 2 - cx} ${size.h / 2 - cy})`}>
            {streets.map((road, i) => (
              <Polyline key={i} points={road.pts} fill="none" stroke={c.white} strokeWidth={road.cls <= 2 ? 5 : 3} strokeLinecap="round" strokeLinejoin="round" />
            ))}
          </G>
        </Svg>
      ) : null}
      {tiles.map((tile) =>
        failed[tile.key] ? null : (
          <Image
            key={tile.key}
            source={{ uri: `https://tile.openstreetmap.org/${tile.key}.png` }}
            onError={() => setFailed((prev) => ({ ...prev, [tile.key]: true }))}
            style={[styles.tile, { left: tile.left, top: tile.top }]}
            accessibilityIgnoresInvertColors
          />
        ),
      )}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(243,244,247,0.18)' }]} />
      {size.w ? (
        <Svg pointerEvents="none" width={size.w} height={size.h} style={StyleSheet.absoluteFill}>
          <Polyline points={walkingGeometry.map(toScreen).map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke={c.slateSoft} strokeWidth={4} strokeDasharray="5 5" />
          <Polyline points={points} fill="none" stroke={c.white} strokeWidth={9} strokeLinecap="round" strokeLinejoin="round" />
          <Polyline points={points} fill="none" stroke={c.purple} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
          {route.length ? <Circle cx={route[0].x} cy={route[0].y} r={5} fill={c.success} stroke={c.white} strokeWidth={2} /> : null}
          {route.length ? <Circle cx={route[route.length - 1].x} cy={route[route.length - 1].y} r={5} fill={c.magenta} stroke={c.white} strokeWidth={2} /> : null}
        </Svg>
      ) : null}

      {size.w ? CAMPUS_PLACES.map((place, index) => {
        const p = toScreen(place);
        const role = place.id === originId ? 'origin' : place.id === destinationId ? 'dest' : null;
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

      {size.w ? scooters.map((s) => {
        const p = toScreen(s);
        return (
          <Pressable
            key={s.id}
            accessibilityRole="button"
            accessibilityLabel={`${arabic ? 'سكوتر' : 'Scooter'} ${s.id}${s.lastUsed ? (arabic ? '، آخر موقف' : ', last drop-off') : ''}`}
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

      <View style={styles.controls}>
        <MapButton label="Zoom in" testID="map-zoom-in" onPress={() => changeZoom(1)}><Plus size={17} color={c.slate} /></MapButton>
        <MapButton label="Zoom out" testID="map-zoom-out" onPress={() => changeZoom(-1)}><Minus size={17} color={c.slate} /></MapButton>
        <MapButton label="Recenter map" testID="map-recenter" onPress={recenter}><LocateFixed size={16} color={c.purple} /></MapButton>
      </View>

      {anyFailed ? (
        <View style={[styles.offline, { backgroundColor: c.card }]}>
          <WifiOff size={12} color={c.warning} />
          <Text style={[styles.offlineText, { color: c.slateSoft }]} numberOfLines={1}>{labels.tilesOffline}</Text>
        </View>
      ) : (
        <View style={[styles.legend, { backgroundColor: 'rgba(255,255,255,0.9)' }]}>
          <View style={[styles.legendStation, { borderColor: c.purple }]} />
          <Text style={[styles.legendText, { color: c.slateSoft }]}>{labels.stations}</Text>
          <View style={[styles.legendScooter, { backgroundColor: c.magenta }]} />
          <Text style={[styles.legendText, { color: c.slateSoft }]}>{arabic ? 'سكوتر' : 'Scooter'}</Text>
        </View>
      )}
      <Text style={[styles.attribution, { color: c.slateSoft }]}>© OpenStreetMap contributors · {labels.demoPath}</Text>
    </View>
  );
}

function MapButton({ children, onPress, label, testID }: { children: React.ReactNode; onPress: () => void; label: string; testID: string }) {
  const c = useColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} testID={testID} onPress={onPress} style={({ pressed }) => [styles.mapBtn, { backgroundColor: c.card, opacity: pressed ? 0.75 : 1 }]}>
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { borderRadius: 22, overflow: 'hidden', borderWidth: 1.5, position: 'relative' },
  tile: { position: 'absolute', width: TILE, height: TILE },
  station: { position: 'absolute', width: 30, height: 30, borderRadius: 15, borderWidth: 2.5, alignItems: 'center', justifyContent: 'center' },
  stationNum: { fontSize: 13, fontWeight: '800' },
  scooter: { position: 'absolute', width: 32, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 1, shadowColor: '#3B0A2A', shadowOpacity: 0.22, shadowRadius: 4, shadowOffset: { width: 0, height: 2 }, elevation: 3 },
  scooterId: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
  lastDot: { position: 'absolute', top: -4, right: -4, width: 11, height: 11, borderRadius: 6, borderWidth: 2 },
  controls: { position: 'absolute', right: 8, top: 8, gap: 6 },
  mapBtn: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center', shadowColor: '#0F172A', shadowOpacity: 0.12, shadowRadius: 4, shadowOffset: { width: 0, height: 1 }, elevation: 2 },
  callout: { position: 'absolute', width: 190, borderRadius: 14, borderWidth: 1, padding: 8, gap: 6, shadowColor: '#0F172A', shadowOpacity: 0.16, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 5 },
  calloutHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  calloutTitle: { fontSize: 13, fontWeight: '700', flex: 1 },
  calloutRow: { flexDirection: 'row', gap: 6 },
  calloutBtn: { flex: 1, minHeight: 32, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  calloutBtnText: { fontSize: 11, fontWeight: '700', textAlign: 'center' },
  offline: { position: 'absolute', left: 8, top: 8, right: 52, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 5, borderRadius: 10 },
  offlineText: { fontSize: 11, fontWeight: '600', flex: 1 },
  legend: { position: 'absolute', left: 8, top: 8, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 10 },
  legendStation: { width: 10, height: 10, borderRadius: 5, borderWidth: 2, backgroundColor: '#FFFFFF' },
  legendScooter: { width: 10, height: 10, borderRadius: 3, marginLeft: 4 },
  legendText: { fontSize: 10, fontWeight: '600' },
  attribution: { position: 'absolute', left: 6, bottom: 4, fontSize: 9, backgroundColor: 'rgba(255,255,255,0.82)', paddingHorizontal: 5, paddingVertical: 1, borderRadius: 5, overflow: 'hidden' },
});
