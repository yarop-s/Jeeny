import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import type { StyleProp, TextStyle, ViewStyle } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useColors } from '@/hooks/useColors';
import { useRider } from '@/src/state/RiderContext';
import { campusPlace } from '@/src/engine/journey';
import type { PlaceId } from '@/src/engine/journey';

export const COPY = {
  en: {
    campusPass: 'Campus Pass',
    rewards: 'Rewards',
    wallet: 'Wallet',
    rider: 'Ahmad · Tier 3 Guardian',
    member: 'Pass active',
    whereTo: 'Where to?',
    from: 'From',
    to: 'To',
    swap: 'Swap direction',
    swapped: 'Direction swapped',
    pickOnMapPickup: 'Choose pickup on map',
    pickOnMapDest: 'Choose destination on map',
    destinations: 'Destinations',
    tapStationPickup: 'Tap a numbered station to set pickup',
    tapStationDest: 'Tap a numbered station to set destination',
    cancel: 'Cancel',
    tripDistance: 'Trip distance',
    routeDistance: 'Route',
    calculatingRoute: 'Calculating route…',
    routeUnavailable: 'Route unavailable',
    chooseAnotherPlace: 'Choose another pickup or destination.',
    routeEstimate: 'Cached streets · terrain is a demo estimate',
    fareLocked: 'Detour updated · confirmed fare unchanged',
    detourReady: 'Safer street detour · review fare before starting',
    instant: 'Instant',
    route: 'Route',
    trips: 'My trips',
    arrivesIn: 'Arrives in 2 min',
    arrivalBattery: 'at arrival',
    request: 'Request scooter',
    requested: 'Requested…',
    evaluating: 'Checking scooter…',
    startRide: 'Start assigned ride',
    assigned: 'Scooter assigned',
    walkSave: 'Walk & save',
    walking: 'Walking on',
    walkUndo: 'Undo walk',
    save: 'Save',
    vsCar: 'vs car',
    demoEst: 'demo est.',
    noRide: 'No safe scooter right now',
    noRideCopy: 'Safety first. Try Route B or Walk & save.',
    carBackup: 'Jeeny Car backup',
    carBackupNote: 'Simulated only. No real car was booked.',
    rejected: 'That unit could not be assigned safely. Try again or pick another route.',
    balanceLow: 'Not enough wallet balance.',
    routeA: 'Route A',
    routeB: 'Route B',
    now: 'Now',
    lecture: '10:50 lecture',
    reserve: 'Reserve',
    reserved: 'Reservation paid and saved.',
    alreadyBooked: 'You already have an upcoming reservation.',
    upcoming: 'Upcoming ride',
    cancelBooking: 'Cancel',
    startPrepaid: 'Start prepaid',
    refund: 'Refund returned to wallet',
    activeRide: 'Ride in progress',
    simulatedRide: 'Simulated ride',
    reportHill: 'Report steep hill',
    pendingReview: 'Report pending review',
    reportApproved: 'Report approved · +0.75 JOD',
    reportRejected: 'Report reviewed · no credit',
    continueRide: 'Continue',
    gentlerDetour: 'Use gentler detour',
    detourOn: 'Gentler detour active',
    detourActivated: 'Gentler modeled detour activated.',
    howWasIt: 'Ride finished. How did it feel?',
    smooth: 'Smooth',
    weak: 'Weak on hill',
    broken: 'Broken / flat tire',
    savedSmooth: 'Ride saved to My trips.',
    savedBroken: 'Thanks. That scooter is now grounded.',
    done: 'Done',
    noTrips: 'Your finished rides will appear here.',
    noTripsSub: 'Request a scooter to get started.',
    fareDetails: 'Fare details',
    unlockFee: 'Standard unlock fee, before discount',
    unlockNotRecorded: 'Unlock fee not recorded for this older ride',
    totalPaid: 'Total paid',
    perKm: 'Average paid per km',
    distanceMissing: 'Distance not recorded for this ride',
    estSavings: 'Estimated savings vs car',
    estSavingsNote: 'Demo estimate from recorded fare and distance. Car price assumes traffic; not an official LTRC fare.',
    skippedTrips: 'older rides without distance are not counted',
    passport: 'Scooter passport',
    unit: 'Unit',
    lastDrop: 'Last drop-off',
    info: 'About this demo',
    footer: 'Demo simulation · how it works',
    loading: 'Loading your saved wallet…',
    retryStorage: 'Retry local storage',
    points: 'Reward points',
    passActivated: 'Campus Pass activated',
    weekly: 'Weekly',
    monthly: 'Monthly',
    activate: 'Activate',
    stations: 'Demo stations',
    close: 'Close',
    setPickup: 'Set as pickup',
    setDest: 'Set as destination',
    pickupSet: 'Pickup updated',
    destSet: 'Destination updated',
    tilesOffline: 'Tiles offline · cached street data shown',
    demoPath: 'Demo stations · cached streets · terrain estimate',
    min: 'min',
    endsAt: 'Ends at',
    menu: 'Account menu',
    myTrips: 'My Trips',
    rewardsBenefits: 'Rewards & Benefits',
    language: 'Language',
    languageValue: 'العربية',
    back: 'Back to ride',
    schedule: 'Schedule',
    scheduleTitle: 'Pick a date and time',
    faster: 'Faster',
    cheaper: 'Cheaper',
    sameTime: 'Same time',
    sameFare: 'Same fare',
    notSafe: 'No safe scooter on this route',
    altUnavailable: 'Another route is not available for this trip.',
    simRoute: 'Simulated route · modeled terrain',
    chooseTime: 'Choose time',
    pastTime: 'That time has passed. Pick a future date and time.',
    timeZone: 'Time zone',
    reviewBooking: 'Review booking',
    confirmPay: 'Confirm and prepay',
    prepaidSim: 'Simulated prepaid booking · wallet is a demo',
    date: 'Date',
    time: 'Time',
    hour: 'Hour',
    minute: 'Minute',
    edit: 'Edit',
    timeNotRecorded: 'Time not recorded',
    assignedUnit: 'Assigned scooter',
    unitUnavailable: 'Your reserved scooter is no longer available. Cancel for a refund or choose another safe scooter.',
    noAlternatives: 'No other safe scooter is free right now. You can cancel for a full refund.',
    switchTo: 'Use',
    reassigned: 'Scooter changed. Fare unchanged.',
    startFailed: 'This scooter cannot start safely right now.',
    demoStart: 'Demo: prepaid rides can start any time',
    distance: 'Distance',
    fare: 'Fare',
    scheduled: 'Scheduled ride',
    startDemo: 'Start demo ride',
    reserveFailed: 'Booking not saved. Check the time is still in the future, the fare is current, your balance, and scooter availability.',
  },
  ar: {
    campusPass: 'بطاقة الجامعة',
    rewards: 'المكافآت',
    wallet: 'المحفظة',
    rider: 'أحمد · الحارس ٣',
    member: 'البطاقة مفعلة',
    whereTo: 'إلى أين؟',
    from: 'من',
    to: 'إلى',
    swap: 'بدّل الاتجاه',
    swapped: 'تم تبديل الاتجاه',
    pickOnMapPickup: 'اختر نقطة الانطلاق من الخريطة',
    pickOnMapDest: 'اختر الوجهة من الخريطة',
    destinations: 'الوجهات',
    tapStationPickup: 'اضغط محطة مرقمة لتعيين الانطلاق',
    tapStationDest: 'اضغط محطة مرقمة لتعيين الوجهة',
    cancel: 'إلغاء',
    tripDistance: 'مسافة الرحلة',
    routeDistance: 'المسار',
    calculatingRoute: 'جارٍ حساب المسار…',
    routeUnavailable: 'المسار غير متاح',
    chooseAnotherPlace: 'اختر موقع انطلاق أو وجهة أخرى.',
    routeEstimate: 'شوارع محفوظة · التضاريس تقدير تجريبي',
    fareLocked: 'تم تحديث المسار البديل · الأجرة المؤكدة ثابتة',
    detourReady: 'مسار شوارع بديل أكثر أماناً · راجع الأجرة قبل البدء',
    instant: 'سريع',
    route: 'وجهة',
    trips: 'رحلاتي',
    arrivesIn: 'يصل خلال دقيقتين',
    arrivalBattery: 'عند الوصول',
    request: 'اطلب سكوتر',
    requested: 'تم الطلب…',
    evaluating: 'جارٍ فحص السكوتر…',
    startRide: 'ابدأ الرحلة المخصصة',
    assigned: 'تم تخصيص سكوتر',
    walkSave: 'امشِ ووفّر',
    walking: 'المشي مفعل',
    walkUndo: 'إلغاء المشي',
    save: 'وفّر',
    vsCar: 'مقارنة بالسيارة',
    demoEst: 'تقدير تجريبي',
    noRide: 'لا يتوفر سكوتر آمن الآن',
    noRideCopy: 'السلامة أولاً. جرّب المسار B أو امشِ ووفّر.',
    carBackup: 'سيارة جيني احتياطية',
    carBackupNote: 'محاكاة فقط. لم يتم حجز سيارة.',
    rejected: 'تعذر تخصيص هذه الوحدة بأمان. حاول مجدداً أو اختر مساراً آخر.',
    balanceLow: 'رصيد المحفظة غير كافٍ.',
    routeA: 'المسار A',
    routeB: 'المسار B',
    now: 'الآن',
    lecture: 'محاضرة 10:50',
    reserve: 'احجز',
    reserved: 'تم دفع الحجز وحفظه.',
    alreadyBooked: 'لديك حجز قادم بالفعل.',
    upcoming: 'رحلة قادمة',
    cancelBooking: 'إلغاء',
    startPrepaid: 'ابدأ المدفوعة',
    refund: 'تمت إعادة المبلغ إلى المحفظة',
    activeRide: 'الرحلة جارية',
    simulatedRide: 'رحلة محاكاة',
    reportHill: 'أبلغ عن منحدر',
    pendingReview: 'البلاغ قيد المراجعة',
    reportApproved: 'تم اعتماد البلاغ · +0.75 دينار',
    reportRejected: 'تمت المراجعة · بدون رصيد',
    continueRide: 'تابع',
    gentlerDetour: 'استخدم تحويلاً ألطف',
    detourOn: 'التحويل الألطف مفعل',
    detourActivated: 'تم تفعيل التحويل الألطف.',
    howWasIt: 'انتهت الرحلة. كيف كانت؟',
    smooth: 'سلسة',
    weak: 'ضعيفة على المنحدر',
    broken: 'عطل / إطار مثقوب',
    savedSmooth: 'حُفظت الرحلة في رحلاتي.',
    savedBroken: 'شكراً. تم إيقاف هذا السكوتر.',
    done: 'تم',
    noTrips: 'ستظهر رحلاتك المكتملة هنا.',
    noTripsSub: 'اطلب سكوتر للبدء.',
    fareDetails: 'تفاصيل الأجرة',
    unlockFee: 'رسوم الفتح القياسية قبل الخصم',
    unlockNotRecorded: 'رسوم الفتح غير مسجلة لهذه الرحلة القديمة',
    totalPaid: 'إجمالي المدفوع',
    perKm: 'متوسط المدفوع لكل كم',
    distanceMissing: 'المسافة غير مسجلة لهذه الرحلة',
    estSavings: 'التوفير التقديري مقارنة بالسيارة',
    estSavingsNote: 'تقدير تجريبي من الأجرة والمسافة المسجلة. سعر السيارة يفترض ازدحاماً وليس تعرفة رسمية من هيئة النقل.',
    skippedTrips: 'رحلات قديمة بلا مسافة غير محتسبة',
    passport: 'جواز السكوتر',
    unit: 'الوحدة',
    lastDrop: 'آخر موقف',
    info: 'عن هذا العرض',
    footer: 'محاكاة تجريبية · كيف تعمل',
    loading: 'جارٍ تحميل محفظتك…',
    retryStorage: 'أعد محاولة التخزين',
    points: 'نقاط المكافآت',
    passActivated: 'تم تفعيل بطاقة الجامعة',
    weekly: 'أسبوعية',
    monthly: 'شهرية',
    activate: 'فعّل',
    stations: 'محطات تجريبية',
    close: 'إغلاق',
    setPickup: 'تعيين كانطلاق',
    setDest: 'تعيين كوجهة',
    pickupSet: 'تم تحديث الانطلاق',
    destSet: 'تم تحديث الوجهة',
    tilesOffline: 'الخريطة غير متاحة · تظهر بيانات الشوارع المحفوظة',
    demoPath: 'محطات تجريبية · شوارع محفوظة · تضاريس تقديرية',
    min: 'د',
    endsAt: 'ينتهي عند',
    menu: 'قائمة الحساب',
    myTrips: 'رحلاتي السابقة',
    rewardsBenefits: 'المكافآت والهدايا',
    language: 'اللغة',
    languageValue: 'English',
    back: 'العودة للرحلة',
    schedule: 'حدد موعداً',
    scheduleTitle: 'اختر التاريخ والوقت',
    faster: 'أسرع',
    cheaper: 'أرخص',
    sameTime: 'نفس الوقت',
    sameFare: 'نفس الأجرة',
    notSafe: 'لا يوجد سكوتر آمن لهذا المسار',
    altUnavailable: 'لا يتوفر مسار آخر لهذه الرحلة.',
    simRoute: 'مسار محاكاة · تضاريس تقديرية',
    chooseTime: 'اختر الوقت',
    pastTime: 'هذا الوقت مضى. اختر تاريخاً ووقتاً لاحقاً.',
    timeZone: 'المنطقة الزمنية',
    reviewBooking: 'مراجعة الحجز',
    confirmPay: 'أكّد وادفع مسبقاً',
    prepaidSim: 'حجز مدفوع مسبقاً (محاكاة) · المحفظة تجريبية',
    date: 'التاريخ',
    time: 'الوقت',
    hour: 'الساعة',
    minute: 'الدقيقة',
    edit: 'تعديل',
    timeNotRecorded: 'الوقت غير مسجل',
    assignedUnit: 'السكوتر المخصص',
    unitUnavailable: 'السكوتر المحجوز لم يعد متاحاً. ألغِ لاسترداد المبلغ أو اختر سكوتراً آمناً آخر.',
    noAlternatives: 'لا يوجد سكوتر آمن آخر متاح الآن. يمكنك الإلغاء واسترداد كامل المبلغ.',
    switchTo: 'استخدم',
    reassigned: 'تم تغيير السكوتر. الأجرة ثابتة.',
    startFailed: 'لا يمكن بدء هذا السكوتر بأمان الآن.',
    demoStart: 'تجريبي: يمكن بدء الرحلات المدفوعة في أي وقت',
    distance: 'المسافة',
    fare: 'الأجرة',
    scheduled: 'رحلة مجدولة',
    startDemo: 'ابدأ رحلة تجريبية',
    reserveFailed: 'لم يُحفظ الحجز. تأكد أن الوقت ما زال لاحقاً وأن الأجرة محدثة ومن رصيدك وتوفر السكوتر.',
  },
} as const;

export type CopyKey = keyof (typeof COPY)['en'];

export function useCopy() {
  const { state } = useRider();
  const ar = state.language === 'ar';
  const t = (key: CopyKey) => COPY[state.language][key];
  const align = (ar ? 'right' : 'left') as 'left' | 'right';
  const placeName = (id: PlaceId) => (ar ? campusPlace(id).nameAr : campusPlace(id).name);
  return { t, ar, align, placeName };
}

/** Layout direction props for a container (web uses dir attribute). */
export function dirProps(ar: boolean) {
  return Platform.OS === 'web'
    ? ({ dir: ar ? 'rtl' : 'ltr' } as object)
    : { style: { direction: ar ? ('rtl' as const) : ('ltr' as const) } };
}

export const NUMERIC: TextStyle = {
  writingDirection: 'ltr',
  fontVariant: ['tabular-nums'],
};

/** Isolates numbers, units, currencies and arrows as one LTR run. */
export function Num({ children, style, testID }: { children: React.ReactNode; style?: StyleProp<TextStyle>; testID?: string }) {
  const webDir = Platform.OS === 'web' ? ({ dir: 'ltr' } as object) : {};
  return (
    <Text {...webDir} testID={testID} style={[NUMERIC, style]}>
      {children}
    </Text>
  );
}

export const jod = (value: number) => `${value.toFixed(2)} JOD`;

export function tapFeedback() {
  if (Platform.OS !== 'web') void Haptics.selectionAsync().catch(() => undefined);
}

export function Button({
  label, onPress, variant = 'primary', disabled, testID, icon, style, accessibilityLabel, compact,
}: {
  label: React.ReactNode;
  onPress: () => void;
  variant?: 'primary' | 'ghost' | 'onPurple' | 'outline' | 'purple';
  disabled?: boolean;
  testID?: string;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  compact?: boolean;
}) {
  const c = useColors();
  const bg = {
    primary: c.magenta, purple: c.purple, ghost: c.secondary, onPurple: 'rgba(255,255,255,0.14)', outline: 'transparent',
  }[variant];
  const fg = variant === 'ghost' || variant === 'outline' ? c.slate : c.white;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? (typeof label === 'string' ? label : undefined)}
      accessibilityState={{ disabled: !!disabled }}
      testID={testID}
      disabled={disabled}
      onPress={() => { tapFeedback(); onPress(); }}
      style={({ pressed }) => [
        kit.button,
        compact && kit.buttonCompact,
        { backgroundColor: bg, opacity: disabled ? 0.42 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] },
        variant === 'outline' && { borderWidth: 1, borderColor: c.border },
        variant === 'onPurple' && { borderWidth: 1, borderColor: 'rgba(255,255,255,0.28)' },
        style,
      ]}
    >
      {typeof label === 'string' ? (
        <Text numberOfLines={1} style={[kit.buttonText, compact && kit.buttonTextCompact, { color: fg }]}>{label}</Text>
      ) : label}
      {icon}
    </Pressable>
  );
}

export function Pill({ children, tone = 'neutral' }: { children: React.ReactNode; tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'purple' }) {
  const c = useColors();
  const map = {
    neutral: [c.secondary, c.slateSoft],
    success: [c.successSoft, c.success],
    warning: [c.warningSoft, c.warning],
    danger: [c.dangerSoft, c.danger],
    purple: [c.purpleSoft, c.purple],
  } as const;
  const [bg, fg] = map[tone];
  return (
    <View style={[kit.pill, { backgroundColor: bg }]}>
      <Text style={[kit.pillText, { color: fg }]}>{children}</Text>
    </View>
  );
}

export const kit = StyleSheet.create({
  button: {
    minHeight: 50,
    borderRadius: 16,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  buttonCompact: { minHeight: 44, borderRadius: 14, paddingHorizontal: 12 },
  buttonText: { fontSize: 16, fontWeight: '700', letterSpacing: -0.2 },
  buttonTextCompact: { fontSize: 14 },
  pill: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3, alignSelf: 'flex-start' },
  pillText: { fontSize: 11, fontWeight: '700' },
});
