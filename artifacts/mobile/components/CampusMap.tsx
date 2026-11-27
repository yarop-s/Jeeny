import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, Modal, PanResponder, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import type { GestureResponderEvent, LayoutChangeEvent } from 'react-native';
import Svg, { Circle, G, Line, Polygon, Polyline, Text as SvgText } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Bike, Check, Compass, Crosshair, LocateFixed, MapPin, Maximize2, Minus, Plus, RotateCcw, SquareParking, WifiOff, X } from 'lucide-react-native';
import { CAMPUS_STREETS, metres } from '@/src/engine/campusStreets';
import { useColors } from '@/hooks/useColors';
import { CAMPUS_PLACES, MAP_CENTER, POINT_SNAP_TOLERANCE_M, supportedPoint } from '@/src/engine/journey';
import type { MapCoordinate, PlaceId } from '@/src/engine/journey';
import { fleetMarkerLabels } from './fleetMarkers';
import { terrainSegments, type TerrainProfile } from '@/src/engine/terrain';
import {
  exceedsSlop, fitViewport, fromUnit, lerpViewport, panBy, pinchStep, rasterZoom, tileGrid, toUnit, touchSummary, unitAt,
  resizeViewport, wheelZoom, worldSize, zoomAround, type Pt, type Size, type TouchSummary, type Viewport,
} from './mapGestures';

const DEFAULT_ZOOM = 15;
const NATIVE = Platform.OS !== 'web';
const WEB = Platform.OS === 'web';

/** Bounding box of the bundled street network = supported routing area. */
const COVERAGE = (() => {
  let s = 90; let n = -90; let w = 180; let e = -180;
  CAMPUS_STREETS.forEach((road) => road[3].forEach(([lat, lon]) => {
    s = Math.min(s, lat); n = Math.max(n, lat); w = Math.min(w, lon); e = Math.max(e, lon);
  }));
  return { s, n, w, e };
})();
const inCoverage = (p: MapCoordinate) => p.latitude >= COVERAGE.s && p.latitude <= COVERAGE.n && p.longitude >= COVERAGE.w && p.longitude <= COVERAGE.e;
const defaultView = (): Viewport => { const u = toUnit(MAP_CENTER); return { zoom: DEFAULT_ZOOM, cx: u.x, cy: u.y }; };

export interface MapScooter { id: string; latitude: number; longitude: number; lastUsed: boolean }
export interface MapParkingZone {
  id: string; label?: string; polygon: MapCoordinate[]; accessPoint: MapCoordinate; count: number; capacity: number; status: string; distanceM?: number; usable?: boolean;
}
type ViewRef = React.ComponentRef<typeof View>;
type Mode = 'pickup' | 'destination';
type PickMode = Mode | null;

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
  /** Keep the toolbar in place while the inline surface animates. */
  compactHeight?: number;
  onInteraction?: () => void;
  labels: { setPickup: string; setDest: string; tilesOffline: string; demoPath: string; stations: string; close: string; outside: string; recenter: string };
  onScooterPress: (id: string) => void;
  /** Called only after the rider confirms a station draft. */
  onPickStation: (mode: Mode, id: PlaceId) => void | boolean | Promise<boolean>;
  /** Called only after the rider confirms a snapped map-point draft. */
  onPickCoordinate?: (mode: Mode, point: MapCoordinate) => void | boolean | Promise<boolean>;
  /** Rider cancelled a pick/draft inside the map. */
  onCancelPick?: () => void;
  /** Rider tapped a pin to reselect that endpoint. */
  onBeginPick?: (mode: Mode) => void;
  parkingZones?: MapParkingZone[];
  parkingDestination?: MapCoordinate;
}

type Draft =
  | { mode: Mode; kind: 'station'; id: PlaceId; point: MapCoordinate }
  | { mode: Mode; kind: 'point'; raw: MapCoordinate; snapped: MapCoordinate | null; snapM: number };
type Callout = { kind: 'station'; id: PlaceId } | { kind: 'parking'; id: string } | null;

const T = {
  en: {
    map: 'Campus map', mapHint: 'Campus map. Use two fingers to pan or pinch to zoom. Swipe with one finger to scroll the page.',
    full: 'Open full screen map', zoomIn: 'Zoom in', zoomOut: 'Zoom out', scooter: 'Scooter', station: 'Demo station',
    pickupDraft: 'Pickup draft', destDraft: 'Destination draft', confirm: 'Confirm', cancel: 'Cancel', reselect: 'Reselect',
    tapPickup: 'Tap the map or a station to set pickup', tapDest: 'Tap the map or a station to set destination',
    chooseCenter: 'Choose map centre', mapPoint: 'Map point', onStreet: 'Already on a supported street.',
    snapped: (m: number) => `Moved ${m} m to the nearest supported street; routes start from the snapped point.`,
    invalid: `No connected campus street within ${POINT_SNAP_TOLERANCE_M} m. Tap closer to a road.`,
    parking: 'Parking', simulated: 'simulated', zone: 'Parking zone', spaces: (a: number, b: number) => `${a} of ${b} spaces in use`,
    away: (m: number) => `~${m} m from your destination`, parkingDest: 'Parking destination', useZone: 'Choose as destination',
    reselectPin: (m: Mode): string => (m === 'pickup' ? 'Pickup pin, tap to reselect' : 'Destination pin, tap to reselect'),
    status: { open: 'Open', available: 'Available', 'nearly-full': 'Nearly full', busy: 'Busy', limited: 'Limited', full: 'Full', closed: 'Closed' } as Record<string, string>,
    you: 'Your scooter (simulated)', used: ', used and left here', keyHelp: 'Arrow keys pan, plus and minus zoom, Enter chooses the centre',
  },
  ar: {
    map: 'خريطة الحرم الجامعي', mapHint: 'خريطة الحرم الجامعي. استخدم إصبعين للتنقل والتكبير، وإصبعاً واحداً لتمرير الصفحة.',
    full: 'فتح الخريطة بملء الشاشة', zoomIn: 'تكبير', zoomOut: 'تصغير', scooter: 'سكوتر', station: 'محطة تجريبية',
    pickupDraft: 'مسودة نقطة الانطلاق', destDraft: 'مسودة الوجهة', confirm: 'تأكيد', cancel: 'إلغاء', reselect: 'إعادة الاختيار',
    tapPickup: 'اضغط على الخريطة أو محطة لتحديد نقطة الانطلاق', tapDest: 'اضغط على الخريطة أو محطة لتحديد الوجهة',
    chooseCenter: 'اختيار منتصف الخريطة', mapPoint: 'نقطة على الخريطة', onStreet: 'النقطة على شارع مدعوم.',
    snapped: (m: number) => `نُقلت ${m} م إلى أقرب شارع مدعوم؛ يبدأ المسار من النقطة المعدّلة.`,
    invalid: `لا يوجد شارع جامعي متصل ضمن ${POINT_SNAP_TOLERANCE_M} م. اضغط أقرب إلى طريق.`,
    parking: 'مواقف', simulated: 'محاكاة', zone: 'منطقة مواقف', spaces: (a: number, b: number) => `${a} من ${b} أماكن مشغولة`,
    away: (m: number) => `~${m} م من وجهتك`, parkingDest: 'موقف الوجهة', useZone: 'اختيار كوجهة',
    reselectPin: (m: Mode): string => (m === 'pickup' ? 'دبوس الانطلاق، اضغط لإعادة الاختيار' : 'دبوس الوجهة، اضغط لإعادة الاختيار'),
    status: { open: 'متاح', available: 'متاح', 'nearly-full': 'شبه ممتلئ', busy: 'مزدحم', limited: 'محدود', full: 'ممتلئ', closed: 'مغلق' } as Record<string, string>,
    you: 'سكوترك (محاكاة)', used: '، استُخدم وتُرك هنا', keyHelp: 'الأسهم للتنقل، الزائد والناقص للتكبير، Enter لاختيار المنتصف',
  },
};
type Strings = typeof T.en;

interface Ctx extends CampusMapProps {
  s: Strings; view: Viewport; viewRef: React.MutableRefObject<Viewport>;
  commit: (v: Viewport) => void; animateTo: (v: Viewport) => void; stopAnim: () => void;
  resize: (before: Size, after: Size) => void;
  markGesture: () => void; endGesture: () => void; guard: () => boolean;
  failed: Record<string, true>; markFailed: (key: string) => void;
  callout: Callout; setCallout: (c: Callout) => void;
  draft: Draft | null; activeMode: PickMode;
  confirmPending: boolean;
  tapPoint: (p: MapCoordinate) => void; tapStation: (id: PlaceId) => void; beginStationDraft: (mode: Mode, id: PlaceId) => void;
  beginPointDraft: (mode: Mode, p: MapCoordinate) => void; reselectPin: (mode: Mode) => void;
  confirm: () => void; cancel: () => void; reselect: () => void; recenter: () => void;
  openFull: () => void; closeFull: () => void; reportSize: (s: Size, full: boolean) => void;
}

function zoneColor(status: string, c: ReturnType<typeof useColors>) {
  const k = status.toLowerCase();
  if (k === 'full' || k === 'closed') return c.danger;
  if (k === 'busy' || k === 'limited' || k === 'nearly-full') return c.warning;
  if (k === 'open' || k === 'available') return c.success;
  return c.purple;
}

export function CampusMap(props: CampusMapProps) {
  const { geometry, pickMode, arabic, disabled, height = 210, onPickStation, onPickCoordinate, onCancelPick, onBeginPick, labels } = props;
  const s = arabic ? T.ar : T.en;
  const [view, setView] = useState<Viewport>(defaultView);
  const viewRef = useRef(view);
  viewRef.current = view;
  const [failed, setFailed] = useState<Record<string, true>>({});
  const [callout, setCallout] = useState<Callout>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const confirming = useRef(false);
  const [confirmPending, setConfirmPending] = useState(false);
  const [localPick, setLocalPick] = useState<PickMode>(null);
  const [full, setFull] = useState(false);
  const raf = useRef<number | null>(null);
  const cameraAnimation = useRef<{ from: Viewport; target: Viewport } | null>(null);
  const gesturing = useRef(false);
  const suppressUntil = useRef(0);
  const inlineSize = useRef<Size>({ w: 0, h: height });
  const fitted = useRef(false);
  const geometryRef = useRef(geometry);
  geometryRef.current = geometry;
  const activeMode: PickMode = draft?.mode ?? pickMode ?? localPick;
  const interactionRoot = useRef<ViewRef>(null);
  const interactionRef = useRef(props.onInteraction);
  interactionRef.current = props.onInteraction;
  useEffect(() => {
    if (!WEB) return;
    const node = interactionRoot.current as unknown as HTMLElement | null;
    if (!node) return;
    // RN Web filters pointer/click capture props; attach to the real DOM host.
    const down = (ev: PointerEvent) => {
      // Toolbar/draft controls sit below the map. Expand on their activation,
      // not down, or the growing map would move them away before release.
      const target = ev.target as HTMLElement | null;
      if (target?.closest('[data-testid="campus-map"]') && (ev.pointerType !== 'mouse' || ev.button === 0)) interactionRef.current?.();
    };
    const click = () => interactionRef.current?.();
    node.addEventListener('pointerdown', down, true);
    node.addEventListener('click', click, true);
    return () => { node.removeEventListener('pointerdown', down, true); node.removeEventListener('click', click, true); };
  }, []);

  const stopAnim = () => { if (raf.current != null) cancelAnimationFrame(raf.current); raf.current = null; cameraAnimation.current = null; };
  const commit = (v: Viewport) => { viewRef.current = v; setView(v); };
  const animateTo = (target: Viewport) => {
    props.onInteraction?.();
    stopAnim();
    cameraAnimation.current = { from: viewRef.current, target };
    const t0 = Date.now();
    const step = () => {
      const anim = cameraAnimation.current;
      if (!anim) return;
      const t = Math.min(1, (Date.now() - t0) / 220);
      commit(lerpViewport(anim.from, anim.target, 1 - (1 - t) ** 3));
      raf.current = t < 1 ? requestAnimationFrame(step) : null;
      if (t === 1) cameraAnimation.current = null;
    };
    raf.current = requestAnimationFrame(step);
  };
  useEffect(() => () => stopAnim(), []);

  const fitTarget = (size: Size) => fitViewport(geometryRef.current.length > 1 ? [...geometryRef.current, ...CAMPUS_PLACES] : [], size);
  const recenter = () => { animateTo(fitTarget(inlineSize.current) ?? defaultView()); };
  const reportSize = (size: Size, isFull: boolean) => {
    if (isFull) return;
    inlineSize.current = size;
    if (!fitted.current && geometryRef.current.length > 1) { const v = fitTarget(size); if (v) { fitted.current = true; commit(v); } }
  };
  // Only the very first route is auto-fitted; later routes and ride ticks never move the camera.
  useEffect(() => {
    if (fitted.current || geometry.length < 2 || !inlineSize.current.w) return;
    const v = fitTarget(inlineSize.current);
    if (v) { fitted.current = true; commit(v); }
  }, [geometry]);

  // Sync with parent pick mode.
  const prevPick = useRef(pickMode);
  useEffect(() => {
    const prev = prevPick.current; prevPick.current = pickMode;
    if (pickMode) { setLocalPick(null); setDraft((d) => (d && d.mode !== pickMode ? null : d)); setCallout(null); }
    else if (prev) { setDraft(null); setLocalPick(null); }
  }, [pickMode]);

  const beginPointDraft = (mode: Mode, raw: MapCoordinate) => {
    props.onInteraction?.();
    if (confirming.current) return;
    if (!pickMode) onBeginPick?.(mode);
    const snapped = supportedPoint(raw);
    setCallout(null);
    setDraft({ mode, kind: 'point', raw, snapped, snapM: snapped ? Math.round(metres(raw, snapped)) : 0 });
  };
  const beginStationDraft = (mode: Mode, id: PlaceId) => {
    props.onInteraction?.();
    if (confirming.current) return;
    const place = CAMPUS_PLACES.find((p) => p.id === id);
    if (!place) return;
    if (!pickMode) onBeginPick?.(mode);
    setCallout(null);
    setDraft({ mode, kind: 'station', id, point: place });
  };
  const ctx: Ctx = {
    ...props, height, s, view, viewRef, commit, animateTo, stopAnim, failed, callout, setCallout, draft, activeMode, confirmPending,
    resize: (before, after) => {
      if (cameraAnimation.current) {
        cameraAnimation.current.from = resizeViewport(cameraAnimation.current.from, before, after);
        cameraAnimation.current.target = resizeViewport(cameraAnimation.current.target, before, after);
      }
      commit(resizeViewport(viewRef.current, before, after));
    },
    markGesture: () => { props.onInteraction?.(); gesturing.current = true; stopAnim(); },
    endGesture: () => { gesturing.current = false; suppressUntil.current = Date.now() + 320; },
    guard: () => gesturing.current || Date.now() < suppressUntil.current,
    markFailed: (key) => setFailed((prev) => (prev[key] ? prev : { ...prev, [key]: true })),
    tapPoint: (p) => {
      props.onInteraction?.();
      if (!activeMode) { setCallout(null); return; }
      if (!onPickCoordinate) return;
      beginPointDraft(activeMode, p);
    },
    tapStation: (id) => {
      props.onInteraction?.();
      if (activeMode) { beginStationDraft(activeMode, id); return; }
      if (disabled) return;
      setCallout(callout?.kind === 'station' && callout.id === id ? null : { kind: 'station', id });
    },
    beginStationDraft, beginPointDraft,
    reselectPin: (mode) => {
      props.onInteraction?.();
      if (disabled) return;
      setDraft(null); setCallout(null); setLocalPick(mode);
      onBeginPick?.(mode);
    },
    confirm: async () => {
      props.onInteraction?.();
      if (!draft || confirming.current) return;
      confirming.current = true;
      setConfirmPending(true);
      try {
        if (draft.kind === 'station') { if (await onPickStation(draft.mode, draft.id) === false) return; }
        else if (draft.snapped) { if (await onPickCoordinate?.(draft.mode, draft.snapped) === false) return; }
        else return;
      } catch (err) {
        // Keep the draft so the rider can retry; surface the failure to the parent/dev tools.
        console.warn('CampusMap confirm failed', err);
        return;
      } finally { confirming.current = false; setConfirmPending(false); }
      setDraft(null); setLocalPick(null);
    },
    cancel: () => { props.onInteraction?.(); if (confirming.current) return; setDraft(null); setLocalPick(null); setCallout(null); onCancelPick?.(); },
    reselect: () => { props.onInteraction?.(); if (draft && !pickMode) setLocalPick(draft.mode); setDraft(null); },
    recenter,
    openFull: () => {
      props.onInteraction?.();
      if (WEB && typeof document !== 'undefined') lastFocus.current = document.activeElement as HTMLElement | null;
      setFull(true);
    },
    closeFull: () => setFull(false),
    reportSize,
  };
  const lastFocus = useRef<HTMLElement | null>(null);
  const closeBtn = useRef<ViewRef>(null);
  const modalRoot = useRef<ViewRef>(null);
  const closeRef = useRef(ctx.closeFull);
  closeRef.current = ctx.closeFull;

  // Web: move focus into modal, trap Tab, restore focus on close.
  useEffect(() => {
    if (!WEB || !full || typeof document === 'undefined') return;
    const focusTimer = setTimeout(() => (closeBtn.current as unknown as HTMLElement | null)?.focus?.(), 60);
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape' && !ev.defaultPrevented) { ev.preventDefault(); closeRef.current(); return; }
      if (ev.key !== 'Tab') return;
      const root = modalRoot.current as unknown as HTMLElement | null;
      if (!root?.querySelectorAll) return;
      const nodes = Array.from(root.querySelectorAll<HTMLElement>('[tabindex]:not([tabindex="-1"]),button,a[href],input'))
        .filter((n) => n.offsetParent !== null || n === document.activeElement);
      if (!nodes.length) return;
      const first = nodes[0]; const last = nodes[nodes.length - 1];
      const active = document.activeElement as HTMLElement | null;
      if (!active || !root.contains(active)) { ev.preventDefault(); first.focus(); }
      else if (ev.shiftKey && active === first) { ev.preventDefault(); last.focus(); }
      else if (!ev.shiftKey && active === last) { ev.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(focusTimer);
      document.removeEventListener('keydown', onKey);
      const el = lastFocus.current; lastFocus.current = null;
      setTimeout(() => el?.focus?.(), 0);
    };
  }, [full]);

  return (
    <View
      ref={interactionRoot}
      {...(WEB ? {
        onKeyDownCapture: (e: React.KeyboardEvent) => {
          if (!e.ctrlKey && !e.metaKey && !e.altKey && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '+', '=', '-', '_', 'Enter', ' ', 'Escape'].includes(e.key)) props.onInteraction?.();
        },
      } as object : {})}
    >
      <Surface ctx={ctx} fullscreen={false} height={height} />
      {(props.compactHeight ?? height) < 160 ? <CompactToolbar ctx={ctx} size={inlineSize.current} /> : null}
      {activeMode ? <DraftPanel ctx={ctx} inline /> : null}
      <Modal visible={full} animationType="fade" onRequestClose={ctx.closeFull} statusBarTranslucent supportedOrientations={['portrait', 'landscape']}>
        <FullscreenShell ctx={ctx} rootRef={modalRoot} closeRef={closeBtn} closeLabel={labels.close} />
      </Modal>
    </View>
  );
}

function FullscreenShell({ ctx, rootRef, closeRef, closeLabel }: { ctx: Ctx; rootRef: React.RefObject<ViewRef | null>; closeRef: React.RefObject<ViewRef | null>; closeLabel: string }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const rtl = ctx.arabic;
  return (
    <View ref={rootRef} accessibilityViewIsModal style={[styles.fullRoot, { backgroundColor: c.background, paddingTop: (WEB ? 67 : insets.top) + 8, paddingBottom: (WEB ? 34 : insets.bottom) + 8 }]}>
      <View style={[styles.fullHead, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
        <Text accessibilityRole="header" style={[styles.fullTitle, { color: c.slate, textAlign: rtl ? 'right' : 'left', writingDirection: rtl ? 'rtl' : 'ltr' }]}>{ctx.s.map}</Text>
        <Pressable ref={closeRef} accessibilityRole="button" accessibilityLabel={closeLabel} testID="map-fullscreen-close" onPress={ctx.closeFull} hitSlop={8}
          style={({ pressed }) => [styles.mapBtn, { backgroundColor: c.secondary, opacity: pressed ? 0.75 : 1 }]}>
          <X size={18} color={c.slate} />
        </Pressable>
      </View>
      <View style={styles.flex}><Surface ctx={ctx} fullscreen /></View>
    </View>
  );
}

/** Street network projected once per raster zoom; memoised so ride ticks never re-project ~900 polylines. */
const StreetLayer = memo(function StreetLayer({ streets, transform, w, h, color, scale }: { streets: { cls: number; pts: string }[]; transform: string; w: number; h: number; color: string; scale: number }) {
  return (
    <Svg pointerEvents="none" width={w} height={h} style={StyleSheet.absoluteFill}>
      <G transform={transform}>
        {streets.map((road, i) => (
          <Polyline key={i} points={road.pts} fill="none" stroke={color} strokeWidth={(road.cls <= 2 ? 5 : 3) / scale} strokeLinecap="round" strokeLinejoin="round" />
        ))}
      </G>
    </Svg>
  );
});

function Surface({ ctx, fullscreen, height }: { ctx: Ctx; fullscreen: boolean; height?: number }) {
  const c = useColors();
  const { view, s, arabic, labels, activeMode, draft, callout } = ctx;
  const ctxRef = useRef(ctx);
  ctxRef.current = ctx;
  const [size, setSize] = useState<Size>({ w: 0, h: height ?? 0 });
  const sizeRef = useRef(size);
  sizeRef.current = size;
  const hostRef = useRef<ViewRef>(null);
  const origin = useRef<Pt>({ x: 0, y: 0 });
  const measure = () => hostRef.current?.measureInWindow?.((x: number, y: number) => { origin.current = { x, y }; });

  // Inline touch maps only own two-finger gestures; one finger belongs to the page.
  const nativeG = useRef<{ n: number; last: TouchSummary } | null>(null);
  const singleDown = useRef<Pt | null>(null);
  const singleMoved = useRef(false);
  const pan = useRef(PanResponder.create({
    onStartShouldSetPanResponder: (e) => e.nativeEvent.touches.length > 1,
    onStartShouldSetPanResponderCapture: (e) => e.nativeEvent.touches.length > 1,
    onMoveShouldSetPanResponder: (_e, g) => g.numberActiveTouches > 1 || (fullscreen && exceedsSlop(g.dx, g.dy)),
    onMoveShouldSetPanResponderCapture: (_e, g) => g.numberActiveTouches > 1 || (fullscreen && exceedsSlop(g.dx, g.dy)),
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (e) => {
      const p = touchPts(e, origin.current);
      nativeG.current = { n: p.length, last: touchSummary(p) };
      ctxRef.current.markGesture();
      measure();
    },
    onPanResponderMove: (e) => {
      const g = nativeG.current; const p = touchPts(e, origin.current);
      if (!g || !p.length) return;
      const sum = touchSummary(p);
      if (p.length !== g.n) { g.n = p.length; g.last = sum; return; }
      if (p.length < 2 && !fullscreen) return;
      ctxRef.current.commit(pinchStep(ctxRef.current.viewRef.current, sizeRef.current, g.last, sum));
      g.last = sum;
    },
    onPanResponderRelease: () => { nativeG.current = null; ctxRef.current.endGesture(); },
    onPanResponderTerminate: () => { nativeG.current = null; ctxRef.current.endGesture(); },
  })).current;

  // ---- Web: pointer map supports mouse drag and multi-touch pinch. ----
  const pointers = useRef(new Map<number, Pt>());
  const webG = useRef<{ down: Pt; dragging: boolean; n: number; last: TouchSummary } | null>(null);
  const local = (e: React.PointerEvent<HTMLElement>): Pt => {
    const r = (hostRef.current as unknown as HTMLElement).getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const webHandlers = WEB ? {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      // Touch has its own non-passive listener below, so browser page scrolling
      // and two-finger map gestures do not race the pointer cancellation path.
      if (e.pointerType === 'touch') return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      pointers.current.set(e.pointerId, local(e));
      const pts = Array.from(pointers.current.values()); const sum = touchSummary(pts);
      const g = webG.current;
      if (!g) { webG.current = { down: pts[pts.length - 1], dragging: false, n: pts.length, last: sum }; return; }
      g.n = pts.length; g.last = sum;
      if (pts.length > 1 && !g.dragging) { g.dragging = true; ctxRef.current.markGesture(); }
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      if (e.pointerType === 'touch') return;
      if (!pointers.current.has(e.pointerId)) return;
      const pt = local(e);
      pointers.current.set(e.pointerId, pt);
      const g = webG.current; if (!g) return;
      const pts = Array.from(pointers.current.values()); const sum = touchSummary(pts);
      if (!g.dragging) {
        if (!exceedsSlop(pt.x - g.down.x, pt.y - g.down.y)) return;
        g.dragging = true; g.last = sum; g.n = pts.length;
        ctxRef.current.markGesture();
        pointers.current.forEach((_v, id) => { try { e.currentTarget.setPointerCapture(id); } catch { /* ignore */ } });
        return;
      }
      if (pts.length !== g.n) { g.n = pts.length; g.last = sum; return; }
      ctxRef.current.commit(pinchStep(ctxRef.current.viewRef.current, sizeRef.current, g.last, sum));
      g.last = sum;
    },
    onPointerUp: (e: React.PointerEvent<HTMLElement>) => endPointer(e.pointerId),
    onPointerCancel: (e: React.PointerEvent<HTMLElement>) => { ctxRef.current.endGesture(); endPointer(e.pointerId); },
    onLostPointerCapture: (e: React.PointerEvent<HTMLElement>) => { if (pointers.current.has(e.pointerId)) { ctxRef.current.endGesture(); endPointer(e.pointerId); } },
    onPointerLeave: (e: React.PointerEvent<HTMLElement>) => { if (!webG.current?.dragging) endPointer(e.pointerId); },
    onDragStart: (e: React.DragEvent) => e.preventDefault(),
    onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = ctxRef.current; const sz = sizeRef.current; const v = k.viewRef.current;
      const step = 80;
      const own = e.target === e.currentTarget;
      let next: Viewport | null = null;
      if (e.key === 'ArrowLeft') next = panBy(v, step, 0);
      else if (e.key === 'ArrowRight') next = panBy(v, -step, 0);
      else if (e.key === 'ArrowUp') next = panBy(v, 0, step);
      else if (e.key === 'ArrowDown') next = panBy(v, 0, -step);
      else if (e.key === '+' || e.key === '=' || e.key === 'Equal' || e.code === 'Equal' || e.code === 'NumpadAdd') next = zoomAround(v, sz, sz.w / 2, sz.h / 2, v.zoom + 1);
      else if (e.key === '-' || e.key === '_' || e.code === 'Minus' || e.code === 'NumpadSubtract') next = zoomAround(v, sz, sz.w / 2, sz.h / 2, v.zoom - 1);
      else if (own && (e.key === 'Enter' || e.key === ' ') && k.activeMode) { e.preventDefault(); chooseCenter(); return; }
      else if (e.key === 'Escape' && (k.draft || k.activeMode || k.callout)) { e.preventDefault(); if (k.callout && !k.activeMode) k.setCallout(null); else k.cancel(); return; }
      if (next) { e.preventDefault(); k.stopAnim(); k.commit(next); }
    },
  } : {};
  function endPointer(id: number) {
    pointers.current.delete(id);
    const g = webG.current;
    if (!pointers.current.size) { if (g?.dragging) ctxRef.current.endGesture(); webG.current = null; return; }
    if (g) { const pts = Array.from(pointers.current.values()); g.n = pts.length; g.last = touchSummary(pts); }
  }

  // Non-passive wheel so the page never scrolls while zooming the map.
  useEffect(() => {
    if (!WEB) return;
    const node = hostRef.current as unknown as HTMLElement | null;
    if (!node?.addEventListener) return;
    const onWheel = (ev: WheelEvent) => {
      ev.preventDefault();
      const r = node.getBoundingClientRect(); const k = ctxRef.current;
      k.onInteraction?.();
      k.stopAnim();
      const v = k.viewRef.current;
      k.commit(zoomAround(v, sizeRef.current, ev.clientX - r.left, ev.clientY - r.top, v.zoom + wheelZoom(ev.deltaY, ev.deltaMode)));
    };
    node.addEventListener('wheel', onWheel, { passive: false });
    // Attach at the actual focus host: RN Web's responder/Pressable keyboard
    // handlers must not consume map shortcuts before the map receives them.
    const onKey = (ev: KeyboardEvent) => {
      webHandlers.onKeyDown?.(ev as unknown as React.KeyboardEvent<HTMLElement>);
      if (ev.defaultPrevented) ev.stopPropagation();
    };
    node.addEventListener('keydown', onKey, true);
    let touch: { down: Pt; moved: boolean; multi: boolean; last: TouchSummary; n: number } | null = null;
    const points = (ev: TouchEvent): Pt[] => {
      const r = node.getBoundingClientRect();
      return Array.from(ev.touches).slice(0, 2).map((t) => ({ x: t.clientX - r.left, y: t.clientY - r.top }));
    };
    const startTouch = (ev: TouchEvent) => {
      const pts = points(ev); const sum = touchSummary(pts);
      ctxRef.current.onInteraction?.();
      if (!touch) touch = { down: sum, moved: false, multi: false, last: sum, n: pts.length };
      if (pts.length > 1) {
        ev.preventDefault();
        touch.multi = true;
        touch.last = sum; touch.n = pts.length;
        ctxRef.current.markGesture();
      }
    };
    const moveTouch = (ev: TouchEvent) => {
      if (!touch) return;
      const pts = points(ev); const sum = touchSummary(pts);
      if (touch.multi) {
        ev.preventDefault();
        if (pts.length > 1 && pts.length === touch.n) ctxRef.current.commit(pinchStep(ctxRef.current.viewRef.current, sizeRef.current, touch.last, sum));
        touch.last = sum; touch.n = pts.length;
      } else if (exceedsSlop(sum.x - touch.down.x, sum.y - touch.down.y)) {
        // Inline: leave browser scrolling intact. Explicit fullscreen: pan.
        if (fullscreen) {
          ev.preventDefault();
          if (touch.moved) ctxRef.current.commit(panBy(ctxRef.current.viewRef.current, sum.x - touch.last.x, sum.y - touch.last.y));
        }
        touch.moved = true;
        ctxRef.current.markGesture();
        touch.last = sum;
      }
    };
    const endTouch = (ev: TouchEvent) => {
      if (!ev.touches.length) { ctxRef.current.endGesture(); touch = null; }
      else if (touch) { touch.n = ev.touches.length; touch.last = touchSummary(points(ev)); }
    };
    // A tap must still reach Pressable. Only scrolling/multitouch is suppressed.
    const finishTouch = (ev: TouchEvent) => {
      if (touch && !touch.multi && !touch.moved) {
        if (!ev.touches.length) { touch = null; return; }
      }
      endTouch(ev);
    };
    node.addEventListener('touchstart', startTouch, { passive: false });
    node.addEventListener('touchmove', moveTouch, { passive: false });
    node.addEventListener('touchend', finishTouch);
    node.addEventListener('touchcancel', endTouch);
    return () => {
      node.removeEventListener('wheel', onWheel);
      node.removeEventListener('keydown', onKey, true);
      node.removeEventListener('touchstart', startTouch);
      node.removeEventListener('touchmove', moveTouch);
      node.removeEventListener('touchend', finishTouch);
      node.removeEventListener('touchcancel', endTouch);
    };
  }, []);

  const onLayout = (e: LayoutChangeEvent) => {
    const next = { w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height };
    const prev = sizeRef.current;
    // Reveal extra geography below, not a shift of the world under the finger.
    // Preserve the top-left world point and gesture baselines, never refit.
    if (prev.w && prev.h && (prev.w !== next.w || prev.h !== next.h)) {
      ctxRef.current.resize(prev, next);
    }
    sizeRef.current = next;
    setSize(next); ctxRef.current.reportSize(next, fullscreen); measure();
  };
  const chooseCenter = () => {
    const sz = sizeRef.current; const u = unitAt(ctxRef.current.viewRef.current, sz, sz.w / 2, sz.h / 2);
    ctxRef.current.tapPoint(fromUnit(u.x, u.y));
  };
  const guarded = (fn: () => void) => () => { ctxRef.current.onInteraction?.(); if (!ctxRef.current.guard()) fn(); };

  // ---- Projection ----
  const W = worldSize(view.zoom);
  const tx = size.w / 2 - view.cx * W;
  const ty = size.h / 2 - view.cy * W;
  const toScreen = (p: MapCoordinate) => { const u = toUnit(p); return { x: u.x * W + tx, y: u.y * W + ty }; };
  const z = rasterZoom(view.zoom);
  const Wz = worldSize(z);
  const vScale = W / Wz;
  const vecTransform = `translate(${tx} ${ty}) scale(${vScale})`;
  const tiles = useMemo(() => tileGrid(view, size), [view, size]);
  const streets = useMemo(() => CAMPUS_STREETS.map((road) => ({
    cls: road[0],
    pts: road[3].map(([lat, lon]) => { const u = toUnit({ latitude: lat, longitude: lon }); return `${(u.x * Wz).toFixed(1)},${(u.y * Wz).toFixed(1)}`; }).join(' '),
  })), [Wz]);
  const segments = useMemo(() => terrainSegments(ctx.geometry, ctx.terrain), [ctx.geometry, ctx.terrain]);
  const projectedSegments = useMemo(() => segments.map((sg) => {
    const a = toUnit(sg.a); const b = toUnit(sg.b);
    return { color: sg.color, points: `${a.x * Wz},${a.y * Wz} ${b.x * Wz},${b.y * Wz}` };
  }), [segments, Wz]);
  const zones = useMemo(() => (ctx.parkingZones ?? []).map((zn, i) => {
    const pts = zn.polygon.map((p) => toUnit(p));
    const cxu = pts.reduce((a, p) => a + p.x, 0) / Math.max(1, pts.length);
    const cyu = pts.reduce((a, p) => a + p.y, 0) / Math.max(1, pts.length);
    return { zone: zn, letter: zn.label ?? zn.id.replace('parking-', '') ?? String.fromCharCode(65 + i), points: pts.map((p) => `${p.x * Wz},${p.y * Wz}`).join(' '), cu: { x: cxu, y: cyu } };
  }), [ctx.parkingZones, Wz]);

  const route = ctx.geometry.map(toScreen);
  const anyFailed = Object.keys(ctx.failed).length > 0;
  const centerGeo = fromUnit(view.cx, view.cy);
  const outside = !inCoverage(centerGeo);
  const rtl = arabic;
  const textDir = { textAlign: rtl ? 'right' : 'left', writingDirection: rtl ? 'rtl' : 'ltr' } as const;
  const compact = !fullscreen && (ctx.compactHeight ?? height ?? 999) < 160;

  const backgroundTap = (e: GestureResponderEvent) => {
    if (ctx.guard()) return;
    let { locationX, locationY } = e.nativeEvent;
    if (WEB) {
      const rect = (e.currentTarget as unknown as HTMLElement).getBoundingClientRect();
      const ev = e.nativeEvent as unknown as MouseEvent;
      locationX = ev.clientX - rect.left; locationY = ev.clientY - rect.top;
    }
    if (typeof locationX !== 'number' || typeof locationY !== 'number') return;
    const u = unitAt(view, size, locationX, locationY);
    ctx.tapPoint(fromUnit(u.x, u.y));
  };

  const pins: { mode: Mode; point: MapCoordinate; color: string }[] = [];
  if (ctx.originPoint) pins.push({ mode: 'pickup', point: ctx.originPoint, color: c.success });
  if (ctx.destinationPoint) pins.push({ mode: 'destination', point: ctx.destinationPoint, color: c.magenta });
  const staticScooters = ctx.movingScooterPoint && ctx.movingScooterId ? ctx.scooters.filter((sc) => sc.id !== ctx.movingScooterId) : ctx.scooters;
  const scooterLabels = fleetMarkerLabels(staticScooters.map((sc) => ({ ...sc, point: toScreen(sc) }))
    .filter(({ point }) => point.x >= 0 && point.x <= size.w && point.y >= 0 && point.y <= size.h), size, CAMPUS_PLACES.map(toScreen));
  const stationCallout = callout?.kind === 'station' ? CAMPUS_PLACES.find((p) => p.id === callout.id) : null;
  const zoneCallout = callout?.kind === 'parking' ? zones.find((zn) => zn.zone.id === callout.id) : null;
  const draftPoint = draft ? (draft.kind === 'station' ? draft.point : draft.snapped ?? draft.raw) : null;
  const draftColor = draft?.mode === 'pickup' ? c.success : c.magenta;
  const statusLabel = (st: string) => s.status[st.toLowerCase()] ?? st;
  const calloutLeft = (x: number, w: number) => Math.max(6, Math.min(Math.max(8, x - w / 2), size.w - w - (compact ? 104 : 64)));

  return (
    <View
      ref={hostRef}
      {...(WEB ? ({ dir: 'ltr', role: 'application', focusable: true, accessibilityHint: s.keyHelp } as object) : {})}
      style={[styles.container, fullscreen ? styles.flex : { height }, { backgroundColor: c.mapBase, borderColor: activeMode ? c.magenta : c.border },
        WEB ? ({ userSelect: 'none', touchAction: fullscreen ? 'none' : 'pan-y', overflowAnchor: 'none', outlineColor: c.purple } as object) : { direction: 'ltr' }]}
      onLayout={onLayout}
      accessibilityLabel={s.mapHint}
      testID={fullscreen ? 'campus-map-fullscreen' : 'campus-map'}
      onTouchStart={WEB ? undefined : (e) => { ctxRef.current.onInteraction?.(); measure(); singleMoved.current = false; singleDown.current = touchPts(e, origin.current)[0] ?? null; }}
      onTouchMove={WEB ? undefined : (e) => {
        const p = touchPts(e, origin.current)[0]; const down = singleDown.current;
        if (p && down && exceedsSlop(p.x - down.x, p.y - down.y)) { singleMoved.current = true; ctxRef.current.markGesture(); }
      }}
      onTouchEnd={WEB ? undefined : () => { if (singleMoved.current) ctxRef.current.endGesture(); singleDown.current = null; }}
      onTouchCancel={WEB ? undefined : () => { ctxRef.current.endGesture(); singleDown.current = null; }}
      {...(WEB ? (webHandlers as object) : pan.panHandlers)}
    >
      {size.w ? <StreetLayer streets={streets} transform={vecTransform} scale={vScale} w={size.w} h={size.h} color={c.white} /> : null}
      {tiles.map((tile) => (ctx.failed[tile.key] ? null : (
        <Image
          key={tile.key}
          source={{ uri: `https://tile.openstreetmap.org/${tile.key}.png` }}
          {...(WEB ? ({ draggable: false } as object) : {})}
          onError={() => ctx.markFailed(tile.key)}
          style={[styles.tile, { left: tile.left, top: tile.top, width: tile.size, height: tile.size }]}
          accessibilityIgnoresInvertColors
        />
      )))}
      <Pressable
        testID={fullscreen ? 'map-surface-full' : 'map-surface'}
        accessibilityLabel={activeMode ? (activeMode === 'pickup' ? s.tapPickup : s.tapDest) : undefined}
        {...(WEB ? ({ focusable: false } as object) : {})}
        onPress={backgroundTap}
        style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(243,244,247,0.18)' }]}
      />
      {size.w ? (
        <Svg pointerEvents="none" width={size.w} height={size.h} style={StyleSheet.absoluteFill}>
          <G transform={vecTransform}>
            {zones.map((zn) => {
              const col = zoneColor(zn.zone.status, c);
              return <Polygon key={zn.zone.id} points={zn.points} fill={col} fillOpacity={0.16} stroke={col} strokeOpacity={0.75} strokeWidth={1.6 / vScale} strokeDasharray={`${5 / vScale} ${3 / vScale}`} />;
            })}
          </G>
          {compact ? zones.map((zn) => <SvgText key={`zone-letter-${zn.zone.id}`}
            x={zn.cu.x * W + tx - 18} y={zn.cu.y * W + ty + 16}
            fill={zoneColor(zn.zone.status, c)} fontWeight="800" fontSize={12}>{zn.letter}</SvgText>) : null}
          <Polyline points={ctx.walkingGeometry.map(toScreen).map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke={c.slateSoft} strokeWidth={4} strokeDasharray="5 5" />
          <G transform={vecTransform}>
            {projectedSegments.map((sg, i) => <Polyline key={`o-${i}`} points={sg.points} fill="none" stroke={c.slate} strokeWidth={10 / vScale} strokeLinecap="round" strokeLinejoin="round" />)}
            {projectedSegments.map((sg, i) => <Polyline key={`h-${i}`} points={sg.points} fill="none" stroke={c.white} strokeWidth={8 / vScale} strokeLinecap="round" strokeLinejoin="round" />)}
            {projectedSegments.map((sg, i) => <Polyline key={`t-${i}`} points={sg.points} fill="none" stroke={sg.color} strokeWidth={5 / vScale} strokeLinecap="round" strokeLinejoin="round" />)}
          </G>
          {route.length ? <Circle cx={route[0].x} cy={route[0].y} r={5} fill={c.success} stroke={c.white} strokeWidth={2} /> : null}
          {route.length ? <Circle cx={route[route.length - 1].x} cy={route[route.length - 1].y} r={5} fill={c.magenta} stroke={c.white} strokeWidth={2} /> : null}
          {zones.map((zn) => { const a = toScreen(zn.zone.accessPoint); return <Circle key={`ap-${zn.zone.id}`} cx={a.x} cy={a.y} r={3.5} fill={c.white} stroke={zoneColor(zn.zone.status, c)} strokeWidth={2} />; })}
          {draft?.kind === 'point' && draft.snapped ? (() => {
            const a = toScreen(draft.raw); const b = toScreen(draft.snapped);
            return (
              <G>
                <Line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={draftColor} strokeWidth={2} strokeDasharray="3 3" />
                <Circle cx={a.x} cy={a.y} r={4} fill={c.white} stroke={draftColor} strokeWidth={2} />
              </G>
            );
          })() : null}
          {draft?.kind === 'point' && !draft.snapped ? (() => { const a = toScreen(draft.raw); return <Circle cx={a.x} cy={a.y} r={9} fill="none" stroke={c.danger} strokeWidth={2} strokeDasharray="3 3" />; })() : null}
        </Svg>
      ) : null}

      {size.w ? CAMPUS_PLACES.map((place, index) => {
        const p = toScreen(place);
        const role = place.id === ctx.originId && !ctx.originPoint ? 'origin' : place.id === ctx.destinationId && !ctx.destinationPoint ? 'dest' : null;
        const ring = role === 'origin' ? c.success : role === 'dest' ? c.magenta : c.purple;
        const drafted = draft?.kind === 'station' && draft.id === place.id;
        return (
          <Pressable
            key={place.id}
            accessibilityRole="button"
            accessibilityState={{ selected: drafted }}
            accessibilityLabel={`${s.station} ${index + 1}: ${arabic ? place.nameAr : place.name}`}
            testID={`map-station-${place.id.toLowerCase()}`}
            onPress={guarded(() => ctx.tapStation(place.id))}
            hitSlop={8}
            style={[styles.station, { left: p.x - 15, top: p.y - 15, borderColor: drafted ? draftColor : ring, backgroundColor: role ? ring : c.white }, drafted && { transform: [{ scale: 1.18 }] }]}
          >
            <Text style={[styles.stationNum, { color: role ? c.white : c.purple }]}>{index + 1}</Text>
          </Pressable>
        );
      }) : null}

      {size.w ? zones.map((zn) => {
        if (compact) return null;
        const p = { x: zn.cu.x * W + tx, y: zn.cu.y * W + ty };
        if (p.x < 0 || p.x > size.w || p.y < 0 || p.y > size.h) return null;
        const col = zoneColor(zn.zone.status, c);
        return (
          <Pressable
            key={`zl-${zn.zone.id}`}
            accessibilityRole="button"
            accessibilityLabel={`${s.zone} ${zn.letter} (${s.simulated}), ${s.spaces(zn.zone.count, zn.zone.capacity)}, ${statusLabel(zn.zone.status)}`}
            testID={`map-parking-${zn.letter.toLowerCase()}`}
            hitSlop={6}
            onPress={guarded(() => ctx.setCallout(callout?.kind === 'parking' && callout.id === zn.zone.id ? null : { kind: 'parking', id: zn.zone.id }))}
            style={[styles.zoneLabel, {
              left: Math.max(6, Math.min(size.w - 68, p.x + (p.x > size.w - 130 ? -110 : 18))),
              top: Math.max(6, Math.min(size.h - 30, p.y + 16)), borderColor: col, backgroundColor: c.card,
            }]}
          >
            <Text style={[styles.zoneLetter, { backgroundColor: col, color: c.white }]}>{zn.letter}</Text>
            <Text style={[styles.zoneCount, { color: c.slate }]}>{zn.zone.count}/{zn.zone.capacity}</Text>
          </Pressable>
        );
      }) : null}

      {size.w && ctx.parkingDestination ? (() => {
        const p = toScreen(ctx.parkingDestination);
        return (
          <View pointerEvents="none" accessibilityLabel={s.parkingDest} testID="map-parking-destination" style={[styles.pin, { left: p.x - 14, top: p.y - 30 }]}>
            <View style={[styles.pinHead, { backgroundColor: c.purple, borderColor: c.white }]}><SquareParking size={14} color={c.white} /></View>
            <View style={[styles.pinTail, { backgroundColor: c.purple }]} />
          </View>
        );
      })() : null}

      {size.w ? pins.map((pin) => {
        const p = toScreen(pin.point);
        const dim = draft?.mode === pin.mode;
        return (
          <Pressable
            key={pin.mode}
            accessibilityRole="button"
            accessibilityState={{ disabled: ctx.disabled }}
            disabled={ctx.disabled}
            accessibilityLabel={s.reselectPin(pin.mode)}
            testID={`map-pin-${pin.mode === 'pickup' ? 'origin' : 'dest'}`}
            onPress={guarded(() => ctx.reselectPin(pin.mode))}
            hitSlop={6}
            style={[styles.pin, { left: p.x - 14, top: p.y - 30, opacity: dim ? 0.4 : 1 }]}
          >
            <View style={[styles.pinHead, { backgroundColor: pin.color, borderColor: c.white }]}><MapPin size={14} color={c.white} /></View>
            <View style={[styles.pinTail, { backgroundColor: pin.color }]} />
          </Pressable>
        );
      }) : null}

      {size.w && draftPoint && draft?.kind === 'point' ? (() => {
        const p = toScreen(draftPoint);
        const col = draft.snapped ? draftColor : c.danger;
        return (
          <View pointerEvents="none" testID="map-pin-draft" style={[styles.pin, { left: p.x - 14, top: p.y - 30 }]}>
            <View style={[styles.pinHead, styles.draftHead, { borderColor: col, backgroundColor: c.white }]}><MapPin size={14} color={col} /></View>
            <View style={[styles.pinTail, { backgroundColor: col }]} />
          </View>
        );
      })() : null}

      {size.w ? <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width={size.w} height={size.h}>
        {scooterLabels.map((sc) => <G key={sc.id}>
          <Line x1={sc.point.x} y1={sc.point.y} x2={sc.label.x} y2={sc.label.y} stroke={c.magenta} strokeWidth={1} />
          <Circle cx={sc.point.x} cy={sc.point.y} r={2} fill={c.magenta} />
        </G>)}
      </Svg> : null}
      {size.w ? scooterLabels.map((sc) => {
        const p = sc.label;
        return (
          <Pressable
            key={sc.id}
            accessibilityRole="button"
            accessibilityLabel={`${s.scooter} ${sc.id}${sc.lastUsed ? s.used : ''}`}
            testID={`map-scooter-${sc.id.toLowerCase()}`}
            onPress={guarded(() => ctx.onScooterPress(sc.id))}
            hitSlop={8}
            style={[styles.scooter, { left: p.x - 16, top: p.y - 14, backgroundColor: c.magenta }]}
          >
            <Bike size={14} color={c.white} />
            <Text style={styles.scooterId}>{sc.id}</Text>
            {sc.lastUsed ? <View style={[styles.lastDot, { backgroundColor: c.purple, borderColor: c.white }]} /> : null}
          </Pressable>
        );
      }) : null}

      {size.w && ctx.movingScooterId && ctx.movingScooterPoint ? (
        <View pointerEvents="box-none" style={[styles.layer, { transform: [{ translateX: tx }, { translateY: ty }] }]}>
          <MovingMarker id={ctx.movingScooterId} point={ctx.movingScooterPoint} scale={W} label={s.you} onPress={(id) => { if (!ctx.guard()) ctx.onScooterPress(id); }} />
        </View>
      ) : null}

      {activeMode && !draft && size.w ? (
        <View pointerEvents="none" style={[styles.crosshair, { left: size.w / 2 - 11, top: size.h / 2 - 11 }]}><Crosshair size={22} color={c.purple} /></View>
      ) : null}

      {stationCallout ? (() => {
        const p = toScreen(stationCallout);
        return (
          <View style={[styles.callout, { left: calloutLeft(p.x, 190), top: Math.max(6, p.y - 104), backgroundColor: c.card, borderColor: c.border }]}>
            <View style={[styles.calloutHead, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
              <Text numberOfLines={1} style={[styles.calloutTitle, textDir, { color: c.slate }]}>{arabic ? stationCallout.nameAr : stationCallout.name}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={labels.close} style={styles.calloutClose} hitSlop={6} onPress={() => ctx.setCallout(null)}><X size={14} color={c.mutedForeground} /></Pressable>
            </View>
            <View style={[styles.calloutRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
              <Pressable accessibilityRole="button" testID="callout-set-pickup" style={[styles.calloutBtn, { backgroundColor: c.purpleSoft }]} onPress={() => ctx.beginStationDraft('pickup', stationCallout.id)}>
                <Text style={[styles.calloutBtnText, { color: c.purple }]}>{labels.setPickup}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" testID="callout-set-destination" style={[styles.calloutBtn, { backgroundColor: c.magenta }]} onPress={() => ctx.beginStationDraft('destination', stationCallout.id)}>
                <Text style={[styles.calloutBtnText, { color: c.white }]}>{labels.setDest}</Text>
              </Pressable>
            </View>
          </View>
        );
      })() : null}

      {zoneCallout ? (() => {
        const p = { x: zoneCallout.cu.x * W + tx, y: zoneCallout.cu.y * W + ty };
        const zn = zoneCallout.zone; const col = zoneColor(zn.status, c);
        return (
          <View accessibilityLiveRegion="polite" testID="parking-callout" style={[styles.callout, { width: 206, left: calloutLeft(p.x, 206), top: Math.max(6, p.y - 124), backgroundColor: c.card, borderColor: c.border }]}>
            <View style={[styles.calloutHead, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
              <Text numberOfLines={1} style={[styles.calloutTitle, textDir, { color: c.slate }]}>{s.zone} {zoneCallout.letter} · {s.simulated}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={labels.close} style={styles.calloutClose} hitSlop={6} onPress={() => ctx.setCallout(null)}><X size={14} color={c.mutedForeground} /></Pressable>
            </View>
            <View style={[styles.zoneMeta, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
              <View style={[styles.statusChip, { backgroundColor: col }]}><Text style={styles.statusText}>{statusLabel(zn.status)}</Text></View>
              <Text style={[styles.metaText, textDir, { color: c.slateSoft }]}>{s.spaces(zn.count, zn.capacity)}</Text>
            </View>
            <View style={[styles.meter, { backgroundColor: c.secondary }]}>
              <View style={{ width: `${Math.min(100, (zn.count / Math.max(1, zn.capacity)) * 100)}%`, height: '100%', backgroundColor: col, borderRadius: 3 }} />
            </View>
            {typeof zn.distanceM === 'number' ? <Text style={[styles.metaText, textDir, { color: c.slateSoft }]}>{s.away(Math.round(zn.distanceM))}</Text> : null}
            {zn.status === 'full' ? <Text style={[styles.metaText, textDir, { color: c.danger }]}>{(() => {
              const alt = zones.filter((z) => z.zone.usable !== false && z.zone.count < z.zone.capacity)
                .sort((a, b) => metres(a.zone.accessPoint, zn.accessPoint) - metres(b.zone.accessPoint, zn.accessPoint) || a.zone.id.localeCompare(b.zone.id))[0];
              return alt ? (arabic ? `أقرب بديل متاح: ${alt.letter}` : `Nearest available alternative: ${alt.letter}`) : (arabic ? 'لا بديل قريب متاح' : 'No available nearby alternative');
            })()}</Text> : null}
            {!compact && ctx.onPickCoordinate && !ctx.disabled && zn.usable !== false && zn.count < zn.capacity ? (
              <Pressable accessibilityRole="button" testID="parking-use-zone" style={[styles.calloutBtn, { backgroundColor: c.purpleSoft }]} onPress={() => ctx.beginPointDraft('destination', zn.accessPoint)}>
                <Text style={[styles.calloutBtnText, { color: c.purple }]}>{s.useZone}</Text>
              </Pressable>
            ) : null}
          </View>
        );
      })() : null}

      {!compact ? <View style={styles.controls}>
        <MapButton compact={compact} label={s.zoomIn} testID="map-zoom-in" onPress={() => { const v = ctx.viewRef.current; ctx.animateTo(zoomAround(v, size, size.w / 2, size.h / 2, Math.floor(v.zoom + 1.0001))); }}><Plus size={17} color={c.slate} /></MapButton>
        <MapButton compact={compact} label={s.zoomOut} testID="map-zoom-out" onPress={() => { const v = ctx.viewRef.current; ctx.animateTo(zoomAround(v, size, size.w / 2, size.h / 2, Math.ceil(v.zoom - 1.0001))); }}><Minus size={17} color={c.slate} /></MapButton>
        <MapButton compact={compact} label={labels.recenter} testID="map-recenter" onPress={ctx.recenter}><LocateFixed size={16} color={c.purple} /></MapButton>
        {!fullscreen ? <MapButton compact={compact} label={s.full} testID="map-fullscreen" onPress={ctx.openFull}><Maximize2 size={15} color={c.slate} /></MapButton> : null}
      </View> : null}

      {callout || activeMode ? null : outside ? (
        <Pressable accessibilityRole="button" testID="map-outside-area" onPress={ctx.recenter} style={[styles.offline, { backgroundColor: c.card }]}>
          <Compass size={12} color={c.magenta} />
          <Text style={[styles.offlineText, { color: c.slate }]} numberOfLines={2}>{labels.outside} · {labels.recenter}</Text>
        </Pressable>
      ) : anyFailed ? (
        <View style={[styles.offline, { backgroundColor: c.card }]}>
          <WifiOff size={12} color={c.warning} />
          <Text style={[styles.offlineText, { color: c.slateSoft }]} numberOfLines={1}>{labels.tilesOffline}</Text>
        </View>
      ) : compact && activeMode ? null : (
        <View pointerEvents="none" style={[styles.legend, { maxWidth: compact ? '65%' : '78%', backgroundColor: 'rgba(255,255,255,0.9)', flexDirection: rtl ? 'row-reverse' : 'row' }]}>
          <View style={[styles.legendStation, { borderColor: c.purple }]} />
          <Text style={[styles.legendText, { color: c.slateSoft }]}>{labels.stations}</Text>
          <View style={[styles.legendScooter, { backgroundColor: c.magenta }]} />
          <Text style={[styles.legendText, { color: c.slateSoft }]}>{rtl ? 'أسطول محاكى' : 'Demo fleet'}</Text>
          {zones.length ? (
            <>
              <View style={[styles.legendZone, { borderColor: c.success, backgroundColor: c.successSoft }]} />
              <Text style={[styles.legendText, { color: c.slateSoft }]}>{s.parking} ({s.simulated})</Text>
            </>
          ) : null}
        </View>
      )}

      {activeMode && fullscreen ? <DraftPanel ctx={ctx} /> : null}
      <Text pointerEvents="none" numberOfLines={1} style={[styles.attribution, { color: c.slateSoft, writingDirection: 'ltr' }]}>© OpenStreetMap contributors</Text>
    </View>
  );
}

/** Keep the small map's markers and controls in separate hit areas, even in RTL. */
function CompactToolbar({ ctx, size }: { ctx: Ctx; size: Size }) {
  const c = useColors();
  const zoom = (delta: number) => {
    const v = ctx.viewRef.current;
    ctx.animateTo(zoomAround(v, size, size.w / 2, size.h / 2, v.zoom + delta));
  };
  return <View style={{ flexDirection: ctx.arabic ? 'row-reverse' : 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 4, marginTop: 4 }}>
    <View style={{ flexDirection: 'row', gap: 4 }}>
      {[...(ctx.parkingZones ?? [])].sort((a, b) => a.id.localeCompare(b.id)).map((z) => <Pressable key={z.id} testID={`map-parking-${z.label?.toLowerCase() ?? z.id.replace('parking-', '').toLowerCase()}`}
        accessibilityRole="button" accessibilityLabel={`${ctx.s.zone} ${z.label ?? z.id} (${ctx.s.simulated}), ${ctx.s.spaces(z.count, z.capacity)}, ${ctx.s.status[z.status] ?? z.status}`}
        onPress={() => { ctx.onInteraction?.(); if (!ctx.guard()) ctx.setCallout(ctx.callout?.kind === 'parking' && ctx.callout.id === z.id ? null : { kind: 'parking', id: z.id }); }}
        style={{ minHeight: 44, minWidth: 44, borderRadius: 10, borderWidth: 1, borderColor: zoneColor(z.status, c), justifyContent: 'center', alignItems: 'center', paddingHorizontal: 4, backgroundColor: c.card }}>
        <Text style={{ fontSize: 12, fontWeight: '800', color: zoneColor(z.status, c) }}>{z.label ?? z.id.replace('parking-', '')}</Text>
        <Text style={{ fontSize: 10, color: c.slate }}>{z.count}/{z.capacity}</Text>
      </Pressable>)}
    </View>
    <View style={{ flexDirection: 'row', gap: 4 }}>
      <MapButton compact label={ctx.s.zoomIn} testID="map-zoom-in" onPress={() => zoom(1)}><Plus size={17} color={c.slate} /></MapButton>
      <MapButton compact label={ctx.s.zoomOut} testID="map-zoom-out" onPress={() => zoom(-1)}><Minus size={17} color={c.slate} /></MapButton>
      <MapButton compact label={ctx.labels.recenter} testID="map-recenter" onPress={ctx.recenter}><LocateFixed size={16} color={c.purple} /></MapButton>
      <MapButton compact label={ctx.s.full} testID="map-fullscreen" onPress={ctx.openFull}><Maximize2 size={15} color={c.slate} /></MapButton>
    </View>
  </View>;
}

function DraftPanel({ ctx, inline = false }: { ctx: Ctx; inline?: boolean }) {
  const c = useColors();
  const { draft, activeMode, s, arabic } = ctx;
  const rtl = arabic;
  const textDir = { textAlign: rtl ? 'right' : 'left', writingDirection: rtl ? 'rtl' : 'ltr' } as const;
  const draftColor = draft?.mode === 'pickup' ? c.success : c.magenta;
  const chooseCenter = () => ctx.tapPoint(fromUnit(ctx.viewRef.current.cx, ctx.viewRef.current.cy));
  return (
        <View accessibilityLiveRegion="polite" testID="map-draft-panel" style={[styles.draftPanel, inline && { position: 'relative', left: 0, right: 0, bottom: 0, marginTop: 4 }, { backgroundColor: c.card, borderColor: draft ? draftColor : c.border }]}>
          {draft ? (
            <>
              <Text style={[styles.draftTitle, textDir, { color: draftColor }]}>{draft.mode === 'pickup' ? s.pickupDraft : s.destDraft}</Text>
              <Text numberOfLines={1} style={[styles.draftName, textDir, { color: c.slate }]}>
                {draft.kind === 'station' ? (() => { const pl = CAMPUS_PLACES.find((p) => p.id === draft.id); return pl ? (arabic ? pl.nameAr : pl.name) : ''; })() : s.mapPoint}
              </Text>
              {draft.kind === 'point' ? (
                <Text testID="map-snap-explanation" numberOfLines={2} style={[styles.metaText, textDir, { color: draft.snapped ? c.slateSoft : c.danger }]}>
                  {!draft.snapped ? s.invalid : draft.snapM < 1 ? s.onStreet : s.snapped(draft.snapM)}
                </Text>
              ) : null}
              <View style={[styles.draftRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                <DraftBtn label={s.cancel} testID="map-draft-cancel" disabled={ctx.confirmPending} onPress={ctx.cancel} bg={c.secondary} fg={c.slate} icon={<X size={13} color={c.slate} />} />
                <DraftBtn label={s.reselect} testID="map-draft-reselect" disabled={ctx.confirmPending} onPress={ctx.reselect} bg={c.purpleSoft} fg={c.purple} icon={<RotateCcw size={13} color={c.purple} />} />
                <DraftBtn label={s.confirm} testID="map-draft-confirm" onPress={ctx.confirm} bg={draftColor} fg={c.white} disabled={ctx.confirmPending || (draft.kind === 'point' && !draft.snapped)} icon={<Check size={13} color={c.white} />} />
              </View>
            </>
          ) : (
            <View style={[styles.draftRow, { flexDirection: rtl ? 'row-reverse' : 'row', alignItems: 'center' }]}>
              <Text numberOfLines={2} style={[styles.metaText, styles.flex, textDir, { color: c.slate }]}>{activeMode === 'pickup' ? s.tapPickup : s.tapDest}</Text>
              {ctx.onPickCoordinate ? <DraftBtn label={s.chooseCenter} testID="map-choose-center" onPress={chooseCenter} bg={c.purpleSoft} fg={c.purple} icon={<Crosshair size={13} color={c.purple} />} /> : null}
              <DraftBtn label={s.cancel} testID="map-pick-cancel" onPress={ctx.cancel} bg={c.secondary} fg={c.slate} icon={<X size={13} color={c.slate} />} />
            </View>
          )}
        </View>
  );
}

function touchPts(e: GestureResponderEvent, origin: Pt): Pt[] {
  return Array.from(e.nativeEvent.touches ?? []).slice(0, 2).map((t) => ({ x: t.pageX - origin.x, y: t.pageY - origin.y }));
}

function DraftBtn({ label, testID, onPress, bg, fg, icon, disabled }: { label: string; testID: string; onPress: () => void; bg: string; fg: string; icon: React.ReactNode; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!disabled }} disabled={disabled} testID={testID} onPress={onPress}
      style={({ pressed }) => [styles.draftBtn, { backgroundColor: bg, opacity: disabled ? 0.45 : pressed ? 0.8 : 1 }]}>
      {icon}
      <Text numberOfLines={1} style={[styles.calloutBtnText, { color: fg }]}>{label}</Text>
    </Pressable>
  );
}

/** Ride scooter glides between 1 s simulated positions; only this view animates. */
function MovingMarker({ id, point, scale, label, onPress }: { id: string; point: MapCoordinate; scale: number; label: string; onPress: (id: string) => void }) {
  const c = useColors();
  const at = (p: MapCoordinate) => { const u = toUnit(p); return { x: u.x * scale, y: u.y * scale }; };
  const pos = useRef(new Animated.ValueXY(at(point))).current;
  const lastScale = useRef(scale);
  useEffect(() => {
    const w = at(point);
    if (lastScale.current !== scale) { lastScale.current = scale; pos.stopAnimation(); pos.setValue(w); return; }
    const anim = Animated.timing(pos, { toValue: w, duration: 950, easing: Easing.linear, useNativeDriver: NATIVE });
    anim.start();
    return () => anim.stop();
  }, [point.latitude, point.longitude, scale, pos]);
  return (
    <Animated.View style={[styles.movingWrap, { transform: [{ translateX: pos.x }, { translateY: pos.y }] }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label} ${id}`} testID="map-moving-scooter" onPress={() => onPress(id)} hitSlop={8}
        style={[styles.scooter, styles.moving, { backgroundColor: c.purple, borderColor: c.white }]}>
        <Bike size={14} color={c.white} />
        <Text style={styles.scooterId}>{id}</Text>
      </Pressable>
    </Animated.View>
  );
}

function MapButton({ children, onPress, label, testID, compact }: { children: React.ReactNode; onPress: () => void; label: string; testID: string; compact?: boolean }) {
  const c = useColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} testID={testID} onPress={onPress} hitSlop={compact ? 2 : 0} style={({ pressed }) => [styles.mapBtn, compact && { width: 40, height: 40, borderRadius: 9 }, { backgroundColor: c.card, opacity: pressed ? 0.75 : 1 }]}>
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { borderRadius: 22, overflow: 'hidden', borderWidth: 1.5, position: 'relative' },
  tile: { position: 'absolute' },
  layer: { position: 'absolute', left: 0, top: 0, width: 0, height: 0, overflow: 'visible' },
  station: { position: 'absolute', width: 30, height: 30, borderRadius: 15, borderWidth: 2.5, alignItems: 'center', justifyContent: 'center' },
  stationNum: { fontSize: 13, fontWeight: '800' },
  pin: { position: 'absolute', width: 28, alignItems: 'center' },
  pinHead: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  draftHead: { borderWidth: 2.5, borderStyle: 'dashed' },
  pinTail: { width: 3, height: 6, borderRadius: 2 },
  scooter: { position: 'absolute', width: 32, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 1, shadowColor: '#3B0A2A', shadowOpacity: 0.22, shadowRadius: 4, shadowOffset: { width: 0, height: 2 }, elevation: 3 },
  movingWrap: { position: 'absolute', left: 0, top: 0 },
  moving: { left: -17, top: -34, width: 34, height: 30, borderWidth: 2 },
  scooterId: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
  lastDot: { position: 'absolute', top: -4, right: -4, width: 11, height: 11, borderRadius: 6, borderWidth: 2 },
  crosshair: { position: 'absolute', width: 22, height: 22 },
  zoneLabel: { position: 'absolute', width: 60, height: 22, borderRadius: 11, borderWidth: 1.5, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 3 },
  zoneLetter: { width: 16, height: 16, borderRadius: 8, textAlign: 'center', fontSize: 10, fontWeight: '800', lineHeight: 16, overflow: 'hidden' },
  zoneCount: { fontSize: 10.5, fontWeight: '700' },
  zoneMeta: { alignItems: 'center', gap: 6 },
  statusChip: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 8 },
  statusText: { color: '#FFFFFF', fontSize: 10.5, fontWeight: '800' },
  meter: { height: 6, borderRadius: 3, overflow: 'hidden' },
  metaText: { fontSize: 11.5, fontWeight: '600' },
  controls: { position: 'absolute', right: 8, top: 8, gap: 6 },
  mapBtn: { width: 44, height: 44, borderRadius: 11, alignItems: 'center', justifyContent: 'center', shadowColor: '#0F172A', shadowOpacity: 0.12, shadowRadius: 4, shadowOffset: { width: 0, height: 1 }, elevation: 2 },
  callout: { position: 'absolute', zIndex: 20, width: 190, borderRadius: 14, borderWidth: 1, padding: 8, gap: 6, shadowColor: '#0F172A', shadowOpacity: 0.16, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 5 },
  calloutHead: { alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  calloutClose: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  calloutTitle: { fontSize: 13, fontWeight: '700', flex: 1 },
  calloutRow: { gap: 6 },
  calloutBtn: { flex: 1, minHeight: 34, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  calloutBtnText: { fontSize: 11.5, fontWeight: '700', textAlign: 'center' },
  draftPanel: { position: 'absolute', left: 8, right: 52, bottom: 22, borderRadius: 14, borderWidth: 1.5, padding: 8, gap: 4, shadowColor: '#0F172A', shadowOpacity: 0.16, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 6 },
  draftCompact: { bottom: 4, right: 44, padding: 6, gap: 2 },
  draftTitle: { fontSize: 10.5, fontWeight: '800', letterSpacing: 0.4, textTransform: 'uppercase' },
  draftName: { fontSize: 13.5, fontWeight: '700' },
  draftRow: { gap: 6, marginTop: 2 },
  draftBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, minHeight: 44, paddingHorizontal: 9, borderRadius: 9, flexShrink: 1 },
  offline: { position: 'absolute', left: 8, top: 8, right: 52, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 5, borderRadius: 10 },
  offlineText: { fontSize: 11.5, fontWeight: '600', flex: 1 },
  legend: { position: 'absolute', left: 8, top: 8, maxWidth: '78%', flexWrap: 'wrap', alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 10 },
  legendStation: { width: 10, height: 10, borderRadius: 5, borderWidth: 2, backgroundColor: '#FFFFFF' },
  legendScooter: { width: 10, height: 10, borderRadius: 3, marginLeft: 4 },
  legendZone: { width: 11, height: 9, borderRadius: 2, borderWidth: 1.5, borderStyle: 'dashed', marginLeft: 4 },
  legendText: { fontSize: 10.5, fontWeight: '600' },
  attribution: { position: 'absolute', left: 6, bottom: 4, fontSize: 9, backgroundColor: 'rgba(255,255,255,0.82)', paddingHorizontal: 5, paddingVertical: 1, borderRadius: 5, overflow: 'hidden' },
  fullRoot: { flex: 1, paddingHorizontal: 12, gap: 10 },
  fullHead: { alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  fullTitle: { fontSize: 18, fontWeight: '800', flex: 1 },
});
