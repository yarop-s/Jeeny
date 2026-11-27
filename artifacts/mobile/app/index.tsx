import React, { useEffect, useMemo, useState } from 'react';
import {
  AccessibilityInfo,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import {
  ArrowLeftRight,
  ArrowRight,
  Award,
  BatteryCharging,
  Bike,
  Check,
  ChevronRight,
  CircleHelp,
  Clock3,
  CloudRain,
  Compass,
  CreditCard,
  Footprints,
  Gift,
  MapPin,
  Route as RouteIcon,
  ShieldCheck,
  Sparkles,
  Star,
  Sun,
  Ticket,
  Wallet,
  X,
  Zap,
} from 'lucide-react-native';
import { CampusMap } from '@/components/CampusMap';
import { JeenyLogo } from '@/components/JeenyLogo';
import { ROUTES, SCOOTERS, assessScooter, calculateWalkMeters } from '@/src/engine/physics';
import type { RouteId } from '@/src/engine/physics';
import { useColors } from '@/hooks/useColors';
import { hasActivePass, plannedRoute, quotedFare, useRider } from '@/src/state/RiderContext';
import type { CompletedTrip, RideFeedback } from '@/src/state/RiderContext';
import type { TerrainIncident } from '@/src/services/terrainfitRepository';

type OpenSheet = 'passport' | 'pass' | 'rewards' | null;

const translations = {
  en: {
    campusPass: 'Campus Pass',
    rewards: 'Rewards & Benefits',
    wallet: 'WALLET',
    offPeak: 'OFF-PEAK ACTIVE',
    routeMap: 'CAMPUS ROUTE',
    routeTitle: 'ASU Gate to Shafa Badran',
    chooseScooter: 'Choose a safe ride',
    ready: 'BEST-FIT SCOOTER READY',
    readyCopy: 'This scooter can finish your route.',
    noRide: 'No safe scooter is available right now.',
    carBackup: 'Jeeny Car backup · Simulated — no real car booked',
    request: 'Request scooter',
    evaluating: 'Checking route and scooter…',
    assigned: 'Scooter assigned',
    checksPassed: 'Route and vehicle checks passed',
    climb: 'CLIMB',
    startRide: 'Start assigned ride',
    route: 'Route',
    instant: 'Instant',
    trips: 'My Trips',
    routeA: 'Route A',
    routeB: 'Route B',
    modeled: 'Modeled comparison profile',
    now: 'Now',
    lecture: 'Before 11:00 lecture',
    smartWalk: 'Smart Walk & Save',
    reserve: 'Reserve for 10:50 AM',
    cancel: 'Cancel booking',
    startPrepaid: 'Start prepaid ride',
    activeRide: 'Ride in progress',
    reportHill: 'Report hidden steep hill',
    pendingReview: 'Pending review',
    operatorConfirm: 'Confirm operator review',
    recovery: 'Use modeled gentler detour',
    completeSegment: 'Continue route',
    smooth: 'Smooth',
    weak: 'Weak on hill',
    broken: 'Broken / flat tire',
    pass: 'Campus Pass',
    weekly: 'Weekly · 1.25 JOD',
    monthly: 'Monthly · 2.45 JOD',
    buyPass: 'Activate pass',
    activePass: 'Campus Pass saves 40% off-peak',
    points: 'REWARD POINTS',
    quiz: 'Same 1.2 km… different climb?',
    rightAnswer: 'Different climb',
    same: 'Same climb',
    quizEarned: 'Correct · +10 points',
    noTrips: 'Your completed rides will appear here.',
    upcoming: 'UPCOMING',
    completed: 'COMPLETED',
    dry: 'Dry',
    wet: 'Wet',
    passport: 'Digital scooter passport',
    capability: 'Route capability',
    reserveGate: '20% energy reserve',
    thermal: 'Thermal + brakes',
    thermalOk: 'Verified',
    batteryHealth: 'BATTERY HEALTH',
    history: 'Trip & maintenance history',
    noHistory: 'No maintenance history recorded.',
    simulation: 'Slide-calibrated simulation with cached route assumptions; no live terrain or vehicle certification.',
    swap: 'Swap trip direction',
    location: 'ASU Gate',
    destination: 'Shafa Badran',
    rateRide: 'Finish ride · How did it feel?',
    done: 'Done',
    refund: 'Refund returned to wallet',
    balanceLow: 'Not enough wallet balance.',
    alreadyBooked: 'You already have an upcoming reservation.',
    scheduleSaved: 'Reservation paid and saved.',
    walkBypass: 'Walk',
    discount: '30% fare discount',
    rush: 'Rush hour',
    peak: 'Off-peak',
    gates: '5 SAFETY GATES',
    arrival: 'ARRIVAL',
    fare: 'FARE',
    battery: 'BATTERY',
    rainRoute: 'Wet grip limit shown',
    recoveryLabel: 'MODELED DETOUR',
    reported: 'Incident submitted · Pending review',
    rewardClaim: 'Claim +10 Zone A points',
    parkingClaim: 'Claim +5 parking points',
    quizAlready: 'Quiz reward already claimed',
    smoothFinish: 'Ride saved. +10 uphill points added.',
    brokenFinish: 'Scooter grounded and removed from the map.',
    rejected: 'That unit could not be assigned safely. You can try again or choose a different route.',
    rejectedReport: 'Report reviewed · no credit was approved',
    localOnly: 'Wallet and trip history are saved on this device only.',
    parkingReview: 'Check approved parking',
    parkingPending: 'Awaiting parking approval',
    parkingApproved: 'Parking approved',
    maintenanceCheck: 'Run simulated maintenance check',
    maintenanceRequired: 'Service check required before this unit returns.',
    batteryStart: 'START',
    batteryEnd: 'END',
    zoneReward: 'Zone A service request · +10 pts',
    demoOnly: 'Demo wallet · simulated payments, bookings, reports and rewards',
  },
  ar: {
    campusPass: 'بطاقة الجامعة',
    rewards: 'المكافآت والمزايا',
    wallet: 'المحفظة',
    offPeak: 'خصم خارج الذروة',
    routeMap: 'مسار الحرم',
    routeTitle: 'بوابة ASU إلى شفا بدران',
    chooseScooter: 'اختر سكوتر آمن',
    ready: 'السكوتر الأنسب جاهز',
    readyCopy: 'يمكن لهذا السكوتر إكمال مسارك.',
    noRide: 'لا يتوفر سكوتر آمن الآن.',
    carBackup: 'سيارة جيني احتياطية · محاكاة فقط، لم يتم الحجز',
    request: 'اطلب سكوتر',
    evaluating: 'جارٍ فحص المسار والسكوتر…',
    assigned: 'تم تخصيص سكوتر',
    checksPassed: 'اجتاز المسار والسكوتر الفحوصات',
    climb: 'الصعود',
    startRide: 'ابدأ الرحلة المخصصة',
    route: 'وجهة',
    instant: 'سريع',
    trips: 'رحلاتي',
    routeA: 'المسار A',
    routeB: 'المسار B',
    modeled: 'مسار مقارنة افتراضي',
    now: 'الآن',
    lecture: 'قبل محاضرة 11:00',
    smartWalk: 'امشِ ووفر',
    reserve: 'احجز 10:50 صباحاً',
    cancel: 'إلغاء الحجز',
    startPrepaid: 'ابدأ الرحلة المدفوعة',
    activeRide: 'الرحلة جارية',
    reportHill: 'أبلغ عن منحدر مخفي',
    pendingReview: 'قيد المراجعة',
    operatorConfirm: 'تأكيد مراجعة المشغّل',
    recovery: 'استخدم تحويلاً ألطف افتراضياً',
    completeSegment: 'تابع المسار',
    smooth: 'سلسة',
    weak: 'ضعيفة على المنحدر',
    broken: 'عطل / إطار مثقوب',
    pass: 'بطاقة الجامعة',
    weekly: 'أسبوعية · 1.25 دينار',
    monthly: 'شهرية · 2.45 دينار',
    buyPass: 'فعّل البطاقة',
    activePass: 'بطاقة الجامعة توفر 40٪ خارج الذروة',
    points: 'نقاط المكافآت',
    quiz: 'المسافة 1.2 كم… هل يختلف المنحدر؟',
    rightAnswer: 'منحدر مختلف',
    same: 'المنحدر نفسه',
    quizEarned: 'إجابة صحيحة · +10 نقاط',
    noTrips: 'ستظهر رحلاتك المكتملة هنا.',
    upcoming: 'القادمة',
    completed: 'المكتملة',
    dry: 'جاف',
    wet: 'مبلل',
    passport: 'جواز السكوتر الرقمي',
    capability: 'ملاءمة المسار',
    reserveGate: 'احتياطي طاقة 20٪',
    thermal: 'الحرارة والفرامل',
    thermalOk: 'تم التحقق',
    batteryHealth: 'صحة البطارية',
    history: 'سجل الرحلات والصيانة',
    noHistory: 'لا يوجد سجل صيانة.',
    simulation: 'محاكاة معايرة للشرائح بافتراضات مسار محفوظة؛ لا يوجد قياس مباشر للتضاريس أو اعتماد للمركبة.',
    swap: 'بدّل اتجاه الرحلة',
    location: 'بوابة ASU',
    destination: 'شفا بدران',
    rateRide: 'إنهاء الرحلة · كيف كانت؟',
    done: 'تم',
    refund: 'تمت إعادة المبلغ إلى المحفظة',
    balanceLow: 'رصيد المحفظة غير كافٍ.',
    alreadyBooked: 'لديك حجز قادم بالفعل.',
    scheduleSaved: 'تم دفع الحجز وحفظه.',
    walkBypass: 'امشِ',
    discount: 'خصم 30٪',
    rush: 'وقت الذروة',
    peak: 'خارج الذروة',
    gates: 'بوابات السلامة الخمس',
    arrival: 'عند الوصول',
    fare: 'الأجرة',
    battery: 'البطارية',
    rainRoute: 'حد التماسك في المطر',
    recoveryLabel: 'تحويل افتراضي',
    reported: 'تم إرسال البلاغ · قيد المراجعة',
    rewardClaim: 'احصل على +10 نقاط للمنطقة A',
    parkingClaim: 'احصل على +5 نقاط للموقف',
    quizAlready: 'تم استلام مكافأة السؤال',
    smoothFinish: 'حُفظت الرحلة وأضيفت 10 نقاط للمرتفعات.',
    brokenFinish: 'تم إيقاف السكوتر وإزالته من الخريطة.',
    rejected: 'تعذر تخصيص هذه الوحدة بأمان. حاول مجدداً أو اختر مساراً آخر.',
    rejectedReport: 'تمت مراجعة البلاغ · لم تتم الموافقة على رصيد',
    localOnly: 'تُحفظ المحفظة وسجل الرحلات على هذا الجهاز فقط.',
    parkingReview: 'تحقق من اعتماد الموقف',
    parkingPending: 'بانتظار اعتماد الموقف',
    parkingApproved: 'تم اعتماد الموقف',
    maintenanceCheck: 'إجراء فحص صيانة تجريبي',
    maintenanceRequired: 'يلزم فحص صيانة قبل إعادة الوحدة.',
    batteryStart: 'البداية',
    batteryEnd: 'النهاية',
    zoneReward: 'طلب خدمة للمنطقة A · +10 نقاط',
    demoOnly: 'محفظة تجريبية · مدفوعات وحجوزات وبلاغات ومكافآت محاكاة',
  },
} as const;

function formatNumber(value: number, digits = 0) {
  return value.toFixed(digits);
}

export default function TerrainFitHome() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const {
    state,
    hydrated,
    storageError,
    retryStorage,
    setLanguage,
    setRoute,
    setMode,
    setRushHour,
    setWalkAndSave,
    setReverseDirection,
    requestRide,
    startAssignedRide,
    advanceRide,
    reportHill,
    activateRecovery,
    finishRide,
    reserveRoute,
    cancelBooking,
    startBooking,
    buyPass,
    claimDeficitReward,
    claimParkingReward,
    confirmParking,
    runMaintenanceCheck,
    answerQuiz,
    resetRide,
  } = useRider();
  const [sheet, setSheet] = useState<OpenSheet>(null);
  const [passportId, setPassportId] = useState<'A' | 'B'>('B');
  const [notice, setNotice] = useState('');
  const [lectureMode, setLectureMode] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReducedMotion);
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', setReducedMotion);
    return () => listener.remove();
  }, []);
  const isArabic = state.language === 'ar';
  const reverseDirection = state.reverseDirection;
  const copy = translations[state.language];
  const directionRow = 'row' as const;
  const alignText = isArabic ? 'right' : 'left';
  const route = plannedRoute(state);
  const baseRoute = ROUTES[state.routeId];
  const passIsActive = hasActivePass(state);
  const reservedScooterIds = state.bookings
    .filter((booking) => booking.status === 'booked')
    .map((booking) => booking.reservedScooterId);
  const activeScooters = useMemo(
    () => SCOOTERS.filter((scooter) =>
      !state.brokenScooterIds.includes(scooter.id) &&
      !reservedScooterIds.includes(scooter.id),
    ),
    [state.brokenScooterIds, state.bookings],
  );
  const assessments = useMemo(
    () =>
      activeScooters.map((scooter) =>
        assessScooter(scooter, route, state.riderWeightKg, state.weather),
      ),
    [activeScooters, route, state.riderWeightKg, state.weather],
  );
  const eligible = assessments
    .filter((assessment) => assessment.eligible)
    .sort((first, second) => second.scooter.motorW - first.scooter.motorW);
  const selectedScooter = eligible[0] ?? null;
  const fare = ['requested', 'evaluating', 'assigned'].includes(state.ride.status)
    ? state.ride.fareJod
    : quotedFare(state);
  const activeBooking = state.bookings.find((booking) => booking.status === 'booked');
  const currentRide = state.ride;
  const currentRideIncident = state.incidents.find((incident) => incident.id === currentRide.incidentId);
  const currentRideTrip = currentRide.completedRideId;
  const finishedTrip = state.trips.find((trip) => trip.id === currentRideTrip);
  const completionMessage = currentRide.feedback === 'broken' ? copy.brokenFinish :
    finishedTrip?.uphillPoints ? copy.smoothFinish : (isArabic ? 'حُفظت الرحلة بنجاح.' : 'Ride saved successfully.');
  const walkMeters = calculateWalkMeters(baseRoute, state.weather === 'wet' ? 5 : 6);
  const busy = ['requested', 'evaluating', 'assigned', 'active'].includes(currentRide.status);
  const canTransact = hydrated && !storageError;
  const bookingScooter = activeBooking
    ? SCOOTERS.find((scooter) =>
        scooter.id === activeBooking.reservedScooterId &&
        !state.brokenScooterIds.includes(scooter.id) &&
        assessScooter(
          scooter,
          plannedRoute(state, activeBooking.routeId, activeBooking.walkAndSave, activeBooking.reverseDirection),
          state.riderWeightKg,
          state.weather,
        ).eligible,
      )
    : null;
  const rideScooter = currentRide.scooterId
    ? SCOOTERS.find((scooter) => scooter.id === currentRide.scooterId)
    : null;
  const recoveryAvailable = Boolean(
    currentRide.status === 'active' &&
    currentRide.routeId === 'A' &&
    rideScooter &&
    assessScooter(
      rideScooter,
      plannedRoute(state, 'B', currentRide.walkAndSave, currentRide.reverseDirection),
      state.riderWeightKg,
      state.weather,
    ).eligible,
  );
  const topInset = Platform.OS === 'web' ? Math.max(insets.top, 67) : insets.top;
  const bottomInset = Platform.OS === 'web' ? 34 : 0;

  const showNotice = (message: string) => {
    setNotice(message);
    setTimeout(() => setNotice(''), 2600);
  };

  const openPassport = (id: 'A' | 'B') => {
    setPassportId(id);
    setSheet('passport');
  };

  const createReservation = async () => {
    const created = await reserveRoute(state.routeId, fare);
    if (created) showNotice(copy.scheduleSaved);
    else
      showNotice(
        !selectedScooter ? copy.noRide : state.walletJod < fare ? copy.balanceLow : copy.alreadyBooked,
      );
  };

  const openFeedback = (feedback: RideFeedback) => {
    finishRide(feedback);
  };

  const handleMapEndpoint = (endpoint: 'start' | 'end') => {
    setReverseDirection(endpoint === 'end');
  };

  const activateCampusPass = async (passType: 'weekly' | 'monthly') => {
    const purchased = await buyPass(passType);
    if (purchased) {
      showNotice(isArabic
        ? `تم تفعيل البطاقة ${passType === 'weekly' ? 'الأسبوعية' : 'الشهرية'}`
        : `${passType === 'weekly' ? 'Weekly' : 'Monthly'} pass activated`);
    } else if (state.walletJod < (passType === 'weekly' ? 1.25 : 2.45)) {
      showNotice(copy.balanceLow);
    }
  };

  const shellBackground = { backgroundColor: colors.deepPurple };
  const webHeaderInset = Platform.OS === 'web' ? { paddingTop: topInset } : null;
  const layoutDirection = Platform.OS === 'web'
    ? undefined
    : { direction: isArabic ? 'rtl' as const : 'ltr' as const };
  const webDirection = Platform.OS === 'web' ? { dir: isArabic ? 'rtl' : 'ltr' } : {};

  return (
    <SafeAreaView
      edges={['top', 'bottom', 'left', 'right']}
      style={[styles.safeArea, shellBackground]}
    >
      <StatusBar barStyle="light-content" />
      <View {...webDirection} style={[styles.page, layoutDirection, { paddingBottom: bottomInset }]}>
        <View style={[styles.header, webHeaderInset, { flexDirection: directionRow }]}>
          <View style={[styles.brandGroup, { flexDirection: directionRow }]}>
            <View>
              <JeenyLogo />
              <Text style={styles.brandSub}>TERRAINFIT</Text>
            </View>
          </View>
          <View style={[styles.headerActions, { flexDirection: directionRow }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={isArabic ? 'English' : 'العربية'}
              testID="language-toggle"
              style={[styles.languagePill, { borderColor: colors.borderPurple }]}
              onPress={() => setLanguage(isArabic ? 'en' : 'ar')}
            >
              <Text style={styles.languageLabel}>{isArabic ? 'EN' : 'عربي'}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              testID="campus-pass-open"
              style={[styles.headerIconButton, { backgroundColor: colors.surfacePurple }]}
              onPress={() => setSheet('pass')}
            >
              <Ticket size={16} color={colors.lime} />
              <Text style={styles.headerActionLabel}>{copy.campusPass}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              testID="rewards-open"
              style={[styles.headerIconButton, { backgroundColor: colors.surfacePurple }]}
              onPress={() => setSheet('rewards')}
            >
              <Gift size={16} color={colors.lavender} />
              <Text style={styles.headerActionLabel}>{copy.rewards}</Text>
            </Pressable>
          </View>
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {storageError ? (
            <View style={styles.errorBanner}>
              <Text accessibilityRole="alert" style={styles.errorText}>{storageError}</Text>
              <Pressable accessibilityRole="button" testID="retry-storage" onPress={retryStorage} style={styles.errorRetry}>
                <Text style={styles.errorText}>{isArabic ? 'أعد محاولة التخزين المحلي' : 'Retry local storage'}</Text>
              </Pressable>
            </View>
          ) : !hydrated ? (
            <Text accessibilityLiveRegion="polite" style={styles.bodyMuted}>{isArabic ? 'جارٍ تحميل محفظتك المحفوظة…' : 'Loading your saved wallet…'}</Text>
          ) : null}
          <View style={[styles.riderStrip, { flexDirection: directionRow, backgroundColor: colors.surfacePurple, borderColor: colors.borderPurple }]}>
            <View style={[styles.riderIdentity, { flexDirection: directionRow }]}>
              <View style={[styles.avatar, { backgroundColor: colors.lavender }]}>
                <Text style={[styles.avatarInitial, { color: colors.deepPurple }]}>A</Text>
              </View>
              <View style={styles.flexOne}>
                <View style={[styles.riderNameRow, { flexDirection: directionRow }]}>
                  <Text style={[styles.riderName, { textAlign: alignText }]}>
                    {isArabic ? 'أحمد · الحارس ٣' : 'Ahmad · Tier 3 Guardian'}
                  </Text>
                  <Star size={11} color={colors.lime} fill={colors.lime} />
                </View>
                <Text style={[styles.riderStatus, { textAlign: alignText }]}>
                  <ShieldCheck size={11} color={colors.lime} />{' '}
                  {passIsActive ? copy.activePass : copy.offPeak}
                </Text>
              </View>
            </View>
            <View style={[styles.wallet, { flexDirection: directionRow }]}>
              <Wallet size={15} color={colors.lime} />
              <View>
                <Text style={[styles.walletCaption, { textAlign: alignText }]}>{copy.wallet}</Text>
                <Text style={styles.walletValue} testID="wallet-balance">
                  <Text style={styles.numeric}>{state.walletJod.toFixed(2)} JOD</Text>
                </Text>
              </View>
            </View>
          </View>

          <View style={[styles.sectionHeading, { flexDirection: directionRow }]}>
            <View style={styles.flexOne}>
              <Text style={[styles.eyebrow, { textAlign: alignText }]}>{copy.routeMap}</Text>
              <Text style={[styles.pageTitle, { textAlign: alignText }]}>{copy.routeTitle}</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={copy.swap}
              testID="swap-directions"
              style={[styles.swapButton, { borderColor: colors.borderPurple }]}
              onPress={() => setReverseDirection(!reverseDirection)}
              disabled={busy}
            >
              <ArrowLeftRight size={17} color={colors.lavender} />
            </Pressable>
          </View>

          <View style={[styles.routeEndpoints, { flexDirection: directionRow }]}>
            <View style={[styles.endpoint, { flexDirection: directionRow }]}>
              <MapPin size={15} color={colors.lime} />
              <Text style={styles.endpointText}>
                {reverseDirection ? copy.destination : copy.location}
              </Text>
            </View>
            <ArrowRight size={15} color={colors.mutedForeground} />
            <View style={[styles.endpoint, { flexDirection: directionRow }]}>
              <MapPin size={15} color={colors.magenta} />
              <Text style={styles.endpointText}>
                {reverseDirection ? copy.location : copy.destination}
              </Text>
            </View>
          </View>

          <View style={[styles.mapCard, { backgroundColor: colors.surfacePurple, borderColor: colors.borderPurple }]}>
            <CampusMap
              onScooterPress={openPassport}
              onEndpointPress={handleMapEndpoint}
              brokenScooterIds={state.brokenScooterIds}
              reservedScooterIds={reservedScooterIds}
              wet={state.weather === 'wet' && !state.walkAndSave}
              recovered={state.ride.recovered && state.ride.status === 'active'}
              routeId={state.routeId}
              reverse={reverseDirection}
              arabic={isArabic}
            />
            <View style={[styles.mapLegend, { flexDirection: directionRow }]}>
              <Legend color={colors.lime} text={isArabic ? 'مسار آمن' : 'Safe route'} />
              <Legend color={colors.warning} text={isArabic ? 'خطر' : 'Hazard'} />
              <Legend color={colors.cyan} text={copy.recoveryLabel} />
              {state.weather === 'wet' ? (
                <View style={styles.legendItem}>
                  <CloudRain size={12} color={colors.warning} />
                  <Text style={styles.legendText}>{copy.rainRoute}</Text>
                </View>
              ) : null}
            </View>
            <Text style={[styles.coordinates, NUMERIC_STYLE]}>
              32.0435° N, 35.9012° E · {isArabic ? 'خريطة تخطيط محلية' : 'Bundled route sketch'}
            </Text>
          </View>

          <View style={[styles.bottomSwitcher, { flexDirection: directionRow, backgroundColor: colors.surfacePurple, borderColor: colors.borderPurple }]}>
            <ModeButton active={state.mode === 'instant'} label={copy.instant} icon={<Zap size={17} />} onPress={() => setMode('instant')} colors={colors} testID="mode-instant" />
            <ModeButton active={state.mode === 'route'} label={copy.route} icon={<Compass size={17} />} onPress={() => setMode('route')} colors={colors} testID="mode-route" />
            <ModeButton active={state.mode === 'trips'} label={copy.trips} icon={<Clock3 size={17} />} onPress={() => setMode('trips')} colors={colors} testID="mode-trips" />
          </View>

          {currentRide.status === 'active' ? (
            <View style={[styles.activeRideCard, { backgroundColor: colors.surfacePurple, borderColor: colors.magenta }]}>
              <View style={[styles.sectionTitleRow, { flexDirection: directionRow }]}>
                <View style={[styles.iconBubble, { backgroundColor: colors.magenta }]}>
                  <Zap size={17} color={colors.white} />
                </View>
                <View style={styles.flexOne}>
                  <Text style={[styles.cardTitle, { textAlign: alignText }]}>{copy.activeRide}</Text>
                  <Text style={[styles.bodyMuted, { textAlign: alignText }]}>
                    {isArabic ? 'تفريغ البطارية مباشر ضمن المحاكاة' : 'Simulated live battery drain'}
                  </Text>
                </View>
                <Text style={[styles.segmentValue, NUMERIC_STYLE]}>{Math.max(0, ((currentRide.availableEnergyWh - currentRide.tripEnergyWh * currentRide.progress) / currentRide.usableEnergyWh) * 100).toFixed(0)}%</Text>
              </View>
              <View style={[styles.progressTrack, { backgroundColor: colors.borderPurple }]}>
                <View style={[styles.progressFill, { backgroundColor: colors.lime, width: `${Math.max(2, currentRide.progress * 100)}%` }]} />
              </View>
              <Text style={[styles.bodyMuted, NUMERIC_STYLE]}>
                {(currentRide.progress * ROUTES[currentRide.routeId].distanceKm).toFixed(2)} / {ROUTES[currentRide.routeId].distanceKm.toFixed(1)} km · {currentRide.recovered ? '18 → 10 km/h' : '18 km/h'} · {Math.round(currentRide.availableEnergyWh / currentRide.usableEnergyWh * 100)}% → {Math.max(0, (currentRide.availableEnergyWh - currentRide.tripEnergyWh * currentRide.progress) / currentRide.usableEnergyWh * 100).toFixed(0)}%
              </Text>
              <View style={[styles.rideActionRow, { flexDirection: directionRow }]}>
                <Pressable
                  accessibilityRole="button"
                  testID="report-hidden-hill"
                  style={[styles.secondaryAction, { borderColor: colors.borderPurple }]}
                  onPress={reportHill}
                  disabled={currentRide.incidentReported || currentRide.progress <= 0 || currentRide.progress >= 1}
                >
                  <Text style={styles.secondaryActionText}>
                    {currentRide.incidentReported ? copy.pendingReview : copy.reportHill}
                  </Text>
                </Pressable>
                {currentRide.segment < 3 ? (
                  <Pressable accessibilityRole="button" testID="advance-ride" style={[styles.primaryAction, styles.compactAction, { backgroundColor: colors.magenta }]} onPress={advanceRide}>
                    <Text style={styles.primaryActionText}>{copy.completeSegment}</Text>
                    <ChevronRight size={16} color={colors.white} />
                  </Pressable>
                ) : null}
              </View>
              {currentRide.incidentReported ? (
                <View style={[styles.incidentBox, { backgroundColor: colors.deepPurple }]}>
                  <Text style={[styles.bodyMuted, { textAlign: alignText }]}>
                    {currentRide.incidentApproved
                      ? (isArabic ? 'تم اعتماد البلاغ · +0.75 دينار' : 'Operator approved · +0.75 JOD')
                      : currentRideIncident?.status === 'rejected'
                        ? copy.rejectedReport
                        : copy.reported}
                  </Text>
                </View>
              ) : null}
              {recoveryAvailable ? (
                <Pressable
                  accessibilityRole="button"
                  testID="activate-route-recovery"
                  style={[styles.recoveryButton, { borderColor: colors.cyan }]}
                  onPress={() => {
                    activateRecovery();
                    showNotice(isArabic ? 'تم تفعيل التحويل الآمن على السكوتر نفسه.' : 'Safer modeled detour activated for the same scooter.');
                  }}
                >
                  <RouteIcon size={14} color={colors.cyan} />
                  <Text style={[styles.recoveryText, { color: colors.cyan }]}>{copy.recovery}</Text>
                </Pressable>
              ) : currentRide.recovered ? (
                <Text style={[styles.recoveryActive, { color: colors.cyan }]}>{copy.recoveryLabel} · {isArabic ? 'مسار افتراضي غير معتمد' : 'modeled, not certified'}</Text>
              ) : null}
              {currentRide.segment >= 3 && currentRide.progress >= 1 ? (
                <View style={styles.feedbackBlock}>
                  <Text style={[styles.bodyStrong, { textAlign: alignText }]}>{copy.rateRide}</Text>
                  <View style={[styles.feedbackRow, { flexDirection: directionRow }]}>
                    <FeedbackButton label={copy.smooth} color={colors.eligible} onPress={() => openFeedback('smooth')} testID="feedback-smooth" />
                    <FeedbackButton label={copy.weak} color={colors.warning} onPress={() => openFeedback('weak')} testID="feedback-weak" />
                    <FeedbackButton label={copy.broken} color={colors.excluded} onPress={() => openFeedback('broken')} testID="feedback-broken" />
                  </View>
                </View>
              ) : null}
            </View>
          ) : null}

          {currentRide.status === 'feedback' ? (
            <View style={[styles.feedbackDoneCard, { backgroundColor: colors.surfacePurple, borderColor: colors.borderPurple }]}>
              <View style={[styles.sectionTitleRow, { flexDirection: directionRow }]}>
                <View style={[styles.iconBubble, { backgroundColor: currentRide.feedback === 'broken' ? colors.warning : colors.eligible }]}>
                  <Check size={17} color={colors.white} />
                </View>
                <Text style={[styles.bodyStrong, styles.flexOne, { textAlign: alignText }]}>
                  {completionMessage}
                </Text>
              </View>
              <Pressable accessibilityRole="button" testID="dismiss-ride-feedback" style={[styles.secondaryAction, { borderColor: colors.borderPurple }]} onPress={() => { resetRide(); setMode('trips'); }}>
                <Text style={styles.secondaryActionText}>{copy.done} · {copy.trips}</Text>
              </Pressable>
            </View>
          ) : null}

          {state.mode === 'instant' && currentRide.status !== 'active' && currentRide.status !== 'feedback' ? (
            <View style={[styles.matchCard, { backgroundColor: colors.white }]}>
              <Text style={[styles.matchEyebrow, { color: colors.deepPurple, textAlign: alignText }]}>{isArabic ? 'إلى أين؟' : 'WHERE TO?'}</Text>
              <View style={[styles.sectionTitleRow, { flexDirection: directionRow }]}>
                <Text style={[styles.assignedName, { color: colors.deepPurple, flex: 1, textAlign: alignText }]}>
                  {reverseDirection ? copy.destination : copy.location} → {reverseDirection ? copy.location : copy.destination}
                </Text>
                <Pressable accessibilityRole="button" accessibilityLabel={copy.swap} hitSlop={12} testID="card-swap-directions" onPress={() => setReverseDirection(!reverseDirection)} disabled={busy}>
                  <ArrowLeftRight size={20} color={colors.magenta} />
                </Pressable>
              </View>
              <View style={[styles.sectionTitleRow, { flexDirection: directionRow, backgroundColor: selectedScooter ? colors.lime : colors.lavender, padding: 12, borderRadius: 15 }]}>
                <View style={[styles.iconBubble, { backgroundColor: selectedScooter ? colors.lime : colors.excluded }]}>
                  {selectedScooter ? <Sparkles size={17} color={colors.deepPurple} /> : <CircleHelp size={17} color={colors.white} />}
                </View>
                <View style={styles.flexOne}>
                  <Text style={[styles.matchEyebrow, { textAlign: alignText, color: colors.deepPurple }]}>{selectedScooter ? copy.ready : copy.noRide}</Text>
                  <Text style={[styles.matchHeadline, { textAlign: alignText, color: colors.deepPurple }]}>
                    {selectedScooter ? copy.readyCopy : (isArabic ? 'سلامتك أولاً، لا يوجد خيار آمن الآن.' : 'Safety comes first. No safe scooter is available right now.')}
                  </Text>
                </View>
              </View>

              {selectedScooter ? (
                <>
                  <View style={[styles.assignedUnit, { flexDirection: directionRow, backgroundColor: colors.lavender }]}>
                    <View style={[styles.scooterGlyph, { backgroundColor: colors.deepPurple }]}>
                      <Bike size={18} color={colors.lime} />
                    </View>
                    <View style={styles.flexOne}>
                      <Text style={[styles.assignedName, { textAlign: alignText, color: colors.deepPurple }]}>{selectedScooter.scooter.name} · {isArabic ? 'الوحدة' : 'Unit'} {selectedScooter.scooter.id}</Text>
                      <Text style={[styles.assignedMeta, { textAlign: alignText, color: colors.deepPurple }]}>
                        {route.distanceKm.toFixed(1)} km · {isArabic ? 'صعود تم التحقق منه' : 'verified climb'} +{route.elevationGainM} m · +{route.gradePct}%
                      </Text>
                    </View>
                    <Pressable accessibilityRole="button" accessibilityLabel={copy.passport} testID="passport-open-recommended" onPress={() => openPassport(selectedScooter.scooter.id)}>
                      <ChevronRight size={19} color={colors.deepPurple} />
                    </Pressable>
                  </View>
                  <View style={[styles.telemetryRow, { flexDirection: directionRow }]}>
                    <Telemetry label={copy.arrival} value={`${formatNumber(selectedScooter.arrivalPercent)}%`} color={colors.deepPurple} />
                    <Telemetry label={copy.fare} value={`${fare.toFixed(2)} JOD`} color={colors.deepPurple} />
                    <Telemetry label={copy.climb} value={`+${route.elevationGainM} m · +${route.gradePct}%`} color={colors.deepPurple} />
                  </View>
                  <View style={[styles.gateSummary, { flexDirection: directionRow }]}>
                    <ShieldCheck size={14} color={colors.eligible} />
                    <Text style={[styles.gateSummaryText, { color: colors.deepPurple }]}>{copy.checksPassed}</Text>
                  </View>
                </>
              ) : (
                <>
                  <View style={[styles.emptyExplain, { backgroundColor: '#FFF1F2' }]}>
                    {assessments.length === 0 ? <Text style={styles.explainText}>{isArabic ? 'تم إيقاف جميع الوحدات للصيانة.' : 'All units are grounded for maintenance.'}</Text> : null}
                    {assessments.length > 0 ? <Text style={[styles.explainText, { color: colors.deepPurple, textAlign: alignText }]}>
                      {isArabic ? 'لا تناسب الوحدات المتاحة هذا المسار الآن. جرّب المسار B أو المشي والتوفير.' : 'Available scooters do not fit this route right now. Try Route B or Walk & Save.'}
                    </Text> : null}
                  </View>
                  <Text style={[styles.carBackup, { textAlign: alignText }]}>{copy.carBackup}</Text>
                </>
              )}

              {currentRide.status === 'assigned' ? <Text style={[styles.assignedName, { color: colors.deepPurple, textAlign: alignText }]}>{copy.assigned} · {isArabic ? 'وصول تجريبي خلال دقيقتين' : 'Simulated pickup ETA · 2 min'}</Text> : null}
              {currentRide.status === 'evaluating' || currentRide.status === 'requested' ? (
                <View style={[styles.evaluatingButton, { backgroundColor: colors.surfacePurple }]}>
                  <Text style={styles.primaryActionText}>{currentRide.status === 'requested' ? (isArabic ? 'تم الطلب…' : 'Requested…') : copy.evaluating}</Text>
                </View>
              ) : currentRide.status === 'assigned' ? (
                <Pressable accessibilityRole="button" testID="start-assigned-ride" style={[styles.primaryAction, { backgroundColor: colors.magenta, opacity: selectedScooter && canTransact ? 1 : 0.4 }]} onPress={startAssignedRide} disabled={!selectedScooter || !canTransact}>
                  <Text style={styles.primaryActionText}>{copy.startRide}</Text>
                  <ArrowRight size={17} color={colors.white} />
                </Pressable>
              ) : selectedScooter ? (
                <Pressable accessibilityRole="button" testID="request-scooter" style={[styles.primaryAction, { backgroundColor: colors.magenta, opacity: canTransact ? 1 : 0.4 }]} onPress={() => state.walletJod < fare ? showNotice(copy.balanceLow) : requestRide(selectedScooter.scooter.id)} disabled={!canTransact}>
                  <Text style={styles.primaryActionText}>{copy.request}</Text>
                  <ArrowRight size={17} color={colors.white} />
                </Pressable>
              ) : (
                <Pressable accessibilityRole="button" testID="simulate-car-backup" style={[styles.primaryAction, { backgroundColor: colors.deepPurple }]} onPress={() => showNotice(copy.carBackup)}>
                  <Text style={styles.primaryActionText}>{isArabic ? 'محاكاة سيارة جيني' : 'Simulate Jeeny Car backup'}</Text>
                </Pressable>
              )}
            </View>
          ) : null}

          {state.mode === 'route' ? (
            <View style={[styles.darkCard, { backgroundColor: colors.surfacePurple, borderColor: colors.borderPurple }]}>
              <SectionHeader icon={<Compass size={17} color={colors.lime} />} title={copy.route} align={alignText} />
              <Text style={[styles.sheetSectionLabel, { textAlign: alignText }]}>
                {isArabic ? 'وجهتك الجامعية' : 'CAMPUS DESTINATION'}
              </Text>
              <View style={[styles.segmentedControl, { flexDirection: directionRow, backgroundColor: colors.deepPurple }]}>
                {[false, true].map((reverse) => (
                  <Pressable
                    key={String(reverse)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: reverseDirection === reverse }}
                    testID={reverse ? 'destination-asu' : 'destination-shafa'}
                    style={[styles.segmentButton, reverseDirection === reverse && { backgroundColor: colors.lavender }]}
                    disabled={busy}
                    onPress={() => setReverseDirection(reverse)}
                  >
                    <Text style={[styles.segmentLabel, { color: reverseDirection === reverse ? colors.deepPurple : colors.lavender }]}>
                      {reverse ? copy.location : copy.destination}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <View style={[styles.segmentedControl, { flexDirection: directionRow, backgroundColor: colors.deepPurple }]}>
                {(['A', 'B'] as RouteId[]).map((id) => (
                  <Pressable key={id} accessibilityRole="button" testID={`route-${id.toLowerCase()}`} style={[styles.segmentButton, state.routeId === id && { backgroundColor: colors.lime }]} onPress={() => setRoute(id)}>
                    <Text style={[styles.segmentLabel, { color: state.routeId === id ? colors.deepPurple : colors.lavender }]}>{id === 'A' ? copy.routeA : copy.routeB}</Text>
                  </Pressable>
                ))}
              </View>
              <View style={[styles.routeStats, { flexDirection: directionRow }]}>
                <Text style={styles.routeStatText}><Text style={styles.numeric}>{route.distanceKm.toFixed(1)} km</Text></Text>
                <Text style={styles.routeStatText}><Text style={styles.numeric}>+{route.elevationGainM} m</Text></Text>
                <Text style={styles.routeStatText}><Text style={styles.numeric}>~{route.gradePct}%</Text></Text>
              </View>
              {route.profileNote ? <Text style={[styles.profileNote, { textAlign: alignText }]}>{copy.modeled}</Text> : null}
              {selectedScooter ? (
                <View style={[styles.bestOffer, { backgroundColor: colors.lime, flexDirection: directionRow }]}>
                  <Bike size={18} color={colors.deepPurple} />
                  <Text style={[styles.bestOfferText, { flex: 1, textAlign: alignText }]}>
                    {isArabic ? 'أفضل خيار' : 'Best fit'} · {selectedScooter.scooter.name} · {copy.arrival} {Math.round(selectedScooter.arrivalPercent)}%
                  </Text>
                  <Text style={[styles.bestOfferFare, NUMERIC_STYLE]}>{fare.toFixed(2)} JOD</Text>
                </View>
              ) : <Text style={[styles.bodyMuted, { textAlign: alignText }]}>{copy.noRide}</Text>}
              {state.routeId === 'A' && !state.reverseDirection && !state.walkAndSave ? (
                <Text style={[styles.bodyMuted, { textAlign: alignText }]}>
                  {copy.zoneReward} · {isArabic ? 'طلب مشغّل تجريبي' : 'simulated operator request'}
                </Text>
              ) : null}
              <View style={[styles.lectureToggle, { flexDirection: directionRow }]}>
                <Pressable accessibilityRole="button" testID="schedule-now" style={[styles.scheduleChoice, !lectureMode && { backgroundColor: colors.deepPurple }]} onPress={() => setLectureMode(false)}>
                  <Sun size={14} color={!lectureMode ? colors.lime : colors.lavender} />
                  <Text style={styles.scheduleText}>{copy.now}</Text>
                </Pressable>
                <Pressable accessibilityRole="button" testID="schedule-lecture" style={[styles.scheduleChoice, lectureMode && { backgroundColor: colors.deepPurple }]} onPress={() => setLectureMode(true)}>
                  <Clock3 size={14} color={lectureMode ? colors.lime : colors.lavender} />
                  <Text style={styles.scheduleText}>{copy.lecture}</Text>
                </Pressable>
              </View>
              <Pressable accessibilityRole="button" testID="rush-toggle" style={[styles.rushToggle, { flexDirection: directionRow }]} onPress={() => setRushHour(!state.rushHour)}>
                <Text style={styles.rushLabel}>{state.rushHour ? copy.rush : copy.peak}</Text>
                <Text style={[styles.fareValue, NUMERIC_STYLE]}>{fare.toFixed(2)} JOD</Text>
                <Text style={styles.discountHint}>{passIsActive ? '−40%' : (state.rushHour ? '0%' : '—')}</Text>
              </Pressable>
              {walkMeters > 0 ? (
                <Pressable accessibilityRole="switch" accessibilityState={{ checked: state.walkAndSave }} testID="walk-save-toggle" onPress={() => setWalkAndSave(!state.walkAndSave)} style={[styles.walkBox, { flexDirection: directionRow, borderColor: colors.cyan, backgroundColor: state.walkAndSave ? colors.deepPurple : 'transparent' }]}>
                  <Footprints size={17} color={colors.cyan} />
                  <View style={styles.flexOne}>
                    <Text style={[styles.walkTitle, { textAlign: alignText }]}>{copy.smartWalk}</Text>
                    <Text style={[styles.walkCopy, { textAlign: alignText }]}>
                      {copy.walkBypass} <Text style={[styles.numeric, styles.walkCopy]}>{walkMeters} m</Text> {isArabic ? 'لتجاوز الجزء الحاد' : 'to bypass the steep segment'} · {copy.discount}
                    </Text>
                  </View>
                  <Text style={[styles.numeric, styles.walkFare]}>{(state.walkAndSave ? fare : fare * 0.7).toFixed(2)} JOD {state.walkAndSave ? '✓' : '+'}</Text>
                </Pressable>
              ) : null}
              {currentRide.status === 'rejected' ? (
                <Text style={[styles.bodyMuted, { textAlign: alignText }]}>{copy.rejected}</Text>
              ) : null}
              {activeBooking ? (
                <View style={styles.bookingRow}>
                  <Text style={[styles.bodyStrong, { textAlign: alignText }]}>{copy.upcoming} · 10:50 AM</Text>
                  <View style={[styles.rideActionRow, { flexDirection: directionRow }]}>
                    <Pressable accessibilityRole="button" testID="cancel-reservation" style={[styles.secondaryAction, { borderColor: colors.borderPurple }]} onPress={async () => { if (await cancelBooking(activeBooking.id)) showNotice(copy.refund); }}>
                      <Text style={styles.secondaryActionText}>{copy.cancel}</Text>
                    </Pressable>
                    <Pressable accessibilityRole="button" testID="start-prepaid-ride" style={[styles.primaryAction, styles.compactAction, { backgroundColor: colors.magenta, opacity: bookingScooter ? 1 : 0.4 }]} onPress={() => bookingScooter && startBooking(activeBooking.id, bookingScooter.id)} disabled={!bookingScooter || busy}>
                      <Text style={styles.primaryActionText}>{copy.startPrepaid}</Text>
                    </Pressable>
                  </View>
                </View>
              ) : (
                <Pressable accessibilityRole="button" testID={lectureMode ? "reserve-route" : currentRide.status === 'assigned' ? 'route-start-assigned' : 'route-request-now'} style={[styles.primaryAction, { backgroundColor: colors.magenta, opacity: selectedScooter && (!busy || currentRide.status === 'assigned') && canTransact ? 1 : 0.4 }]} onPress={() => {
                  if (currentRide.status === 'assigned') startAssignedRide();
                  else if (lectureMode) createReservation();
                  else if (state.walletJod < fare) showNotice(copy.balanceLow);
                  else if (selectedScooter) requestRide(selectedScooter.scooter.id);
                }} disabled={!canTransact || !selectedScooter || (busy && currentRide.status !== 'assigned')}>
                  <Text style={styles.primaryActionText}>{currentRide.status === 'assigned' ? copy.startRide : currentRide.status === 'requested' ? (isArabic ? 'تم الطلب…' : 'Requested…') : currentRide.status === 'evaluating' ? copy.evaluating : lectureMode ? copy.reserve : copy.request}</Text>
                  {lectureMode ? <CreditCard size={16} color={colors.white} /> : <ArrowRight size={16} color={colors.white} />}
                </Pressable>
              )}
            </View>
          ) : null}

          {state.mode === 'trips' ? (
            <View style={[styles.darkCard, { backgroundColor: colors.surfacePurple, borderColor: colors.borderPurple }]}>
              <SectionHeader icon={<Clock3 size={17} color={colors.lime} />} title={copy.trips} align={alignText} />
              {activeBooking ? (
                <View style={[styles.tripItem, { flexDirection: directionRow, borderColor: colors.borderPurple }]}>
                  <View style={[styles.tripIcon, { backgroundColor: colors.deepPurple }]}><Clock3 size={17} color={colors.lime} /></View>
                  <View style={styles.flexOne}>
                    <Text style={[styles.bodyStrong, { textAlign: alignText }]}>{copy.upcoming} · {activeBooking.routeId === 'A' ? copy.routeA : copy.routeB}</Text>
                    <Text style={[styles.bodyMuted, { textAlign: alignText }]}>10:50 AM · <Text style={styles.numeric}>{activeBooking.fareJod.toFixed(2)} JOD</Text></Text>
                  </View>
                  <Pressable accessibilityRole="button" testID="trip-cancel" onPress={() => cancelBooking(activeBooking.id)}><X size={18} color={colors.lavender} /></Pressable>
                  <Pressable accessibilityRole="button" accessibilityLabel={copy.startPrepaid} testID="trip-start-prepaid" disabled={!bookingScooter || busy} onPress={() => bookingScooter && startBooking(activeBooking.id, bookingScooter.id)} style={{ padding: 10, opacity: bookingScooter && !busy ? 1 : 0.4 }}>
                    <Zap size={20} color={colors.lime} />
                  </Pressable>
                </View>
              ) : null}
              {state.trips.length === 0 && !activeBooking ? (
                <View style={styles.emptyTrips}>
                  <View style={[styles.tripIcon, { backgroundColor: colors.deepPurple }]}><RouteIcon size={20} color={colors.lavender} /></View>
                  <Text style={[styles.bodyMuted, { textAlign: 'center' }]}>{copy.noTrips}</Text>
                </View>
              ) : null}
              {state.trips.map((trip) => (
                <Pressable key={trip.id} accessibilityRole="button" testID={`trip-passport-${trip.scooterId}`} onPress={() => openPassport(trip.scooterId as 'A' | 'B')} style={[styles.tripItem, { flexDirection: directionRow, borderColor: colors.borderPurple }]}>
                  <View style={[styles.tripIcon, { backgroundColor: colors.deepPurple }]}><Bike size={17} color={trip.feedback === 'broken' ? colors.warning : colors.lime} /></View>
                  <View style={styles.flexOne}>
                    <Text style={[styles.bodyStrong, { textAlign: alignText }]}>{trip.routeId === 'A' ? copy.routeA : copy.routeB} · {isArabic ? 'الوحدة' : 'Unit'} {trip.scooterId}</Text>
                    <Text style={[styles.bodyMuted, { textAlign: alignText }]}>{new Date(trip.completedAt).toLocaleString(isArabic ? 'ar-JO' : 'en-US')} · {trip.feedback === 'broken' ? copy.broken : trip.feedback === 'weak' ? copy.weak : copy.smooth}</Text>
                    <Text style={[styles.bodyMuted, NUMERIC_STYLE]}>{(trip.fareJod ?? 0).toFixed(2)} JOD · {copy.batteryStart} {Math.round(trip.startBatteryPercent)}% → {copy.batteryEnd} {Math.round(trip.arrivalPercent)}%</Text>
                    {trip.incidentReported ? <Text style={styles.bodyMuted}>{trip.incidentApproved ? (isArabic ? 'بلاغ معتمد · +0.75 دينار' : 'Report approved · +0.75 JOD') : copy.pendingReview}</Text> : null}
                  </View>
                  <ChevronRight size={17} color={colors.mutedForeground} />
                </Pressable>
              ))}
              {currentRideTrip ? (
                <Text style={[styles.bodyMuted, { textAlign: alignText }]}>{completionMessage}</Text>
              ) : null}
            </View>
          ) : null}

          <Text style={[styles.footerNotice, { textAlign: 'center' }]}>
            {copy.simulation}{'\n'}{copy.demoOnly}{'\n'}{copy.localOnly}
          </Text>
        </ScrollView>
      </View>

      {notice ? (
        <View accessibilityLiveRegion="polite" style={[styles.notice, { backgroundColor: colors.lime }]}>
          <Text style={[styles.noticeText, { color: colors.deepPurple }]}>{notice}</Text>
        </View>
      ) : null}

      <Modal
        visible={sheet !== null}
        animationType={reducedMotion ? 'none' : 'slide'}
        transparent
        statusBarTranslucent
        onRequestClose={() => setSheet(null)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setSheet(null)} accessibilityLabel="Close dialog" />
          <View {...webDirection} style={[styles.sheet, layoutDirection, { backgroundColor: colors.surfacePurple, paddingBottom: Math.max(20, insets.bottom + 14) }]}>
            <View style={[styles.sheetHandle, { backgroundColor: colors.borderPurple }]} />
            <View style={[styles.sheetHeader, { flexDirection: directionRow }]}>
              <Text style={[styles.sheetTitle, { textAlign: alignText }]}>
                {sheet === 'passport' ? copy.passport : sheet === 'pass' ? copy.pass : copy.rewards}
              </Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Close" testID="sheet-close" onPress={() => setSheet(null)}>
                <X size={22} color={colors.lavender} />
              </Pressable>
            </View>
            <Text style={[styles.sheetSimulationLabel, { textAlign: alignText }]}>{copy.demoOnly}</Text>

            {sheet === 'passport' ? (
              <ScrollView showsVerticalScrollIndicator={false}>
                <PassportDetails
                  scooter={SCOOTERS.find((item) => item.id === passportId) ?? SCOOTERS[1]}
                  assessment={assessments.find((item) => item.scooter.id === passportId)}
                  isBroken={state.brokenScooterIds.includes(passportId)}
                  trips={state.trips.filter((trip) => trip.scooterId === passportId)}
                  incidents={state.incidents.filter((incident) => incident.scooterId === passportId)}
                  onMaintenanceCheck={() => runMaintenanceCheck(passportId)}
                  arabic={isArabic}
                  colors={colors}
                  copy={copy}
                  alignText={alignText}
                />
              </ScrollView>
            ) : null}

            {sheet === 'pass' ? (
              <View>
                <View style={[styles.passSummary, { backgroundColor: colors.deepPurple }]}>
                  <Ticket size={20} color={colors.lime} />
                  <View style={styles.flexOne}>
                    <Text style={[styles.bodyStrong, { textAlign: alignText }]}>{copy.activePass}</Text>
                    <Text style={[styles.bodyMuted, { textAlign: alignText }]}>
                      {isArabic ? '0.45 → 0.27 دينار خارج الذروة · 0.56 → 0.34 وقت الذروة' : '0.45 → 0.27 JOD off-peak · 0.56 → 0.34 JOD rush'}
                    </Text>
                  </View>
                </View>
                {passIsActive ? (
                  <Text style={[styles.bodyStrong, { textAlign: alignText, marginTop: 18 }]}>
                    {isArabic ? 'البطاقة مفعلة بالفعل' : `${state.passType === 'weekly' ? 'Weekly' : 'Monthly'} pass is active`}
                  </Text>
                ) : (
                  <View style={styles.passOptions}>
                    <PassOption label={copy.weekly} onPress={() => void activateCampusPass('weekly')} colors={colors} testID="buy-weekly-pass" />
                    <PassOption label={copy.monthly} onPress={() => void activateCampusPass('monthly')} colors={colors} testID="buy-monthly-pass" />
                  </View>
                )}
              </View>
            ) : null}

            {sheet === 'rewards' ? (
              <ScrollView showsVerticalScrollIndicator={false}>
                <View style={[styles.pointsBanner, { backgroundColor: colors.deepPurple }]}>
                  <Award size={21} color={colors.lime} />
                  <View>
                    <Text style={styles.walletCaption}>{copy.points}</Text>
                    <Text style={[styles.pointsValue, NUMERIC_STYLE]}>{state.rewardPoints} <Text style={styles.pointsUnit}>pts</Text></Text>
                  </View>
                </View>
                {state.trips.length > 0 ? (
                  <View style={styles.passOptions}>
                    {state.trips.map((trip) => {
                      const broken = trip.feedback === 'broken';
                      const zoneClaimed = state.claimedDeficitRideIds.includes(trip.id);
                      const parkingClaimed = state.claimedParkingRideIds.includes(trip.id);
                      return (
                        <View key={trip.id} style={[styles.tripRewardCard, { borderColor: colors.borderPurple }]}>
                          <Text style={[styles.bodyStrong, { textAlign: alignText }]}>
                            {trip.routeId === 'A' ? copy.routeA : copy.routeB} · {isArabic ? 'الوحدة' : 'Unit'} {trip.scooterId}
                          </Text>
                          <View style={[styles.rewardActions, { flexDirection: directionRow }]}>
                            <RewardAction
                              label={zoneClaimed ? (isArabic ? 'تم الاستلام' : 'Claimed') : copy.zoneReward}
                              disabled={!trip.deficitEligible || zoneClaimed || broken}
                              onPress={() => claimDeficitReward(trip.id)}
                              colors={colors}
                              testID={`claim-zone-reward-${trip.id}`}
                            />
                            <RewardAction
                              label={parkingClaimed ? (isArabic ? 'تم الاستلام' : 'Claimed') : trip.parkingApproved ? copy.parkingClaim : copy.parkingReview}
                              disabled={broken || parkingClaimed}
                              onPress={() => trip.parkingApproved
                                ? claimParkingReward(trip.id)
                                : confirmParking(trip.id)}
                              colors={colors}
                              testID={`${trip.parkingApproved ? 'claim' : 'check'}-parking-reward-${trip.id}`}
                            />
                          </View>
                          {trip.feedback === 'broken' ? (
                            <Text style={[styles.bodyMuted, { textAlign: alignText }]}>{isArabic ? 'الرحلة المتعطلة غير مؤهلة لمكافآت الأمان.' : 'Broken rides are not eligible for safe-trip rewards.'}</Text>
                          ) : null}
                        </View>
                      );
                    })}
                  </View>
                ) : (
                  <Text style={[styles.bodyMuted, { textAlign: alignText, marginTop: 14 }]}>
                    {copy.noTrips}
                  </Text>
                )}
                <View style={[styles.quizCard, { backgroundColor: colors.deepPurple }]}>
                  <Text style={[styles.bodyStrong, { textAlign: alignText }]}>{copy.quiz}</Text>
                  <View style={[styles.quizChoices, { flexDirection: directionRow }]}>
                    <Pressable accessibilityRole="button" testID="quiz-same-climb" style={[styles.quizChoice, { borderColor: colors.borderPurple }]} onPress={() => { answerQuiz(false); showNotice(isArabic ? 'تختلف الطاقة المطلوبة حسب الارتفاع، حاول مجدداً.' : 'Elevation changes the energy required. Try again.'); }}>
                      <Text style={styles.quizText}>{copy.same}</Text>
                    </Pressable>
                    <Pressable accessibilityRole="button" testID="quiz-different-climb" style={[styles.quizChoice, { borderColor: colors.lime }]} onPress={() => { answerQuiz(true); showNotice(state.quizClaimed ? copy.quizAlready : copy.quizEarned); }}>
                      <Text style={[styles.quizText, { color: colors.lime }]}>{copy.rightAnswer}</Text>
                    </Pressable>
                  </View>
                  {state.quizClaimed ? <Text style={styles.quizEarned}>{copy.quizAlready}</Text> : null}
                </View>
              </ScrollView>
            ) : null}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const NUMERIC_STYLE = {
  writingDirection: 'ltr' as const,
  ...(Platform.OS === 'web' ? {} : { direction: 'ltr' as const }),
  fontVariant: ['tabular-nums'] as const,
};

function Legend({ color, text }: { color: string; text: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, { backgroundColor: color }]} />
      <Text style={styles.legendText}>{text}</Text>
    </View>
  );
}

function SectionHeader({ icon, title, align }: { icon: React.ReactNode; title: string; align: 'left' | 'right' }) {
  return (
    <View style={styles.sectionTitleRow}>
      {icon}
      <Text style={[styles.cardTitle, { textAlign: align }]}>{title}</Text>
    </View>
  );
}

function Telemetry({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <View style={styles.telemetryItem}>
      <Text style={[styles.telemetryLabel, { color }]}>{label}</Text>
      <Text style={[styles.telemetryValue, { color }, NUMERIC_STYLE]}>{value}</Text>
    </View>
  );
}

function ModeButton({
  active,
  label,
  icon,
  onPress,
  colors,
  testID,
}: {
  active: boolean;
  label: string;
  icon: React.ReactElement;
  onPress: () => void;
  colors: ReturnType<typeof useColors>;
  testID: string;
}) {
  return (
    <Pressable accessibilityRole="button" testID={testID} onPress={onPress} style={[styles.modeButton, active && { backgroundColor: colors.deepPurple }]}>
      {React.cloneElement(icon, { color: active ? colors.lime : colors.mutedForeground } as { color: string })}
      <Text style={[styles.modeLabel, { color: active ? colors.white : colors.mutedForeground }]}>{label}</Text>
    </Pressable>
  );
}

function FeedbackButton({ label, color, onPress, testID }: { label: string; color: string; onPress: () => void; testID: string }) {
  return (
    <Pressable accessibilityRole="button" testID={testID} onPress={onPress} style={[styles.feedbackButton, { borderColor: color }]}>
      <Text style={[styles.feedbackButtonText, { color }]}>{label}</Text>
    </Pressable>
  );
}

function ChoiceButton({
  active,
  label,
  icon,
  onPress,
  colors,
  testID,
}: {
  active: boolean;
  label: string;
  icon: React.ReactNode;
  onPress: () => void;
  colors: ReturnType<typeof useColors>;
  testID: string;
}) {
  return (
    <Pressable accessibilityRole="button" testID={testID} onPress={onPress} style={[styles.choiceButton, active && { backgroundColor: colors.magenta }]}>
      {icon}
      <Text style={[styles.segmentLabel, { color: colors.white }]}>{label}</Text>
    </Pressable>
  );
}

function PassOption({ label, onPress, colors, testID }: { label: string; onPress: () => void; colors: ReturnType<typeof useColors>; testID: string }) {
  return (
    <Pressable accessibilityRole="button" testID={testID} style={[styles.passOption, { borderColor: colors.borderPurple }]} onPress={onPress}>
      <Text style={styles.bodyStrong}>{label}</Text>
      <ChevronRight size={18} color={colors.lime} />
    </Pressable>
  );
}

function RewardAction({ label, disabled, onPress, colors, testID }: { label: string; disabled: boolean; onPress: () => void; colors: ReturnType<typeof useColors>; testID: string }) {
  return (
    <Pressable accessibilityRole="button" testID={testID} disabled={disabled} style={[styles.rewardAction, { borderColor: colors.borderPurple, opacity: disabled ? 0.45 : 1 }]} onPress={onPress}>
      <Star size={15} color={colors.lime} />
      <Text style={styles.rewardClaimText}>{label}</Text>
    </Pressable>
  );
}

function PassportDetails({
  scooter,
  assessment,
  isBroken,
  trips,
  incidents,
  onMaintenanceCheck,
  arabic,
  colors,
  copy,
  alignText,
}: {
  scooter: (typeof SCOOTERS)[number];
  assessment: ReturnType<typeof assessScooter> | undefined;
  isBroken: boolean;
  trips: CompletedTrip[];
  incidents: TerrainIncident[];
  onMaintenanceCheck: () => void;
  arabic: boolean;
  colors: ReturnType<typeof useColors>;
  copy: (typeof translations)['en'] | (typeof translations)['ar'];
  alignText: 'left' | 'right';
}) {
  return (
    <View {...(Platform.OS === 'web' ? { dir: arabic ? 'rtl' : 'ltr' } : {})} style={Platform.OS === 'web' ? undefined : { direction: arabic ? 'rtl' : 'ltr' }}>
      <View style={[styles.passportHero, { backgroundColor: colors.deepPurple }]}>
        <View style={[styles.passportBike, { backgroundColor: colors.surfacePurple }]}>
          <Bike size={27} color={colors.lime} />
        </View>
        <View style={styles.flexOne}>
          <Text style={[styles.passportName, { textAlign: alignText }]}>{scooter.name}</Text>
          <Text style={[styles.bodyMuted, { textAlign: alignText }]}>{scooter.tier} · {arabic ? 'الوحدة' : 'Unit'} {scooter.id} · {isBroken ? (arabic ? 'خارج الخدمة' : 'Out of service') : (arabic ? 'جاهز' : 'Ready')}</Text>
        </View>
        <BatteryCharging size={20} color={colors.lime} />
      </View>
      <View style={[styles.batteryChartCard, { backgroundColor: colors.deepPurple }]}>
        <View style={[styles.batteryChartHeading, { flexDirection: 'row' }]}>
          <Text style={styles.sheetSectionLabel}>{copy.batteryHealth}</Text>
          <Text style={[styles.chartValue, NUMERIC_STYLE]}>{Math.round(scooter.stateOfHealth * 100)}% SOH</Text>
        </View>
        <Svg width="100%" height={78} viewBox="0 0 300 78">
          <Path d="M0 63 H300" stroke={colors.borderPurple} strokeWidth="1" />
          <Path d="M0 18 H300" stroke={colors.borderPurple} strokeWidth="1" strokeDasharray="4 5" />
          <Path d="M4 57 C36 53 41 32 72 39 S111 58 143 36 S182 19 210 31 S253 48 296 17 L296 71 L4 71 Z" fill={colors.magenta} opacity="0.18" />
          <Path d="M4 57 C36 53 41 32 72 39 S111 58 143 36 S182 19 210 31 S253 48 296 17" stroke={colors.lime} strokeWidth="3" fill="none" strokeLinecap="round" />
        </Svg>
        <Text style={styles.chartCaption}>{arabic ? 'رسم توضيحي فقط، ليس قياساً حياً' : 'ILLUSTRATIVE ONLY · NOT LIVE TELEMETRY'}</Text>
        <View style={[styles.chartFooter, { flexDirection: 'row' }]}>
          <Text style={styles.chartCaption}>{arabic ? 'قبل 30 يوماً' : '30 DAYS AGO'}</Text>
          <Text style={styles.chartCaption}>{arabic ? 'اليوم' : 'TODAY'}</Text>
        </View>
      </View>
      <View style={[styles.passportStats, { flexDirection: 'row' }]}>
        <PassportStat label="SOC" value={`${Math.round(scooter.stateOfCharge * 100)}%`} colors={colors} />
        <PassportStat label="MOTOR" value={`${scooter.motorW} W`} colors={colors} />
        <PassportStat label="TEMP" value={`${scooter.motorTempC}°C`} colors={colors} />
      </View>
      <Text style={[styles.sheetSectionLabel, { marginTop: 19 }]}>{copy.capability}</Text>
      <Text style={[styles.bodyMuted, { marginBottom: 12, textAlign: alignText }]}>
        {isBroken
          ? copy.maintenanceRequired
          : assessment?.eligible
            ? (arabic ? 'يمكن لهذه الوحدة إكمال المسار المخطط مع احتياطي بطارية.' : 'This unit can complete the planned route with a battery reserve.')
            : (arabic ? 'هذه الوحدة غير مناسبة للمسار الحالي.' : 'This unit is not suitable for the current route.')}
      </Text>
      {assessment ? assessment.gates.map((gate, index) => (
        <View key={gate.name} style={[styles.passportGate, { flexDirection: 'row', borderColor: colors.borderPurple }]}>
          <View style={[styles.gateDot, { backgroundColor: gate.passed ? colors.eligible : colors.excluded }]} />
          <View style={styles.flexOne}>
            <Text style={styles.passportGateTitle}>{arabic ? ['المنطقة والتصريح', 'الميل والتماسك', 'احتياطي 20٪', 'قدرة المحرك', 'الحرارة والفرامل'][index] : gate.name}</Text>
            <Text style={[styles.passportGateDetail, NUMERIC_STYLE]}>{arabic ? [
              gate.passed ? 'التصريح الجامعي ساري' : 'التصريح مطلوب',
              `${assessment.effectiveGradeCapPct}% حد الميل في الطقس الحالي`,
              `${assessment.remainingEnergyWh.toFixed(1)} Wh متبقية / ${assessment.reserveEnergyWh.toFixed(1)} Wh احتياطي`,
              `${scooter.motorW} W قدرة المحرك`,
              `${scooter.motorTempC}°C · ${scooter.brakesOk ? 'الفرامل سليمة' : 'تحتاج صيانة'}`,
            ][index] : gate.detail}</Text>
          </View>
          <Text style={[styles.passportGateStatus, { color: gate.passed ? colors.eligible : colors.excluded }]}>{gate.passed ? (arabic ? 'ناجح' : 'PASS') : (arabic ? 'مستبعد' : 'FAIL')}</Text>
        </View>
      )) : (
        <Text style={styles.bodyMuted}>{isBroken ? 'Grounded after rider feedback.' : 'Choose a route to calculate capability.'}</Text>
      )}
      <Text style={[styles.sheetSectionLabel, { marginTop: 19 }]}>{copy.history}</Text>
      <View style={[styles.maintenanceRow, { borderColor: colors.borderPurple }]}>
        <Clock3 size={15} color={colors.lavender} />
        <Text style={[styles.bodyMuted, { flex: 1 }]}>{isBroken ? (arabic ? 'تذكرة صيانة · إطار / عطل — تم إيقاف الوحدة' : 'Maintenance ticket · Broken / flat tire — unit grounded') : trips.length === 0 ? copy.noHistory : `${trips.length} ${arabic ? 'رحلات مسجلة' : 'recorded rides'}`}</Text>
      </View>
      {incidents.filter((incident) => incident.kind === 'vehicle-maintenance').map((incident) => (
        <View key={incident.id} style={[styles.tripItem, { borderColor: colors.borderPurple }]}>
          <Text style={styles.bodyMuted}>
            {incident.status === 'cleared'
              ? (arabic ? 'اكتمل فحص الصيانة التجريبي' : 'Simulated maintenance check completed')
              : copy.maintenanceRequired}
          </Text>
        </View>
      ))}
      {isBroken ? (
        <Pressable
          accessibilityRole="button"
          testID="passport-maintenance-check"
          onPress={onMaintenanceCheck}
          style={[styles.secondaryAction, { borderColor: colors.magenta, marginTop: 12 }]}
        >
          <Text style={styles.secondaryActionText}>{copy.maintenanceCheck}</Text>
        </Pressable>
      ) : null}
      {trips.map((trip) => (
        <View key={trip.id} style={[styles.tripItem, { borderColor: colors.borderPurple }]}>
          <Text style={[styles.bodyMuted, { flex: 1 }]}>{new Date(trip.completedAt).toLocaleDateString(arabic ? 'ar-JO' : 'en-US')} · {trip.feedback === 'broken' ? copy.broken : trip.feedback === 'weak' ? copy.weak : copy.smooth}</Text>
          <Text style={[styles.bodyStrong, NUMERIC_STYLE]}>{(trip.fareJod ?? 0).toFixed(2)} JOD</Text>
        </View>
      ))}
    </View>
  );
}

function PassportStat({ label, value, colors }: { label: string; value: string; colors: ReturnType<typeof useColors> }) {
  return (
    <View style={[styles.passportStat, { backgroundColor: colors.deepPurple }]}>
      <Text style={styles.telemetryLabel}>{label}</Text>
      <Text style={[styles.passportStatValue, NUMERIC_STYLE]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  headerActionLabel: { color: '#F3E8FF', fontSize: 9, fontWeight: '600' },
  errorBanner: { color: '#FFFFFF', backgroundColor: '#9B2345', padding: 12, borderRadius: 12, fontSize: 13 },
  errorText: { color: '#FFFFFF', fontSize: 12, lineHeight: 18 },
  errorRetry: { minHeight: 44, justifyContent: 'center', marginTop: 4 },
  safeArea: { flex: 1 },
  page: { flex: 1 },
  header: {
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 12,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandGroup: { alignItems: 'center', gap: 9 },
  brandMark: { width: 36, height: 36, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  brandName: { color: '#E6007E', fontSize: 28, lineHeight: 30, fontWeight: '800', letterSpacing: -1.5 },
  brandSub: { color: '#D7C4F2', fontSize: 8, fontWeight: '800', letterSpacing: 1.6 },
  headerActions: { alignItems: 'center', gap: 5, flexShrink: 1 },
  languagePill: { height: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: 12, paddingHorizontal: 9 },
  languageLabel: { color: '#F3E8FF', fontSize: 11, fontWeight: '700' },
  headerIconButton: { minWidth: 48, maxWidth: 85, minHeight: 44, paddingHorizontal: 6, borderRadius: 12, gap: 4, alignItems: 'center', justifyContent: 'center', flexShrink: 1 },
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 16, paddingBottom: 24, gap: 12 },
  riderStrip: { minHeight: 66, paddingHorizontal: 12, paddingVertical: 10, alignItems: 'center', justifyContent: 'space-between', borderRadius: 17, borderWidth: 1 },
  riderIdentity: { flex: 1, alignItems: 'center', gap: 9, paddingEnd: 8 },
  riderNameRow: { alignItems: 'center', gap: 4 },
  avatar: { width: 37, height: 37, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  avatarInitial: { fontSize: 16, fontWeight: '800' },
  riderName: { color: '#FFFFFF', fontSize: 11, fontWeight: '700', flexShrink: 1 },
  riderStatus: { color: '#C6F932', fontSize: 9, fontWeight: '700', marginTop: 4 },
  wallet: { alignItems: 'center', gap: 7 },
  walletCaption: { color: '#BCA6D5', fontSize: 8, letterSpacing: 0.9, fontWeight: '700' },
  walletValue: { color: '#FFFFFF', fontSize: 14, fontWeight: '800', marginTop: 2 },
  numeric: { writingDirection: 'ltr', fontVariant: ['tabular-nums'] },
  sectionHeading: { alignItems: 'center', justifyContent: 'space-between', marginTop: 2 },
  eyebrow: { color: '#C6F932', fontSize: 9, fontWeight: '800', letterSpacing: 1.3 },
  pageTitle: { color: '#FFFFFF', fontSize: 19, fontWeight: '800', letterSpacing: -0.6, marginTop: 3 },
  swapButton: { width: 44, height: 44, borderRadius: 13, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  routeEndpoints: { alignItems: 'center', justifyContent: 'space-between', marginTop: -5 },
  endpoint: { alignItems: 'center', gap: 5 },
  endpointText: { color: '#F3E8FF', fontSize: 10, fontWeight: '600' },
  mapCard: { padding: 7, borderRadius: 22, borderWidth: 1 },
  mapLegend: { flexWrap: 'wrap', gap: 11, paddingHorizontal: 7, paddingTop: 10, alignItems: 'center' },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 7, height: 7, borderRadius: 4 },
  legendText: { color: '#D7C4F2', fontSize: 8, fontWeight: '600' },
  coordinates: { color: '#BCA6D5', fontSize: 8, paddingHorizontal: 7, paddingTop: 7, paddingBottom: 3 },
  matchCard: { padding: 15, borderRadius: 22, gap: 13 },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  iconBubble: { width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  flexOne: { flex: 1 },
  matchEyebrow: { color: '#10B981', fontSize: 9, fontWeight: '900', letterSpacing: 0.9 },
  matchHeadline: { fontSize: 13, fontWeight: '700', marginTop: 4, lineHeight: 18 },
  assignedUnit: { borderRadius: 15, padding: 10, alignItems: 'center', gap: 9 },
  scooterGlyph: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  assignedName: { fontSize: 11, fontWeight: '800' },
  assignedMeta: { fontSize: 9, marginTop: 3, fontWeight: '600' },
  telemetryRow: { justifyContent: 'space-between', gap: 6 },
  telemetryItem: { flex: 1 },
  telemetryLabel: { color: '#765F93', fontSize: 8, fontWeight: '800', letterSpacing: 0.6 },
  telemetryValue: { fontSize: 12, fontWeight: '900', marginTop: 3 },
  gateSummary: { alignItems: 'center', gap: 6, borderTopWidth: 1, borderTopColor: '#E9DCF7', paddingTop: 10 },
  gateSummaryText: { fontSize: 8, fontWeight: '800', letterSpacing: 0.7 },
  energySummary: { marginLeft: 'auto', fontSize: 9, fontWeight: '700' },
  primaryAction: { minHeight: 48, borderRadius: 15, paddingHorizontal: 15, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 },
  compactAction: { minHeight: 42, flex: 1 },
  primaryActionText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  evaluatingButton: { minHeight: 48, borderRadius: 15, justifyContent: 'center', alignItems: 'center' },
  emptyExplain: { padding: 11, borderRadius: 13, gap: 6 },
  explainText: { fontSize: 9, lineHeight: 14, fontWeight: '600' },
  carBackup: { color: '#765F93', fontSize: 9, fontWeight: '700' },
  darkCard: { padding: 15, borderRadius: 22, borderWidth: 1, gap: 13 },
  bestOffer: { borderRadius: 13, padding: 11, alignItems: 'center', gap: 8 },
  bestOfferText: { fontSize: 11, lineHeight: 16, fontWeight: '700', color: '#1E0A3C' },
  bestOfferFare: { fontSize: 12, fontWeight: '800', color: '#1E0A3C' },
  tripRewardCard: { borderWidth: 1, borderRadius: 14, padding: 12, gap: 8 },
  cardTitle: { color: '#FFFFFF', fontSize: 14, fontWeight: '800', flex: 1 },
  segmentedControl: { borderRadius: 14, padding: 4, gap: 5 },
  segmentButton: { flex: 1, minHeight: 37, alignItems: 'center', justifyContent: 'center', borderRadius: 11 },
  segmentLabel: { fontSize: 10, fontWeight: '800' },
  routeStats: { justifyContent: 'space-between', gap: 8 },
  routeStatText: { color: '#F3E8FF', fontSize: 12, fontWeight: '800' },
  profileNote: { color: '#BCA6D5', fontSize: 9, marginTop: -8, fontStyle: 'italic' },
  lectureToggle: { gap: 7 },
  scheduleChoice: { flex: 1, minHeight: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6 },
  scheduleText: { color: '#F3E8FF', fontSize: 9, fontWeight: '700' },
  rushToggle: { backgroundColor: '#1E0A3C', borderRadius: 12, paddingHorizontal: 11, paddingVertical: 10, alignItems: 'center', gap: 8 },
  rushLabel: { color: '#D7C4F2', fontSize: 9, fontWeight: '700', flex: 1 },
  fareValue: { color: '#FFFFFF', fontSize: 12, fontWeight: '900' },
  discountHint: { color: '#C6F932', fontSize: 9, fontWeight: '800', minWidth: 24, textAlign: 'right' },
  walkBox: { borderWidth: 1, borderRadius: 14, padding: 11, alignItems: 'center', gap: 9 },
  walkTitle: { color: '#49D6D3', fontSize: 11, fontWeight: '800' },
  walkCopy: { color: '#D7C4F2', fontSize: 9, lineHeight: 14, marginTop: 2 },
  walkFare: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
  bookingRow: { gap: 9 },
  bodyStrong: { color: '#FFFFFF', fontSize: 14, fontWeight: '800', lineHeight: 20 },
  bodyMuted: { color: '#BCA6D5', fontSize: 12, lineHeight: 18 },
  secondaryAction: { minHeight: 41, borderWidth: 1, borderRadius: 13, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  secondaryActionText: { color: '#F3E8FF', fontSize: 10, fontWeight: '700' },
  rideActionRow: { gap: 8, alignItems: 'center' },
  tripItem: { borderTopWidth: 1, paddingTop: 12, paddingBottom: 4, alignItems: 'center', gap: 9 },
  tripIcon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  emptyTrips: { alignItems: 'center', gap: 10, paddingVertical: 19 },
  rewardActions: { flexWrap: 'wrap', gap: 7, paddingTop: 5 },
  rewardClaim: { borderWidth: 1, borderRadius: 11, paddingVertical: 8, paddingHorizontal: 9 },
  rewardClaimText: { color: '#D7C4F2', fontSize: 9, fontWeight: '700' },
  fiveGates: { borderWidth: 1, borderRadius: 18, padding: 13, gap: 11 },
  gatesHeading: { color: '#FFFFFF', fontSize: 10, letterSpacing: 0.8, fontWeight: '900', flex: 1 },
  gateCount: { color: '#C6F932', fontSize: 11, fontWeight: '800' },
  gateGrid: { flexWrap: 'wrap', gap: 7 },
  gatePill: { width: '48%', alignItems: 'center', gap: 6 },
  gateDot: { width: 7, height: 7, borderRadius: 4 },
  gatePillText: { color: '#D7C4F2', fontSize: 8, fontWeight: '600', flex: 1 },
  footerNotice: { color: '#BCA6D5', fontSize: 12, lineHeight: 18, paddingHorizontal: 13, paddingBottom: 14 },
  bottomSwitcher: { minHeight: 55, borderRadius: 17, borderWidth: 1, alignItems: 'center', justifyContent: 'space-around', padding: 4 },
  modeButton: { flex: 1, minHeight: 45, borderRadius: 13, alignItems: 'center', justifyContent: 'center', gap: 3 },
  modeLabel: { fontSize: 11, fontWeight: '700' },
  activeRideCard: { borderWidth: 1, borderRadius: 22, padding: 15, gap: 12 },
  segmentValue: { color: '#C6F932', fontSize: 15, fontWeight: '900' },
  progressTrack: { height: 6, borderRadius: 4, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 4 },
  incidentBox: { padding: 11, borderRadius: 13, gap: 6 },
  inlineConfirm: { alignItems: 'center', gap: 6 },
  inlineConfirmText: { color: '#C6F932', fontSize: 10, fontWeight: '800' },
  recoveryButton: { minHeight: 39, borderRadius: 12, borderWidth: 1, borderStyle: 'dashed', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  recoveryText: { fontSize: 10, fontWeight: '700' },
  recoveryActive: { fontSize: 9, fontWeight: '800', textAlign: 'center' },
  feedbackBlock: { gap: 8, paddingTop: 2 },
  feedbackRow: { gap: 6 },
  feedbackButton: { minHeight: 39, flex: 1, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
  feedbackButtonText: { fontSize: 9, fontWeight: '800', textAlign: 'center' },
  feedbackDoneCard: { borderWidth: 1, borderRadius: 19, padding: 13, gap: 11 },
  notice: { position: 'absolute', bottom: 78, alignSelf: 'center', maxWidth: '88%', borderRadius: 13, paddingHorizontal: 14, paddingVertical: 10, elevation: 6 },
  noticeText: { fontSize: 11, fontWeight: '800', textAlign: 'center' },
  modalBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(12, 2, 26, 0.65)' },
  sheet: { maxHeight: '84%', borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 20, paddingTop: 10 },
  sheetHandle: { width: 42, height: 4, borderRadius: 4, alignSelf: 'center', marginBottom: 15 },
  sheetHeader: { alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
  sheetTitle: { color: '#FFFFFF', fontSize: 18, fontWeight: '800', flex: 1 },
  sheetSimulationLabel: { color: '#BCA6D5', fontSize: 10, lineHeight: 16, marginBottom: 14 },
  sheetSectionLabel: { color: '#BCA6D5', fontSize: 9, letterSpacing: 1, fontWeight: '800', marginBottom: 9 },
  choiceButton: { flex: 1, minHeight: 41, borderRadius: 11, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  weightControl: { minHeight: 68, borderWidth: 1, borderRadius: 17, alignItems: 'center', justifyContent: 'space-between', padding: 10 },
  weightButton: { width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  weightValue: { color: '#FFFFFF', fontSize: 21, fontWeight: '900' },
  passportHero: { borderRadius: 17, padding: 13, flexDirection: 'row', alignItems: 'center', gap: 10 },
  passportBike: { width: 47, height: 47, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  passportName: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  batteryChartCard: { borderRadius: 16, padding: 12, marginTop: 10 },
  batteryChartHeading: { alignItems: 'center', justifyContent: 'space-between' },
  chartValue: { color: '#C6F932', fontSize: 10, fontWeight: '800' },
  chartFooter: { justifyContent: 'space-between' },
  chartCaption: { color: '#8F79A9', fontSize: 7, fontWeight: '800', letterSpacing: 0.7 },
  passportStats: { gap: 7, marginTop: 9 },
  passportStat: { flex: 1, borderRadius: 13, padding: 10 },
  passportStatValue: { color: '#FFFFFF', fontSize: 13, fontWeight: '900', marginTop: 4 },
  passportGate: { borderWidth: 1, borderRadius: 12, padding: 9, alignItems: 'center', gap: 8, marginBottom: 7 },
  passportGateTitle: { color: '#FFFFFF', fontSize: 10, fontWeight: '700' },
  passportGateDetail: { color: '#BCA6D5', fontSize: 8, marginTop: 2 },
  passportGateStatus: { fontSize: 8, fontWeight: '900' },
  maintenanceRow: { borderTopWidth: 1, paddingTop: 11, flexDirection: 'row', alignItems: 'center', gap: 7 },
  passSummary: { borderRadius: 16, padding: 13, flexDirection: 'row', alignItems: 'center', gap: 10 },
  passOptions: { gap: 8, marginTop: 13 },
  passOption: { minHeight: 50, borderWidth: 1, borderRadius: 14, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pointsBanner: { borderRadius: 17, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 11 },
  pointsValue: { color: '#FFFFFF', fontSize: 23, fontWeight: '900', marginTop: 2 },
  pointsUnit: { color: '#C6F932', fontSize: 11 },
  quizCard: { borderRadius: 16, padding: 13, marginTop: 15, gap: 11 },
  quizChoices: { gap: 8 },
  quizChoice: { flex: 1, minHeight: 43, borderWidth: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  quizText: { color: '#F3E8FF', fontSize: 10, fontWeight: '700' },
  quizEarned: { color: '#C6F932', fontSize: 9, fontWeight: '800' },
  rewardAction: { borderWidth: 1, borderRadius: 12, minHeight: 42, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
});
