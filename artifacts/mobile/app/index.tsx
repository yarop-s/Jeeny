import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Platform, Pressable, ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, ArrowRight, ArrowUpDown, Award, Clock3, Compass, Info, Languages, Map as MapIcon, MapPin, Menu, ShieldCheck, Ticket, Wallet, Zap } from 'lucide-react-native';
import { CampusMap } from '@/components/CampusMap';
import { JeenyLogo } from '@/components/JeenyLogo';
import { useColors } from '@/hooks/useColors';
import { DESTINATION_CHOICES } from '@/src/engine/journey';
import type { PlaceId } from '@/src/engine/journey';
import { routeOptions } from '@/src/engine/routeOptions';
import { useRider } from '@/src/state/RiderContext';
import type { RiderMode } from '@/src/state/RiderContext';
import { Num, dirProps, jod, tapFeedback, useCopy } from '@/components/rider/kit';
import { useRideModel } from '@/components/rider/model';
import { ActiveRideCard, InstantCard, RoutePanel } from '@/components/rider/RideCards';
import { TripsPanel } from '@/components/rider/TripsPanel';
import { RiderSheet } from '@/components/rider/Sheets';
import type { SheetKind } from '@/components/rider/Sheets';
import { PassContent, RewardsContent } from '@/components/rider/Sheets';

type Screen = 'main' | 'trips' | 'pass' | 'rewards';

export default function RiderHome() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { t, ar, align, placeName } = useCopy();
  const rider = useRider();
  const { state, hydrated, storageError, retryStorage, setLanguage, setMode, setPickup, setDestination, swapDirection, resetRide } = rider;
  const model = useRideModel();
  const [sheet, setSheet] = useState<SheetKind>(null);
  const [passportId, setPassportId] = useState('B');
  const [menuOpen, setMenuOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [screen, setScreen] = useState<Screen>('main');
  const [pickMode, setPickMode] = useState<'pickup' | 'destination' | null>(null);
  const [notice, setNotice] = useState('');
  const [reducedMotion, setReducedMotion] = useState(false);
  const toast = useRef(new Animated.Value(0)).current;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReducedMotion);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReducedMotion);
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

  // Saved sessions from the old 3-tab layout may still say mode=trips.
  useEffect(() => {
    if (hydrated && state.mode === 'trips') setMode('instant');
  }, [hydrated, state.mode, setMode]);
  const selectedOption = useMemo(() => routeOptions(state).find((o) => o.id === state.routeId) ?? null, [state]);
  const openScreen = (next: Screen) => { tapFeedback(); setAccountOpen(false); setMenuOpen(false); setScreen(next); };

  const openPassport = (id: string) => { setPassportId(id); setSheet('passport'); };
  const chooseDestination = (id: PlaceId) => {
    setDestination(id);
    setMenuOpen(false);
    setPickMode(null);
    notify(t('destSet'));
  };
  const pickStation = (mode: 'pickup' | 'destination', id: PlaceId) => {
    if (mode === 'pickup') setPickup(id); else setDestination(id);
    setPickMode(null);
    notify(mode === 'pickup' ? t('pickupSet') : t('destSet'));
  };
  const swap = () => { swapDirection(); notify(t('swapped')); };

  const topPad = Platform.OS === 'web' ? Math.max(insets.top, 67) : insets.top;
  const bottomPad = (Platform.OS === 'web' ? 34 : insets.bottom) + 8;
  const ride = model.ride;
  const Arrow = ar ? ArrowLeft : ArrowRight;
  const BackIcon = ar ? ArrowRight : ArrowLeft;

  return (
    <View style={[styles.root, { backgroundColor: c.background }, Platform.OS !== 'web' && { direction: ar ? 'rtl' : 'ltr' }]}>
      <StatusBar barStyle="dark-content" />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: topPad + 4, paddingBottom: bottomPad, paddingLeft: insets.left + 14, paddingRight: insets.right + 14 }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View {...dirProps(ar)} style={styles.gap}>
          {/* Header */}
          <View style={styles.header}>
            <JeenyLogo />
            <View style={styles.headerActions}>
              {screen !== 'main' ? (
                <Pressable accessibilityRole="button" accessibilityLabel={t('back')} testID="back-to-ride" onPress={() => { tapFeedback(); setScreen('main'); }} style={[styles.chip, { backgroundColor: c.purpleSoft, borderColor: c.purpleSoft }]}>
                  <BackIcon size={15} color={c.purple} />
                  <Text style={[styles.chipText, { color: c.purple }]}>{t('back')}</Text>
                </Pressable>
              ) : null}
              <Pressable accessibilityRole="button" accessibilityLabel={t('menu')} accessibilityState={{ expanded: accountOpen }} testID="account-menu" onPress={() => { tapFeedback(); setMenuOpen(false); setAccountOpen(!accountOpen); }} style={[styles.iconChip, { backgroundColor: accountOpen ? c.purple : c.card, borderColor: accountOpen ? c.purple : c.border }]}>
                <Menu size={18} color={accountOpen ? c.white : c.purple} />
              </Pressable>
            </View>
            {accountOpen ? (
              <View style={[styles.accountMenu, ar ? { left: 0 } : { right: 0 }, { backgroundColor: c.card, borderColor: c.border }]} testID="account-menu-list">
                {([
                  ['trips', t('myTrips'), Clock3, 'menu-trips'],
                  ['pass', t('campusPass'), Ticket, 'campus-pass-open'],
                  ['rewards', t('rewardsBenefits'), Award, 'rewards-open'],
                ] as const).map(([key, label, Icon, id]) => (
                  <Pressable key={key} accessibilityRole="menuitem" testID={id} onPress={() => openScreen(key)} style={({ pressed }) => [styles.menuItem, { backgroundColor: pressed || screen === key ? c.purpleSoft : 'transparent' }]}>
                    <Icon size={17} color={c.purple} />
                    <Text style={[styles.menuText, { color: c.slate, textAlign: align }]}>{label}</Text>
                  </Pressable>
                ))}
                <Pressable accessibilityRole="menuitem" testID="language-toggle" onPress={() => { tapFeedback(); setAccountOpen(false); setLanguage(ar ? 'en' : 'ar'); }} style={({ pressed }) => [styles.menuItem, { backgroundColor: pressed ? c.purpleSoft : 'transparent' }]}>
                  <Languages size={17} color={c.magenta} />
                  <Text style={[styles.menuText, { color: c.slate, textAlign: align }]}>{t('language')}</Text>
                  <Text style={[styles.chipText, { color: c.magenta }]}>{t('languageValue')}</Text>
                </Pressable>
              </View>
            ) : null}
          </View>

          {/* Rider strip */}
          <View style={[styles.strip, { backgroundColor: c.card, borderColor: c.border }]}>
            <View style={[styles.avatar, { backgroundColor: c.purpleSoft }]}><Text style={[styles.avatarText, { color: c.purple }]}>{ar ? 'أ' : 'A'}</Text></View>
            <View style={styles.flex}>
              <Text numberOfLines={1} style={[styles.riderName, { color: c.slate, textAlign: align }]}>{t('rider')}</Text>
              {model.passActive ? (
                <View style={[styles.badge, { backgroundColor: c.purple }]} testID="membership-badge">
                  <ShieldCheck size={11} color={c.white} />
                  <Text style={styles.badgeText}>{t('campusPass')} · {state.passType === 'monthly' ? t('monthly') : t('weekly')}</Text>
                </View>
              ) : <Text style={[styles.muted, { color: c.mutedForeground, textAlign: align }]}>{ar ? 'طالب · الحرم الجامعي' : 'Student rider · campus'}</Text>}
            </View>
            <View style={[styles.wallet, { backgroundColor: c.secondary }]}>
              <Wallet size={15} color={c.purple} />
              <View>
                <Text style={[styles.walletLabel, { color: c.mutedForeground }]}>{t('wallet')}</Text>
                <Num testID="wallet-balance" style={[styles.walletValue, { color: c.slate }]}>{jod(state.walletJod)}</Num>
              </View>
            </View>
          </View>

          {storageError ? (
            <View accessibilityRole="alert" style={[styles.banner, { backgroundColor: c.dangerSoft }]}>
              <Text style={[styles.muted, styles.flex, { color: c.danger, textAlign: align }]}>{storageError}</Text>
              <Pressable accessibilityRole="button" testID="retry-storage" onPress={retryStorage} style={[styles.retry, { borderColor: c.danger }]}>
                <Text style={[styles.chipText, { color: c.danger }]}>{t('retryStorage')}</Text>
              </Pressable>
            </View>
          ) : !hydrated ? (
            <View style={[styles.skeleton, { backgroundColor: c.secondary }]} accessibilityLabel={t('loading')} />
          ) : null}

          {screen !== 'main' ? (
            <View style={styles.gap} testID={`screen-${screen}`}>
              <Text accessibilityRole="header" style={[styles.screenTitle, { color: c.slate, textAlign: align }]}>
                {screen === 'trips' ? t('myTrips') : screen === 'pass' ? t('campusPass') : t('rewardsBenefits')}
              </Text>
              {screen === 'trips' ? <TripsPanel model={model} openPassport={openPassport} notify={notify} /> : null}
              {screen === 'pass' ? <PassContent notify={notify} /> : null}
              {screen === 'rewards' ? <RewardsContent notify={notify} /> : null}
              <Pressable accessibilityRole="button" testID="back-to-ride-bottom" onPress={() => setScreen('main')} style={[styles.backBig, { borderColor: c.purple }]}>
                <BackIcon size={16} color={c.purple} />
                <Text style={[styles.chipText, { color: c.purple }]}>{t('back')}</Text>
              </Pressable>
            </View>
          ) : (
          <>
          {/* Where to */}
          <View style={styles.whereWrap}>
            <View style={[styles.where, { backgroundColor: c.card, borderColor: menuOpen ? c.purple : c.border }]}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${t('whereTo')} ${placeName(state.originId)} ${t('to')} ${placeName(state.destinationId)}`}
                accessibilityState={{ expanded: menuOpen, disabled: model.busy }}
                testID="where-to"
                disabled={model.busy}
                onPress={() => { tapFeedback(); setMenuOpen(!menuOpen); }}
                style={styles.whereMain}
              >
                <View style={[styles.dot, { backgroundColor: c.success }]} />
                <Text numberOfLines={2} style={[styles.whereFrom, { color: c.slateSoft }]} testID="origin-name">{placeName(state.originId)}</Text>
                <Arrow size={14} color={c.mutedForeground} />
                <View style={[styles.dot, { backgroundColor: c.magenta }]} />
                <Text numberOfLines={2} style={[styles.whereTo, { color: c.slate }]} testID="destination-name">{placeName(state.destinationId)}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={t('swap')} testID="swap-directions" disabled={model.busy} hitSlop={6} onPress={swap} style={[styles.swap, { backgroundColor: c.purpleSoft, opacity: model.busy ? 0.4 : 1 }]}>
                <ArrowUpDown size={17} color={c.purple} />
              </Pressable>
            </View>
            {menuOpen ? (
              <View style={[styles.menu, { backgroundColor: c.card, borderColor: c.border }]} testID="destination-menu">
                <Text style={[styles.menuLabel, { color: c.mutedForeground, textAlign: align }]}>{t('destinations')}</Text>
                {DESTINATION_CHOICES.map((id) => (
                  <Pressable key={id} accessibilityRole="menuitem" testID={`destination-${id.toLowerCase()}`} onPress={() => chooseDestination(id)} style={({ pressed }) => [styles.menuItem, { backgroundColor: pressed || id === state.destinationId ? c.purpleSoft : 'transparent' }]}>
                    <MapPin size={16} color={id === state.destinationId ? c.purple : c.slateSoft} />
                    <Text style={[styles.menuText, { color: c.slate, textAlign: align }]}>{placeName(id)}</Text>
                  </Pressable>
                ))}
                <View style={[styles.divider, { backgroundColor: c.border }]} />
                {(['pickup', 'destination'] as const).map((m) => (
                  <Pressable key={m} accessibilityRole="menuitem" testID={`map-select-${m}`} onPress={() => { setMenuOpen(false); setPickMode(m); }} style={({ pressed }) => [styles.menuItem, { backgroundColor: pressed ? c.purpleSoft : 'transparent' }]}>
                    <MapIcon size={16} color={c.purple} />
                    <Text style={[styles.menuText, { color: c.purple, textAlign: align }]}>{m === 'pickup' ? t('pickOnMapPickup') : t('pickOnMapDest')}</Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
          </View>

          <View style={styles.distRow} accessibilityLiveRegion="polite">
            {model.calculatingRoute ? (
              <Text testID="route-calculating" style={[styles.distLabel, { color: c.mutedForeground }]}>{t('calculatingRoute')}</Text>
            ) : model.route.available ? (
              <>
                <Text style={[styles.distLabel, { color: c.slate }]}>{t('tripDistance')}: <Num testID="calculated-distance">{`${model.route.distanceKm.toFixed(2)} ${ar ? 'كم' : 'km'}`}</Num></Text>
                <Num testID="estimated-duration" style={[styles.distLabel, { color: c.mutedForeground }]}>{`${selectedOption?.displayMinutes ?? (model.route.distanceKm / 18 * 60).toFixed(1)} ${ar ? 'دقيقة' : 'min'}`}</Num>
              </>
            ) : <Text testID="route-unavailable" style={[styles.distLabel, { color: c.danger }]}>{t('routeUnavailable')}</Text>}
          </View>

          {model.route.profileNote === 'Legacy prepaid benchmark simulation' ? (
            <Text style={[styles.simNote, { color: c.mutedForeground }]}>{ar ? 'محاكاة مرجعية لحجز مدفوع سابقاً' : 'Legacy prepaid benchmark simulation'}</Text>
          ) : null}

          {pickMode ? (
            <View style={[styles.pickBanner, { backgroundColor: c.purple }]} accessibilityLiveRegion="polite">
              <Text style={[styles.pickText, styles.flex]}>{pickMode === 'pickup' ? t('tapStationPickup') : t('tapStationDest')}</Text>
              <Pressable accessibilityRole="button" testID="map-select-cancel" onPress={() => setPickMode(null)} hitSlop={8}>
                <Text style={[styles.pickText, { textDecorationLine: 'underline' }]}>{t('cancel')}</Text>
              </Pressable>
            </View>
          ) : null}

          <CampusMap
            geometry={model.route.geometry}
            walkingGeometry={model.route.walkingGeometry}
            originId={state.originId}
            destinationId={state.destinationId}
            scooters={model.mapScooters}
            pickMode={pickMode}
            arabic={ar}
            disabled={model.busy}
            labels={{ setPickup: t('setPickup'), setDest: t('setDest'), tilesOffline: t('tilesOffline'), demoPath: t('demoPath'), stations: t('stations'), close: t('close') }}
            onScooterPress={openPassport}
            onPickStation={pickStation}
          />

          {/* Tabs */}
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

          {ride.status === 'feedback' ? (
            <View style={[styles.banner, { backgroundColor: c.successSoft }]}>
              <Text style={[styles.muted, styles.flex, { color: c.success, textAlign: align }]}>{ride.feedback === 'broken' ? t('savedBroken') : t('savedSmooth')}</Text>
              <Pressable accessibilityRole="button" testID="dismiss-ride-feedback" onPress={resetRide} style={[styles.retry, { borderColor: c.success }]}>
                <Text style={[styles.chipText, { color: c.success }]}>{t('done')}</Text>
              </Pressable>
            </View>
          ) : null}

          {ride.status === 'active' ? (
            <ActiveRideCard model={model} notify={notify} openPassport={openPassport} />
          ) : state.mode === 'route' ? (
            <RoutePanel model={model} notify={notify} openPassport={openPassport} reducedMotion={reducedMotion} />
          ) : (
            <InstantCard model={model} notify={notify} openPassport={openPassport} />
          )}

          </>
          )}

          <Pressable accessibilityRole="button" testID="open-info" onPress={() => setSheet('info')} style={styles.footer}>
            <Info size={13} color={c.mutedForeground} />
            <Text style={[styles.footerText, { color: c.mutedForeground }]}>{t('footer')}</Text>
          </Pressable>
        </View>
      </ScrollView>

      {notice ? (
        <Animated.View
          pointerEvents="none"
          accessibilityLiveRegion="polite"
          style={[styles.toast, { top: topPad + 6, backgroundColor: c.slate, opacity: toast, transform: [{ translateY: toast.interpolate({ inputRange: [0, 1], outputRange: [reducedMotion ? 0 : -10, 0] }) }] }]}
        >
          <Text style={styles.toastText}>{notice}</Text>
        </Animated.View>
      ) : null}

      <RiderSheet kind={sheet} passportId={passportId} onClose={() => setSheet(null)} notify={notify} reducedMotion={reducedMotion} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { flexGrow: 1, maxWidth: 520, width: '100%', alignSelf: 'center' },
  gap: { gap: 9 },
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 40, zIndex: 40 },
  accountMenu: { position: 'absolute', top: 46, width: 248, borderRadius: 18, borderWidth: 1, padding: 6, shadowColor: '#0F172A', shadowOpacity: 0.14, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 10 },
  screenTitle: { fontSize: 24, fontWeight: '800', letterSpacing: -0.5 },
  backBig: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 46, borderRadius: 16, borderWidth: 1.5 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 36, paddingHorizontal: 11, borderRadius: 18, borderWidth: 1 },
  iconChip: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  chipText: { fontSize: 13, fontWeight: '700' },
  strip: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 20, borderWidth: 1, padding: 9 },
  avatar: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 16, fontWeight: '800' },
  riderName: { fontSize: 14.5, fontWeight: '700' },
  muted: { fontSize: 12.5, lineHeight: 17 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, marginTop: 2 },
  badgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  wallet: { flexDirection: 'row', alignItems: 'center', gap: 7, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 6 },
  walletLabel: { fontSize: 10.5, fontWeight: '600' },
  walletValue: { fontSize: 15, fontWeight: '800' },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, padding: 10 },
  retry: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 10, minHeight: 34, justifyContent: 'center' },
  skeleton: { height: 12, borderRadius: 6, width: '60%' },
  whereWrap: { zIndex: 20 },
  where: { flexDirection: 'row', alignItems: 'center', borderRadius: 18, borderWidth: 1.5, paddingLeft: 12, paddingRight: 6, minHeight: 50, gap: 8 },
  whereMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 48 },
  whereFrom: { fontSize: 13.5, fontWeight: '600', flexShrink: 1 },
  whereTo: { fontSize: 15, fontWeight: '800', flexShrink: 1 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  swap: { width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  menu: { position: 'absolute', top: 56, left: 0, right: 0, borderRadius: 18, borderWidth: 1, padding: 6, shadowColor: '#0F172A', shadowOpacity: 0.14, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 8 },
  menuLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 0.5, paddingHorizontal: 10, paddingVertical: 4 },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, paddingHorizontal: 10, borderRadius: 12 },
  menuText: { fontSize: 14.5, fontWeight: '600', flex: 1 },
  divider: { height: 1, marginVertical: 4, marginHorizontal: 8 },
  distRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  distLabel: { fontSize: 12, fontWeight: '600' },
  distSeg: { flex: 1, flexDirection: 'row', borderRadius: 12, padding: 3 },
  distBtn: { flex: 1, minHeight: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  distText: { fontSize: 12, fontWeight: '700' },
  simNote: { fontSize: 11.5, fontWeight: '700', marginTop: -4 },
  pickBanner: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 9 },
  pickText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  tabs: { flexDirection: 'row', borderRadius: 16, borderWidth: 1, padding: 4, gap: 4 },
  tab: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 38, borderRadius: 12 },
  tabText: { fontSize: 13.5, fontWeight: '700' },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, minHeight: 32 },
  footerText: { fontSize: 11.5, fontWeight: '600' },
  toast: { position: 'absolute', alignSelf: 'center', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, maxWidth: '88%' },
  toastText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '600', textAlign: 'center' },
});
