import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, Platform, Pressable, ScrollView, StatusBar, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, ArrowRight, ArrowUpDown, Award, ChevronDown, Clock3, Compass, Info, Languages, Map as MapIcon, MapPin, Menu, MessageSquareWarning, Navigation, ShieldCheck, Ticket, Wallet, X, Zap } from 'lucide-react-native';
import { CampusMap } from '@/components/CampusMap';
import { TerrainLegend } from '@/components/rider/TerrainLegend';
import { useMapExpansion } from '@/components/rider/useMapExpansion';
import { JeenyLogo } from '@/components/JeenyLogo';
import { useColors } from '@/hooks/useColors';
import { campusPlace } from '@/src/engine/journey';
import type { MapCoordinate, PlaceId } from '@/src/engine/journey';
import type { RiderMode, RideFeedback } from '@/src/state/RiderContext';
import { Num, dirProps, jod, tapFeedback, useCopy } from '@/components/rider/kit';
import { useRideModel } from '@/components/rider/model';
import { ActiveRideCard, InstantCard, RoutePanel } from '@/components/rider/RideCards';
import { TripsPanel } from '@/components/rider/TripsPanel';
import { RiderSheet } from '@/components/rider/Sheets';
import type { SheetKind } from '@/components/rider/Sheets';
import { PassContent, RewardsContent } from '@/components/rider/Sheets';
import { FeeModal } from '@/components/rider/FeeModal';
import { ReportModal } from '@/components/rider/ReportModal';
import { ParkingModal } from '@/components/rider/ParkingModal';
import { parkingOptions } from '@/src/engine/parking';
import { parkingDestination } from '@/src/state/RiderContext';
import { previewDropOffX, rx, sx, totalOf, useRiderX } from '@/components/rider/contract';
import type { DropOffPreview } from '@/components/rider/contract';

type Screen = 'main' | 'trips' | 'pass' | 'rewards';
type PickMode = 'pickup' | 'destination' | 'dropoff' | null;
type Review =
  | { kind: 'request'; unitId: string }
  | { kind: 'free'; unitId: string }
  | { kind: 'dropoff'; preview: DropOffPreview }
  | { kind: 'endFree' }
  | null;

const UNIVERSITY: PlaceId[] = ['ASU', 'LIBRARY'];
const INSIDE: PlaceId[] = ['LIBRARY', 'SPORTS', 'ENGINEERING'];

export default function RiderHome() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { height: winH } = useWindowDimensions();
  const { t, ar, align, placeName } = useCopy();
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    document.documentElement.dir = ar ? 'rtl' : 'ltr';
    document.documentElement.lang = ar ? 'ar' : 'en';
  }, [ar]);
  const rider = useRiderX();
  const {
    state, hydrated, storageError, retryStorage, setLanguage, setMode, setPickup, setDestination, swapDirection, resetRide,
    requestRide, finishRide, setCustomPoint, setFreeRide, finishFreeRide, changeDropOff, setSimulationPaused,
  } = rider;
  const model = useRideModel();
  const [sheet, setSheet] = useState<SheetKind>(null);
  const [passportId, setPassportId] = useState('B');
  const [menuOpen, setMenuOpen] = useState(false);
  const [category, setCategory] = useState<'uni' | 'inside' | null>(null);
  const [accountOpen, setAccountOpen] = useState(false);
  const [screen, setScreen] = useState<Screen>('main');
  const [pickMode, setPickMode] = useState<PickMode>(null);
  const [review, setReview] = useState<Review>(null);
  const [parkingFeedback, setParkingFeedback] = useState<RideFeedback | null>(null);
  const [reportTrip, setReportTrip] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [reducedMotion, setReducedMotion] = useState(false);
  const toast = useRef(new Animated.Value(0)).current;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReducedMotion);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReducedMotion);
    const media = Platform.OS === 'web' && typeof window !== 'undefined' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    const sync = () => { if (media) setReducedMotion(media.matches); };
    sync();
    media?.addEventListener('change', sync);
    return () => { sub.remove(); media?.removeEventListener('change', sync); };
  }, []);

  // Pause the simulation while backgrounded; resume only if no stop/fee step holds it paused.
  const holdPause = useRef(false);
  holdPause.current = parkingFeedback !== null || pickMode === 'dropoff' || (review !== null && review.kind !== 'request' && review.kind !== 'free') || (model.ride.status === 'active' && model.ride.progress >= 1);
  const pauseRef = useRef(setSimulationPaused);
  pauseRef.current = setSimulationPaused;
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') { if (!holdPause.current) pauseRef.current?.(false); }
      else pauseRef.current?.(true);
    });
    return () => sub.remove();
  }, []);

  const notify = (message: string) => {
    setNotice(message);
    if (timer.current) clearTimeout(timer.current);
    if (reducedMotion) toast.setValue(1);
    else Animated.timing(toast, { toValue: 1, duration: 180, useNativeDriver: Platform.OS !== 'web' }).start();
    AccessibilityInfo.announceForAccessibility?.(message);
    timer.current = setTimeout(() => {
      if (reducedMotion) { toast.setValue(0); setNotice(''); }
      else Animated.timing(toast, { toValue: 0, duration: 220, useNativeDriver: Platform.OS !== 'web' }).start(() => setNotice(''));
    }, 2400);
  };

  useEffect(() => {
    if (hydrated && state.mode === 'trips') setMode('instant');
  }, [hydrated, state.mode, setMode]);

  const st = sx(state);
  const ride = model.ride;
  const r = rx(ride);
  const openScreen = (next: Screen) => { tapFeedback(); setAccountOpen(false); setMenuOpen(false); setScreen(next); };
  const openPassport = (id: string) => { setPassportId(id); setSheet('passport'); };

  const chooseDestination = (id: PlaceId) => {
    if (st.freeRide) setFreeRide?.(false);
    setDestination(id);
    setMenuOpen(false); setCategory(null); setPickMode(null);
    notify(t('destSet'));
  };
  const startPick = (m: 'pickup' | 'destination') => { setMenuOpen(false); setCategory(null); setPickMode(m); };

  const openDropPreview = (point: MapCoordinate) => {
    const preview = previewDropOffX(state, point);
    if (!preview) { notify(t('noRouteThere')); return; }
    setReview({ kind: 'dropoff', preview });
  };
  const pickStation = async (mode: 'pickup' | 'destination', id: PlaceId) => {
    if (pickMode === 'dropoff') { openDropPreview(campusPlace(id)); return true; }
    const unchanged = mode === 'pickup' ? state.originId === id && !st.originPoint : state.destinationId === id && !st.destinationPoint;
    const ok = unchanged || await (mode === 'pickup' ? setPickup(id) : setDestination(id));
    if (!ok) { notify(t('actionFailed')); return false; }
    setPickMode(null);
    notify(mode === 'pickup' ? t('pickupSet') : t('destSet'));
    return true;
  };
  const pickCoordinate = async (mode: 'pickup' | 'destination', point: MapCoordinate) => {
    if (pickMode === 'dropoff') { openDropPreview(point); return true; }
    if (!setCustomPoint) { notify(t('noRouteThere')); return false; }
    const ok = await setCustomPoint(mode, point);
    if (ok) { setPickMode(null); notify(mode === 'pickup' ? t('pickupSet') : t('destSet')); }
    else notify(t('noRouteThere'));
    return ok;
  };
  const cancelPick = () => {
    if (pickMode === 'dropoff') setSimulationPaused?.(false);
    setPickMode(null);
  };
  const swap = () => { cancelPick(); swapDirection(); notify(t('swapped')); };

  // ---- Fee / confirmation flows ----
  const openRequest = (unitId: string) => { if (st.freeRide) setFreeRide?.(false); setReview({ kind: 'request', unitId }); };
  const openFree = () => {
    if (!model.freeBest || !setFreeRide) return;
    setPickMode(null);
    setFreeRide(true);
    setReview({ kind: 'free', unitId: model.freeBest.scooter.id });
  };
  const openChangeDrop = () => { setSimulationPaused?.(true); setPickMode('dropoff'); setMenuOpen(false); };
  const openEndFree = () => { setSimulationPaused?.(true); setParkingFeedback('smooth'); };
  const closeReview = () => {
    const kind = review?.kind;
    setReview(null);
    if (kind === 'free') setFreeRide?.(false);
    if (kind === 'dropoff' || kind === 'endFree') { setPickMode(null); setSimulationPaused?.(false); }
  };
  const confirmReview = async (): Promise<boolean> => {
    if (!review) return false;
    const total = totalOf(model.quote);
    if (review.kind === 'request' || review.kind === 'free') {
      requestRide(review.unitId, total);
      setReview(null);
      notify(t('requested'));
      return true;
    }
    if (review.kind === 'dropoff') {
      const p = review.preview;
      const ok = changeDropOff ? await changeDropOff(p.point, totalOf(p.quote)) : false;
      if (ok) { setReview(null); setPickMode(null); setSimulationPaused?.(false); notify(t('dropChanged')); }
      return ok;
    }
    const ok = finishFreeRide ? await finishFreeRide(total) : false;
    if (ok) { setReview(null); } // stays paused until feedback is given
    return ok;
  };
  const giveFeedback = (f: RideFeedback) => {
    if (f === 'broken') {
      void finishRide(f).then((ok) => notify(ok ? t('savedBroken') : t('actionFailed')));
    } else {
      setSimulationPaused?.(true);
      setParkingFeedback(f);
    }
  };

  // ---- Responsive compact map; rider content grows in normal scroll flow. ----
  const topPad = Platform.OS === 'web' ? Math.max(insets.top, 67) : insets.top;
  const bottomPad = (Platform.OS === 'web' ? 34 : insets.bottom) + 8;
  const usable = winH - topPad - bottomPad;
  const mapH = Math.round(Math.min(210, Math.max(128, usable * 0.255 - 50)));
  const mapExpansion = useMapExpansion(mapH, reducedMotion);
  const Arrow = ar ? ArrowLeft : ArrowRight;
  const BackIcon = ar ? ArrowRight : ArrowLeft;
  const mapPick = pickMode === 'dropoff' ? 'destination' : pickMode;
  const freeIdle = !!st.freeRide && !model.busy;
  const activeFree = ride.status === 'active' && !!r.freeRide;
  const freeBusy = model.busy && !!r.freeRide;
  const destLabel = freeIdle || freeBusy ? t('freeNoDest') : placeName(state.destinationId);

  const reviewQuote = review?.kind === 'dropoff' ? review.preview.quote : model.quote;
  const oldTotal = r.paidJod ?? ride.fareJod;
  const reviewProps = review?.kind === 'dropoff'
    ? { title: activeFree ? t('chooseStop') : t('changeDrop'), confirmLabel: t('confirmChange'), cancelLabel: t('keepDrop'), compare: { oldTotal, newTotal: totalOf(review.preview.quote), delta: review.preview.additionalCharge } }
    : review?.kind === 'endFree'
      ? { title: t('endTitle'), confirmLabel: t('endConfirm'), paid: r.paidJod ?? ride.fareJod }
      : review?.kind === 'free'
        ? { title: t('rideFree'), confirmLabel: t('confirmFree'), note: t('freeStartNote') }
        : { title: t('confirmFare'), confirmLabel: t('confirmRequest') };

  return (
    <View style={[styles.root, { backgroundColor: c.background }, Platform.OS !== 'web' && { direction: ar ? 'rtl' : 'ltr' }]}>
      <StatusBar barStyle="dark-content" />
      <View {...dirProps(ar)} style={[styles.frame, { paddingTop: topPad + 4, paddingBottom: bottomPad, paddingLeft: insets.left + 14, paddingRight: insets.right + 14 }]}>
        {/* Header: logo · tiny wallet · account menu */}
        <View testID="main-header" style={styles.header}>
          <JeenyLogo />
          <View testID="header-actions" style={styles.headerActions}>
            {screen !== 'main' ? (
              <Pressable accessibilityRole="button" accessibilityLabel={t('back')} testID="back-to-ride" onPress={() => { tapFeedback(); setScreen('main'); }} style={[styles.chip, { backgroundColor: c.purpleSoft, borderColor: c.purpleSoft }]}>
                <BackIcon size={15} color={c.purple} />
                <Text style={[styles.chipText, { color: c.purple }]}>{t('back')}</Text>
              </Pressable>
            ) : (
              <View testID="header-wallet" style={[styles.walletChip, { backgroundColor: c.secondary }]} accessibilityLabel={`${t('wallet')} ${jod(state.walletJod)}`}>
                <Wallet size={14} color={c.purple} />
                <Num testID="wallet-balance" style={[styles.walletMini, { color: c.slate }]}>{jod(state.walletJod)}</Num>
              </View>
            )}
            <Pressable accessibilityRole="button" accessibilityLabel={t('menu')} accessibilityState={{ expanded: accountOpen }} testID="account-menu" onPress={() => { tapFeedback(); setMenuOpen(false); setAccountOpen(!accountOpen); }} style={[styles.iconChip, { backgroundColor: accountOpen ? c.purple : c.card, borderColor: accountOpen ? c.purple : c.border }]}>
              {accountOpen ? <X size={18} color={c.white} /> : <Menu size={18} color={c.purple} />}
            </Pressable>
          </View>
          {accountOpen ? (
            <View style={[styles.accountMenu, ar ? { left: 0 } : { right: 0 }, { backgroundColor: c.card, borderColor: c.border }]} testID="account-menu-list">
              <View style={[styles.profile, { backgroundColor: c.purple }]}>
                <View style={styles.profileTop}>
                  <View style={[styles.avatar, { backgroundColor: 'rgba(255,255,255,0.18)' }]}><Text style={[styles.avatarText, { color: c.white }]}>{ar ? 'أ' : 'A'}</Text></View>
                  <View style={styles.flex}>
                    <Text style={[styles.riderName, { color: c.white, textAlign: align }]}>{t('rider')}</Text>
                    <Text style={[styles.tier, { color: c.onPurpleMuted, textAlign: align }]}>{t('tier')}</Text>
                  </View>
                </View>
                <View style={styles.profileRow}>
                  <View style={[styles.profileStat, { backgroundColor: 'rgba(255,255,255,0.14)' }]}>
                    <Text style={[styles.profileLabel, { color: c.onPurpleMuted }]}>{t('wallet')}</Text>
                    <Num testID="menu-wallet-balance" style={[styles.profileValue, { color: c.white }]}>{jod(state.walletJod)}</Num>
                  </View>
                  <View style={[styles.profileStat, { backgroundColor: 'rgba(255,255,255,0.14)' }]} testID="membership-badge">
                    <Text style={[styles.profileLabel, { color: c.onPurpleMuted }]}>{t('campusPass')}</Text>
                    <View style={styles.passRow}>
                      {model.passActive ? <ShieldCheck size={13} color={c.white} /> : null}
                      <Text numberOfLines={1} style={[styles.passText, { color: c.white }]}>{model.passActive ? (state.passType === 'monthly' ? t('monthly') : t('weekly')) : t('passNone')}</Text>
                    </View>
                  </View>
                </View>
              </View>
              {([
                ['trips', t('myTrips'), Clock3, 'menu-trips'],
                ['pass', t('campusPass'), Ticket, 'campus-pass-open'],
                ['rewards', t('rewardsBenefits'), Award, 'rewards-open'],
              ] as const).map(([key, label, Icon, id]) => (
                <Pressable key={key} accessibilityRole="menuitem" testID={id} onPress={() => openScreen(key)} style={({ pressed }) => [styles.menuItem, { backgroundColor: pressed || screen === key ? c.purpleSoft : 'transparent' }]}>
                  <Icon size={18} color={c.purple} />
                  <Text style={[styles.menuText, { color: c.slate, textAlign: align }]}>{label}</Text>
                </Pressable>
              ))}
              <Pressable accessibilityRole="menuitem" testID="language-toggle" onPress={() => { tapFeedback(); setAccountOpen(false); setLanguage(ar ? 'en' : 'ar'); }} style={({ pressed }) => [styles.menuItem, { backgroundColor: pressed ? c.purpleSoft : 'transparent' }]}>
                <Languages size={18} color={c.magenta} />
                <Text style={[styles.menuText, { color: c.slate, textAlign: align }]}>{t('language')}</Text>
                <Text style={[styles.chipText, { color: c.magenta }]}>{t('languageValue')}</Text>
              </Pressable>
              <View style={[styles.divider, { backgroundColor: c.border }]} />
              <Pressable accessibilityRole="menuitem" accessibilityState={{ disabled: model.busy }} disabled={model.busy} testID="menu-reset-demo" onPress={() => { setAccountOpen(false); setSheet('info'); }} style={[styles.menuItemSmall, { opacity: model.busy ? 0.4 : 1 }]}>
                <Info size={15} color={c.mutedForeground} />
                <Text style={[styles.footerText, { color: c.mutedForeground, textAlign: align }]}>{t('resetDemo')}</Text>
              </Pressable>
              <Pressable accessibilityRole="menuitem" testID="open-info" onPress={() => { setAccountOpen(false); setSheet('info'); }} style={({ pressed }) => [styles.menuItemSmall, { backgroundColor: pressed ? c.purpleSoft : 'transparent' }]}>
                <Info size={15} color={c.mutedForeground} />
                <Text style={[styles.footerText, { color: c.mutedForeground, textAlign: align }]}>{t('about')}</Text>
              </Pressable>
            </View>
          ) : null}
        </View>

        {storageError ? (
          <View accessibilityRole="alert" style={[styles.banner, { backgroundColor: c.dangerSoft }]}>
            <Text numberOfLines={2} style={[styles.muted, styles.flex, { color: c.danger, textAlign: align }]}>{storageError}</Text>
            <Pressable accessibilityRole="button" testID="retry-storage" onPress={retryStorage} style={[styles.retry, { borderColor: c.danger }]}>
              <Text style={[styles.chipText, { color: c.danger }]}>{t('retryStorage')}</Text>
            </Pressable>
          </View>
        ) : null}

        {screen !== 'main' ? (
          <ScrollView style={styles.flex} contentContainerStyle={styles.gap} showsVerticalScrollIndicator={false} testID={`screen-${screen}`}>
            <Text accessibilityRole="header" style={[styles.screenTitle, { color: c.slate, textAlign: align }]}>
              {screen === 'trips' ? t('myTrips') : screen === 'pass' ? t('campusPass') : t('rewardsBenefits')}
            </Text>
            {screen === 'trips' ? <TripsPanel model={model} openPassport={openPassport} notify={notify} reducedMotion={reducedMotion} /> : null}
            {screen === 'pass' ? <PassContent notify={notify} /> : null}
            {screen === 'rewards' ? <RewardsContent /> : null}
            <Pressable accessibilityRole="button" testID="back-to-ride-bottom" onPress={() => setScreen('main')} style={[styles.backBig, { borderColor: c.purple }]}>
              <BackIcon size={16} color={c.purple} />
              <Text style={[styles.chipText, { color: c.purple }]}>{t('back')}</Text>
            </Pressable>
          </ScrollView>
        ) : (
          <ScrollView testID="rider-scroll" style={[styles.flex, Platform.OS === 'web' && { overflowAnchor: 'none' } as object]} contentContainerStyle={styles.riderContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {/* Where to */}
            <View style={styles.whereWrap}>
              <View style={[styles.where, { backgroundColor: c.card, borderColor: menuOpen ? c.purple : c.border }]}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${t('whereQ')} ${placeName(state.originId)} ${t('to')} ${destLabel}`}
                  accessibilityState={{ expanded: menuOpen, disabled: model.busy }}
                  testID="where-to"
                  disabled={model.busy}
                  onPress={() => { tapFeedback(); setAccountOpen(false); setMenuOpen(!menuOpen); setCategory(null); }}
                  style={styles.whereMain}
                >
                  <View style={styles.whereQRow}>
                    <Text numberOfLines={1} style={[styles.whereQ, { color: c.purple, textAlign: align }]}>{t('whereQ')}</Text>
                    {!model.busy ? <ChevronDown size={14} color={c.purple} style={{ transform: [{ rotate: menuOpen ? '180deg' : '0deg' }] }} /> : null}
                  </View>
                  <View style={styles.whereLine}>
                    <View style={[styles.dot, { backgroundColor: c.success }]} />
                    <Text numberOfLines={1} style={[styles.whereFrom, { color: c.slateSoft }]} testID="origin-name">{placeName(state.originId)}</Text>
                    <Arrow size={14} color={c.mutedForeground} />
                    <View style={[styles.dot, { backgroundColor: c.magenta }]} />
                    <Text numberOfLines={1} style={[styles.whereTo, { color: c.slate }]} testID="destination-name">{destLabel}</Text>
                  </View>
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel={t('swap')} testID="swap-directions" disabled={model.busy || freeIdle} hitSlop={6} onPress={swap} style={[styles.swap, { backgroundColor: c.purpleSoft, opacity: model.busy || freeIdle ? 0.4 : 1 }]}>
                  <ArrowUpDown size={18} color={c.purple} />
                </Pressable>
              </View>
              {menuOpen ? (
                <View style={[styles.menu, { backgroundColor: c.card, borderColor: c.border }]} testID="destination-menu">
                  {category ? (
                    <>
                      <Pressable accessibilityRole="button" testID="destination-category-back" onPress={() => setCategory(null)} style={styles.menuItemSmall}>
                        <BackIcon size={15} color={c.purple} />
                        <Text style={[styles.menuLabel, { color: c.purple }]}>{category === 'uni' ? t('university') : t('insideUni')}</Text>
                      </Pressable>
                      {(category === 'uni' ? UNIVERSITY : INSIDE).map((id) => (
                        <DestItem key={id} id={id} label={placeName(id)} selected={id === state.destinationId && !st.destinationPoint} onPress={() => chooseDestination(id)} />
                      ))}
                    </>
                  ) : (
                    <>
                      {([['uni', t('university')], ['inside', t('insideUni')]] as const).map(([k, label]) => (
                        <Pressable key={k} accessibilityRole="menuitem" testID={`destination-cat-${k}`} onPress={() => { tapFeedback(); setCategory(k); }} style={({ pressed }) => [styles.menuItem, { backgroundColor: pressed ? c.purpleSoft : 'transparent' }]}>
                          <Compass size={17} color={c.purple} />
                          <Text style={[styles.menuText, { color: c.slate, textAlign: align }]}>{label}</Text>
                          <Arrow size={15} color={c.mutedForeground} />
                        </Pressable>
                      ))}
                      {(['ASU', 'ENGINEERING', 'SHAFA'] as PlaceId[]).map((id) => (
                        <DestItem key={id} id={id} label={placeName(id)} selected={id === state.destinationId && !st.destinationPoint} onPress={() => chooseDestination(id)} />
                      ))}
                      <View style={[styles.divider, { backgroundColor: c.border }]} />
                      <Pressable accessibilityRole="menuitem" testID="map-select-destination" onPress={() => startPick('destination')} style={({ pressed }) => [styles.menuItem, { backgroundColor: pressed ? c.purpleSoft : 'transparent' }]}>
                        <MapIcon size={17} color={c.magenta} />
                        <Text style={[styles.menuText, { color: c.magenta, textAlign: align }]}>{t('chooseMapLoc')}</Text>
                      </Pressable>
                      <Pressable accessibilityRole="menuitem" testID="map-select-pickup" onPress={() => startPick('pickup')} style={({ pressed }) => [styles.menuItem, { backgroundColor: pressed ? c.purpleSoft : 'transparent' }]}>
                        <Navigation size={17} color={c.success} />
                        <Text style={[styles.menuText, { color: c.slate, textAlign: align }]}>{t('choosePickupMap')}</Text>
                      </Pressable>
                    </>
                  )}
                </View>
              ) : null}
            </View>

            {/* Map + overlays */}
            <View>
              <View>
              <CampusMap
                geometry={model.route.geometry}
                terrain={model.route.terrain}
                walkingGeometry={model.route.walkingGeometry}
                originId={state.originId}
                destinationId={state.destinationId}
                originPoint={st.originPoint ?? null}
                destinationPoint={st.destinationPoint ?? null}
                scooters={model.mapScooters}
                movingScooterId={model.movingScooterId ?? null}
                movingScooterPoint={model.movingScooterPoint ?? null}
                pickMode={mapPick}
                arabic={ar}
                disabled={model.busy}
                height={mapExpansion.height}
                compactHeight={mapH}
                onInteraction={mapExpansion.expand}
                labels={{ setPickup: t('setPickup'), setDest: t('setDest'), tilesOffline: t('tilesOffline'), demoPath: t('demoPath'), stations: t('stations'), close: t('close'), outside: t('outsideArea'), recenter: t('recenter') }}
                onScooterPress={openPassport}
                onPickStation={pickStation}
                onPickCoordinate={pickCoordinate}
                onCancelPick={cancelPick}
                onBeginPick={startPick}
                parkingZones={parkingOptions(state, parkingDestination(state))}
              />
              {!pickMode ? (
                <View pointerEvents="none" style={[styles.distPill, { backgroundColor: c.card, bottom: mapH < 160 ? 70 : 20 }]} accessibilityLiveRegion="polite">
                  {model.calculatingRoute ? (
                    <Text testID="route-calculating" style={[styles.distLabel, { color: c.mutedForeground }]}>{t('calculatingRoute')}</Text>
                  ) : freeIdle ? (
                    <Text style={[styles.distLabel, { color: c.purple }]}>{t('freeNoDest')}</Text>
                  ) : model.route.available ? (
                    <Num style={[styles.distLabel, { color: c.slate }]}>
                      <Num testID="calculated-distance">{`${model.route.distanceKm.toFixed(2)} km`}</Num>
                      {' · '}
                      <Num testID="estimated-duration">{`${(model.route.distanceKm / 18 * 60).toFixed(1)} min`}</Num>
                    </Num>
                  ) : <Text testID="route-unavailable" style={[styles.distLabel, { color: c.danger }]}>{t('routeUnavailable')}</Text>}
                </View>
              ) : null}
              </View>
              <View style={styles.mapFooter}>
              <TerrainLegend />
              {mapExpansion.expanded ? (
                <Pressable testID="map-collapse" accessibilityRole="button" accessibilityLabel={ar ? 'تصغير الخريطة' : 'Collapse map'}
                  onPress={(e) => { e.stopPropagation(); mapExpansion.collapse(); }}
                  style={[styles.collapse, { borderColor: c.border, backgroundColor: c.card }]}>
                  <ChevronDown size={16} color={c.purple} style={{ transform: [{ rotate: '180deg' }] }} />
                  <Text style={[styles.chipText, { color: c.purple }]}>{ar ? 'تصغير' : 'Collapse'}</Text>
                </Pressable>
              ) : null}
              </View>
            </View>

            {/* Mode bar */}
            <View style={[styles.tabs, { backgroundColor: c.card, borderColor: c.border }]} accessibilityRole="tablist">
              {([['instant', t('instant'), Zap], ['route', t('route'), Compass]] as const).map(([key, label, Icon]) => {
                const active = (state.mode === 'route' ? 'route' : 'instant') === key;
                return (
                  <Pressable key={key} accessibilityRole="tab" accessibilityState={{ selected: active }} testID={`mode-${key}`} onPress={() => { tapFeedback(); setMode(key as RiderMode); }} style={[styles.tab, active && { backgroundColor: c.purple }]}>
                    <Icon size={15} color={active ? c.white : c.slateSoft} />
                    <Text style={[styles.tabText, { color: active ? c.white : c.slateSoft }]}>{label}</Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Natural height keeps every action reachable as the map grows. */}
            <View testID="ride-card-slot" pointerEvents={pickMode ? 'none' : 'auto'} accessibilityElementsHidden={!!pickMode} style={[styles.cardSlot, pickMode && { opacity: 0.45 }]}>
              {ride.status === 'feedback' ? (
                <View style={[styles.banner, { backgroundColor: c.successSoft }]}>
                  <Text numberOfLines={2} style={[styles.muted, styles.flex, { color: c.success, textAlign: align }]}>{ride.feedback === 'broken' ? t('savedBroken') : t('savedSmooth')}</Text>
                  {ride.completedRideId ? (
                    <Pressable accessibilityRole="button" accessibilityLabel={t('reportProblem')} testID="post-trip-report" onPress={() => setReportTrip(ride.completedRideId)} style={[styles.retry, { borderColor: c.magenta, flexDirection: 'row', alignItems: 'center', gap: 4 }]}>
                      <MessageSquareWarning size={14} color={c.magenta} />
                      <Text style={[styles.chipText, { color: c.magenta }]}>{t('reportProblem')}</Text>
                    </Pressable>
                  ) : null}
                  <Pressable accessibilityRole="button" testID="dismiss-ride-feedback" onPress={resetRide} style={[styles.retry, { borderColor: c.success }]}>
                    <Text style={[styles.chipText, { color: c.success }]}>{t('done')}</Text>
                  </Pressable>
                </View>
              ) : null}
              {!hydrated && !storageError ? (
                <View style={[styles.skeleton, { backgroundColor: c.secondary }]} accessibilityLabel={t('loading')} />
              ) : ride.status === 'active' ? (
                <ActiveRideCard model={model} notify={notify} openPassport={openPassport} onChangeDrop={openChangeDrop} onEndFree={openEndFree} onFeedback={giveFeedback} />
              ) : state.mode === 'route' ? (
                <RoutePanel model={model} notify={notify} openPassport={openPassport} reducedMotion={reducedMotion} onRequest={openRequest} onFree={openFree} />
              ) : (
                <InstantCard model={model} notify={notify} openPassport={openPassport} onRequest={openRequest} onFree={openFree} />
              )}
            </View>
          </ScrollView>
        )}
      </View>

      {notice ? (
        <Animated.View
          pointerEvents="none"
          accessibilityLiveRegion="polite"
          style={[styles.toast, { top: topPad + 6, backgroundColor: c.slate, opacity: toast, transform: [{ translateY: toast.interpolate({ inputRange: [0, 1], outputRange: [reducedMotion ? 0 : -10, 0] }) }] }]}
        >
          <Text style={styles.toastText}>{notice}</Text>
        </Animated.View>
      ) : null}

      <FeeModal
        visible={review !== null}
        quote={review ? reviewQuote : null}
        walletJod={state.walletJod}
        reducedMotion={reducedMotion}
        onClose={closeReview}
        onConfirm={confirmReview}
        {...reviewProps}
      />
      <ReportModal tripId={reportTrip} onClose={() => setReportTrip(null)} reducedMotion={reducedMotion} />
      <ParkingModal visible={parkingFeedback !== null} feedback={parkingFeedback ?? 'smooth'} notify={notify} onClose={() => { setParkingFeedback(null); setSimulationPaused?.(false); }} />
      <RiderSheet kind={sheet} passportId={passportId} onClose={() => setSheet(null)} notify={notify} reducedMotion={reducedMotion} />
    </View>
  );
}

function DestItem({ id, label, selected, onPress }: { id: PlaceId; label: string; selected: boolean; onPress: () => void }) {
  const c = useColors();
  const { align } = useCopy();
  return (
    <Pressable accessibilityRole="menuitem" testID={`destination-${id.toLowerCase()}`} onPress={onPress} style={({ pressed }) => [styles.menuItem, { backgroundColor: pressed || selected ? c.purpleSoft : 'transparent' }]}>
      <MapPin size={17} color={selected ? c.purple : c.slateSoft} />
      <Text style={[styles.menuText, { color: c.slate, textAlign: align }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  frame: { flex: 1, maxWidth: 560, width: '100%', alignSelf: 'center', gap: 8 },
  gap: { gap: 8 },
  flex: { flex: 1, minWidth: 0 },
  cardSlot: { gap: 8, flexShrink: 0 },
  riderContent: { gap: 8, paddingBottom: 12 },
  mapFooter: { gap: 4 },
  collapse: { minHeight: 44, paddingHorizontal: 12, borderWidth: 1, borderRadius: 12, alignSelf: 'flex-end', flexDirection: 'row', alignItems: 'center', gap: 4 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 42, zIndex: 40 },
  accountMenu: { position: 'absolute', top: 48, width: 280, borderRadius: 22, borderWidth: 1, padding: 6, gap: 2, shadowColor: '#0F172A', shadowOpacity: 0.16, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 12 },
  profile: { borderRadius: 17, padding: 11, gap: 10, marginBottom: 4 },
  profileTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 17, fontWeight: '800' },
  riderName: { fontSize: 16, fontWeight: '800' },
  tier: { fontSize: 12.5, fontWeight: '600' },
  profileRow: { flexDirection: 'row', gap: 6 },
  profileStat: { flex: 1, borderRadius: 12, paddingHorizontal: 9, paddingVertical: 6, gap: 1 },
  profileLabel: { fontSize: 11, fontWeight: '600' },
  profileValue: { fontSize: 15, fontWeight: '800' },
  passRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  passText: { fontSize: 13, fontWeight: '700', flexShrink: 1 },
  screenTitle: { fontSize: 24, fontWeight: '800', letterSpacing: -0.5 },
  backBig: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 48, borderRadius: 16, borderWidth: 1.5, marginBottom: 8 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 38, paddingHorizontal: 11, borderRadius: 19, borderWidth: 1 },
  walletChip: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 34, paddingHorizontal: 10, borderRadius: 17 },
  walletMini: { fontSize: 13, fontWeight: '800' },
  iconChip: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  chipText: { fontSize: 13, fontWeight: '700' },
  muted: { fontSize: 12.5, lineHeight: 17 },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 16, padding: 9 },
  retry: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 9, minHeight: 36, justifyContent: 'center' },
  skeleton: { height: 160, borderRadius: 24 },
  whereWrap: { zIndex: 20 },
  where: { flexDirection: 'row', alignItems: 'center', borderRadius: 18, borderWidth: 1.5, paddingLeft: 12, paddingRight: 6, minHeight: 56, gap: 8 },
  whereMain: { flex: 1, minHeight: 54, justifyContent: 'center', gap: 2 },
  whereQRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  whereQ: { fontSize: 12, fontWeight: '800', letterSpacing: 0.1, flexShrink: 1 },
  whereLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  whereFrom: { fontSize: 13.5, fontWeight: '600', flexShrink: 1 },
  whereTo: { fontSize: 15, fontWeight: '800', flexShrink: 1 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  swap: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  menu: { position: 'absolute', top: 62, left: 0, right: 0, borderRadius: 20, borderWidth: 1, padding: 6, shadowColor: '#0F172A', shadowOpacity: 0.16, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 10 },
  menuLabel: { fontSize: 13, fontWeight: '800' },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, paddingHorizontal: 10, borderRadius: 12 },
  menuItemSmall: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40, paddingHorizontal: 10, borderRadius: 12 },
  menuText: { fontSize: 14.5, fontWeight: '600', flex: 1 },
  divider: { height: 1, marginVertical: 4, marginHorizontal: 8 },
  distPill: { position: 'absolute', left: 8, bottom: 20, borderRadius: 10, paddingHorizontal: 9, paddingVertical: 4, shadowColor: '#0F172A', shadowOpacity: 0.1, shadowRadius: 4, shadowOffset: { width: 0, height: 1 }, elevation: 2 },
  distLabel: { fontSize: 12.5, fontWeight: '700' },
  pickBanner: { position: 'absolute', left: 8, right: 52, bottom: 20, flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 14, paddingLeft: 10, paddingRight: 4, paddingVertical: 4 },
  pickText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  pickClose: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  tabs: { flexDirection: 'row', borderRadius: 16, borderWidth: 1, padding: 4, gap: 4 },
  tab: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 38, borderRadius: 12 },
  tabText: { fontSize: 14, fontWeight: '700' },
  footerText: { fontSize: 12.5, fontWeight: '600' },
  toast: { position: 'absolute', alignSelf: 'center', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, maxWidth: '88%' },
  toastText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '600', textAlign: 'center' },
});
