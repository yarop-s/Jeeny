import React from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Award, BatteryMedium, Check, Info, MapPin, ShieldCheck, Ticket, Wrench, X } from 'lucide-react-native';
import { useColors } from '@/hooks/useColors';
import { SCOOTERS, assessScooter } from '@/src/engine/physics';
import { campusPlace } from '@/src/engine/journey';
import type { PlaceId } from '@/src/engine/journey';
import { hasActivePass, plannedRoute, useRider } from '@/src/state/RiderContext';
import { Button, Num, Pill, dirProps, jod, useCopy } from './kit';

export type SheetKind = 'pass' | 'rewards' | 'passport' | 'info' | null;

export function RiderSheet({ kind, passportId, onClose, notify, reducedMotion }: {
  kind: SheetKind; passportId: string; onClose: () => void; notify: (m: string) => void; reducedMotion: boolean;
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { t, ar, align } = useCopy();
  const title = kind === 'pass' ? t('campusPass') : kind === 'rewards' ? t('rewards') : kind === 'passport' ? t('passport') : t('info');
  return (
    <Modal visible={kind !== null} transparent animationType={reducedMotion ? 'none' : 'slide'} statusBarTranslucent onRequestClose={onClose}>
      <View style={[styles.backdrop, { backgroundColor: c.scrim }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t('close')} />
        <View {...dirProps(ar)} style={[styles.sheet, { backgroundColor: c.background, paddingBottom: Math.max(18, insets.bottom + 10) }, Platform.OS !== 'web' && { direction: ar ? 'rtl' : 'ltr' }]}>
          <View style={[styles.handle, { backgroundColor: c.border }]} />
          <View style={styles.head}>
            <Text accessibilityRole="header" style={[styles.title, { color: c.slate, textAlign: align }]}>{title}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={t('close')} testID="sheet-close" hitSlop={10} onPress={onClose} style={[styles.close, { backgroundColor: c.secondary }]}>
              <X size={18} color={c.slate} />
            </Pressable>
          </View>
          <ScrollView showsVerticalScrollIndicator contentContainerStyle={styles.body}>
            {kind === 'pass' ? <PassContent notify={notify} /> : null}
            {kind === 'rewards' ? <RewardsContent notify={notify} /> : null}
            {kind === 'passport' ? <PassportContent id={passportId} /> : null}
            {kind === 'info' ? <InfoContent /> : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function Card({ children, tint }: { children: React.ReactNode; tint?: string }) {
  const c = useColors();
  return <View style={[styles.card, { backgroundColor: tint ?? c.card, borderColor: c.border }]}>{children}</View>;
}

function Bullet({ children }: { children: React.ReactNode }) {
  const c = useColors();
  const { align } = useCopy();
  return (
    <View style={styles.bullet}>
      <Check size={15} color={c.success} />
      <Text style={[styles.text, styles.flex, { color: c.slateSoft, textAlign: align }]}>{children}</Text>
    </View>
  );
}

export function PassContent({ notify }: { notify: (m: string) => void }) {
  const c = useColors();
  const { t, ar, align } = useCopy();
  const { state, buyPass } = useRider();
  const active = hasActivePass(state);
  const buy = async (type: 'weekly' | 'monthly') => {
    const ok = await buyPass(type);
    if (ok) notify(t('passActivated'));
    else if (state.walletJod < (type === 'weekly' ? 1.25 : 2.45)) notify(t('balanceLow'));
  };
  const expiry = state.passExpiresAt ? new Date(state.passExpiresAt) : null;
  return (
    <>
      <View style={[styles.hero, { backgroundColor: c.purple }]}>
        <Ticket size={22} color={c.white} />
        <Text style={[styles.heroTitle, { color: c.white, textAlign: align }]}>{ar ? 'وفّر 40٪ على كل رحلة' : '40% off every scooter ride'}</Text>
        <Text style={[styles.text, { color: c.onPurpleMuted, textAlign: align }]}>
          {ar ? 'مثال 1.2 كم: ' : 'Example 1.2 km: '}<Num style={{ color: c.white, fontWeight: '700' }}>0.45 JOD → 0.27 JOD</Num>
        </Text>
        {active ? <Pill tone="success">{`${t('member')}${expiry ? ` · ${expiry.toISOString().slice(0, 10)}` : ''}`}</Pill> : null}
      </View>
      <Card>
        <Text style={[styles.label, { color: c.mutedForeground, textAlign: align }]}>{ar ? 'المزايا' : 'BENEFITS'}</Text>
        <Bullet>{ar ? 'خصم 40٪ على الأجرة القياسية لكل رحلة سكوتر.' : '40% off the standard fare on every scooter ride.'}</Bullet>
        <Bullet>{ar ? 'يجمع مع خصم امشِ ووفّر 30٪ عند توفره.' : 'Stacks with the 30% Walk & save discount when offered.'}</Bullet>
        <Bullet>{ar ? 'ينطبق على الحجوزات المسبقة المجدولة.' : 'Applies to scheduled prepaid reservations.'}</Bullet>
        <Bullet>{ar ? 'شارة العضوية تظهر في رأس الصفحة.' : 'Membership badge shown in your rider header.'}</Bullet>
        <Bullet>{ar ? 'الرحلات المطلوبة قبل الاشتراك تحتفظ بسعرها الأصلي.' : 'Rides requested before you subscribe keep their original price.'}</Bullet>
        <Bullet>{ar ? 'لا يوجد خصم لوقت الذروة في هذا العرض.' : 'No rush-hour discount in this demo.'}</Bullet>
      </Card>
      {[['weekly', 1.25, ar ? '7 أيام' : '7 days'], ['monthly', 2.45, ar ? '30 يوماً' : '30 days']].map(([type, price, len]) => (
        <View key={type as string} style={[styles.option, { backgroundColor: c.card, borderColor: c.border }]}>
          <View style={styles.flex}>
            <Text style={[styles.optionTitle, { color: c.slate, textAlign: align }]}>{t(type as 'weekly' | 'monthly')} · {len as string}</Text>
            <Num style={[styles.optionPrice, { color: c.purple }]}>{jod(price as number)}</Num>
          </View>
          <Button compact testID={`buy-${type as string}-pass`} label={t('activate')} disabled={active} onPress={() => void buy(type as 'weekly' | 'monthly')} />
        </View>
      ))}
      <Text style={[styles.small, { color: c.mutedForeground, textAlign: align }]}>{ar ? 'مدفوعات محفظة تجريبية فقط.' : 'Demo wallet payment only. No real charge.'}</Text>
    </>
  );
}

export function RewardsContent({ notify }: { notify: (m: string) => void }) {
  const c = useColors();
  const { t, ar, align, placeName } = useCopy();
  const { state, claimDeficitReward, claimParkingReward, confirmParking, answerQuiz } = useRider();
  return (
    <>
      <View style={[styles.hero, { backgroundColor: c.purple }]}>
        <Award size={22} color={c.white} />
        <Text style={[styles.label, { color: c.onPurpleMuted, textAlign: align }]}>{t('points')}</Text>
        <Num testID="reward-points" style={[styles.heroValue, { color: c.white }]}>{`${state.rewardPoints} pts`}</Num>
      </View>
      <Card>
        <Bullet>{ar ? '+10 لرحلة صعود آمنة مكتملة' : '+10 for a completed eligible hill trip'}</Bullet>
        <Bullet>{ar ? '+5 للوقوف في منطقة معتمدة' : '+5 for an approved parking zone'}</Bullet>
        <Bullet>{ar ? '+10 للإنهاء في منطقة يطلبها المشغّل' : '+10 for finishing in an operator-requested zone'}</Bullet>
        <Text style={[styles.small, { color: c.mutedForeground, textAlign: align }]}>{ar ? 'لا نقاط للسرعة أو المسافة.' : 'Never awarded for speed or distance.'}</Text>
      </Card>
      {state.trips.map((trip) => {
        const broken = trip.feedback === 'broken';
        const zoneClaimed = state.claimedDeficitRideIds.includes(trip.id);
        const parkClaimed = state.claimedParkingRideIds.includes(trip.id);
        return (
          <Card key={trip.id}>
            <Text style={[styles.optionTitle, { color: c.slate, textAlign: align }]}>
              {placeName((trip.destinationId ?? trip.destinationZone) as PlaceId)} · {t('unit')} {trip.scooterId}
            </Text>
            {trip.uphillPoints ? <Pill tone="success">{ar ? '+10 صعود' : '+10 hill trip'}</Pill> : null}
            <View style={styles.rowWrap}>
              <Button compact variant="outline" testID={`claim-zone-reward-${trip.id}`} disabled={!trip.deficitEligible || zoneClaimed || broken} onPress={() => claimDeficitReward(trip.id)} label={zoneClaimed ? (ar ? 'تم الاستلام' : 'Claimed') : (ar ? 'منطقة A · +10' : 'Zone A · +10')} style={styles.flex} />
              <Button compact variant="outline" testID={`${trip.parkingApproved ? 'claim' : 'check'}-parking-reward-${trip.id}`} disabled={broken || parkClaimed} onPress={() => (trip.parkingApproved ? claimParkingReward(trip.id) : confirmParking(trip.id))} label={parkClaimed ? (ar ? 'تم الاستلام' : 'Claimed') : trip.parkingApproved ? (ar ? 'موقف · +5' : 'Parking · +5') : (ar ? 'تحقق من الموقف' : 'Check parking')} style={styles.flex} />
            </View>
            {broken ? <Text style={[styles.small, { color: c.danger, textAlign: align }]}>{ar ? 'الرحلات المتعطلة غير مؤهلة.' : 'Broken rides are not eligible.'}</Text> : null}
          </Card>
        );
      })}
      <Card tint={c.purpleSoft}>
        <Text style={[styles.optionTitle, { color: c.purple, textAlign: align }]}>{ar ? 'المسافة 1.2 كم… هل يختلف الصعود؟' : 'Same 1.2 km, different climb?'}</Text>
        <View style={styles.rowWrap}>
          <Button compact variant="outline" testID="quiz-same-climb" label={ar ? 'الصعود نفسه' : 'Same climb'} onPress={() => { answerQuiz(false); notify(ar ? 'الارتفاع يغيّر الطاقة المطلوبة. حاول مجدداً.' : 'Elevation changes the energy needed. Try again.'); }} style={styles.flex} />
          <Button compact variant="purple" testID="quiz-different-climb" label={ar ? 'صعود مختلف' : 'Different climb'} onPress={() => { answerQuiz(true); notify(state.quizClaimed ? (ar ? 'تم استلام المكافأة سابقاً' : 'Quiz reward already claimed') : (ar ? 'صحيح · +10 نقاط' : 'Correct · +10 points')); }} style={styles.flex} />
        </View>
      </Card>
    </>
  );
}

function PassportContent({ id }: { id: string }) {
  const c = useColors();
  const { t, ar, align } = useCopy();
  const { state, runMaintenanceCheck } = useRider();
  const scooter = SCOOTERS.find((s) => s.id === id) ?? SCOOTERS[0];
  const broken = state.brokenScooterIds.includes(scooter.id);
  const assessment = assessScooter(scooter, plannedRoute(state), state.riderWeightKg, state.weather);
  const pos = state.scooterPositions?.[scooter.id];
  const trips = state.trips.filter((tr) => tr.scooterId === scooter.id);
  const tickets = state.incidents.filter((i) => i.scooterId === scooter.id && i.kind === 'vehicle-maintenance');
  const openTicket = tickets.find((i) => i.status === 'service-required');
  return (
    <>
      <View style={[styles.hero, { backgroundColor: c.purple }]}>
        <Text style={[styles.heroTitle, { color: c.white, textAlign: align }]}>{scooter.name} · {t('unit')} {scooter.id}</Text>
        <View style={styles.rowWrap}>
          <Pill tone={broken ? 'danger' : 'success'}>{broken ? (ar ? 'خارج الخدمة' : 'Grounded') : (ar ? 'جاهز' : 'Ready')}</Pill>
          <Pill tone="purple">{scooter.tier}</Pill>
        </View>
        <View style={styles.rowWrap}>
          <Stat icon={<BatteryMedium size={15} color={c.white} />} value={`${Math.round(scooter.stateOfCharge * 100)}%`} />
          <Stat icon={<ShieldCheck size={15} color={c.white} />} value={`${Math.round(scooter.stateOfHealth * 100)}% SOH`} />
          <Stat icon={<Text style={{ color: c.white, fontWeight: '800', fontSize: 11 }}>W</Text>} value={`${scooter.motorW} W`} />
        </View>
      </View>
      {pos ? (
        <Card>
          <View style={styles.bullet}>
            <MapPin size={15} color={c.purple} />
            <Text style={[styles.text, styles.flex, { color: c.slateSoft, textAlign: align }]}>{t('lastDrop')}: {ar ? campusPlace(pos.placeId).nameAr : campusPlace(pos.placeId).name}</Text>
          </View>
        </Card>
      ) : null}
      <Card>
        <Text style={[styles.label, { color: c.mutedForeground, textAlign: align }]}>{ar ? 'فحوصات السلامة (محاكاة)' : 'SAFETY CHECKS (SIMULATED)'}</Text>
        {assessment.gates.map((gate) => (
          <View key={gate.name} style={styles.gate}>
            <View style={[styles.gateDot, { backgroundColor: gate.passed ? c.success : c.danger }]} />
            <View style={styles.flex}>
              <Text style={[styles.optionTitle, { color: c.slate, fontSize: 13.5 }]}>{gate.name}</Text>
              <Num style={[styles.small, { color: c.mutedForeground }]}>{gate.detail}</Num>
            </View>
          </View>
        ))}
      </Card>
      <Card>
        <Text style={[styles.label, { color: c.mutedForeground, textAlign: align }]}>{ar ? 'السجل' : 'HISTORY'}</Text>
        <Text style={[styles.text, { color: c.slateSoft, textAlign: align }]}>
          <Num>{trips.length}</Num> {ar ? 'رحلة' : 'rides'} · <Num>{tickets.length}</Num> {ar ? 'تذاكر صيانة' : 'maintenance tickets'}
        </Text>
        {openTicket || broken ? (
          <Button compact variant="purple" testID="run-maintenance-check" icon={<Wrench size={15} color="#FFFFFF" />} label={ar ? 'إجراء فحص صيانة تجريبي' : 'Run simulated maintenance check'} onPress={() => runMaintenanceCheck(scooter.id)} />
        ) : null}
      </Card>
      <Text style={[styles.small, { color: c.mutedForeground, textAlign: align }]}>{ar ? 'قيم نموذجية وليست قياساً حياً أو اعتماداً للمركبة.' : 'Modeled values, not live telemetry or vehicle certification.'}</Text>
    </>
  );
}

function Stat({ icon, value }: { icon: React.ReactNode; value: string }) {
  const c = useColors();
  return (
    <View style={[styles.stat, { backgroundColor: 'rgba(255,255,255,0.14)' }]}>
      {icon}
      <Num style={{ color: c.white, fontWeight: '700', fontSize: 13 }}>{value}</Num>
    </View>
  );
}

function InfoContent() {
  const c = useColors();
  const { ar, align } = useCopy();
  const { state, setRiderWeight, setWeather } = useRider();
  const lines = ar ? [
    'هذه محاكاة تجريبية: المحفظة والمدفوعات والحجوزات والبلاغات والمكافآت ليست حقيقية.',
    'المحطات الخمس بيانات تجريبية. شبكة الشوارع من ملف asu-map.json المحفوظ، والمسار محسوب محلياً وليس ملاحة فعلية.',
    'تُقاس المسافة على شبكة الشوارع المحفوظة. الجزء المتقطع للمشي غير مشمول بمسافة السكوتر أو أجرته.',
    'سعر السيارة تقدير تجريبي يفترض ازدحاماً وليس تعرفة رسمية من هيئة النقل البري.',
    'لا توجد بيانات ارتفاع حية؛ قيم الصعود نموذجية.',
    'تُحفظ البيانات على هذا الجهاز فقط. صور الخريطة من OpenStreetMap وتتطلب اتصالاً.',
  ] : [
    'This is a demo simulation. Wallet, payments, bookings, reports and rewards are not real.',
    'The five stations are demo data. Streets come from the bundled asu-map.json; paths are computed locally, not live routing.',
    'Distance is measured along cached streets. The dashed walking section is excluded from scooter distance and fare.',
    'Car prices are demo estimates with an assumed traffic allowance, not official LTRC fares.',
    'No live elevation data. Climb values are modeled.',
    'Data is saved on this device only. Map tiles come from OpenStreetMap and need a connection.',
  ];
  return (
    <Card>
      <Info size={20} color={c.purple} />
      <Text style={[styles.title, { color: c.slate, textAlign: align }]}>{ar ? 'ظروف الرحلة' : 'Ride conditions'}</Text>
      <View style={styles.row}>
        <Button compact variant="outline" testID="weight-decrease" label="−5 kg" onPress={() => setRiderWeight(state.riderWeightKg - 5)} />
        <Num style={{ color: c.slate, fontWeight: '700' }}>{`${state.riderWeightKg} kg`}</Num>
        <Button compact variant="outline" testID="weight-increase" label="+5 kg" onPress={() => setRiderWeight(state.riderWeightKg + 5)} />
      </View>
      <View style={styles.row}>
        <Button compact variant={state.weather === 'dry' ? 'purple' : 'outline'} testID="weather-dry" label={ar ? 'جاف' : 'Dry'} onPress={() => setWeather('dry')} />
        <Button compact variant={state.weather === 'wet' ? 'purple' : 'outline'} testID="weather-wet" label={ar ? 'مبلل' : 'Wet'} onPress={() => setWeather('wet')} />
      </View>
      {lines.map((l) => <Text key={l} style={[styles.text, { color: c.slateSoft, textAlign: align }]}>{l}</Text>)}
      <Text style={[styles.small, { color: c.mutedForeground, textAlign: align }]}>© OpenStreetMap contributors</Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  backdrop: { flex: 1, justifyContent: 'flex-end' },
  sheet: { maxHeight: '88%', borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 18, paddingTop: 8 },
  handle: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, marginBottom: 10 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  title: { fontSize: 22, fontWeight: '800', letterSpacing: -0.5, flex: 1 },
  close: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  body: { gap: 12, paddingBottom: 12 },
  flex: { flex: 1 },
  card: { borderRadius: 20, borderWidth: 1, padding: 14, gap: 9 },
  hero: { borderRadius: 22, padding: 16, gap: 8 },
  heroTitle: { fontSize: 19, fontWeight: '800', letterSpacing: -0.3 },
  heroValue: { fontSize: 30, fontWeight: '800' },
  label: { fontSize: 11.5, fontWeight: '700', letterSpacing: 0.6 },
  text: { fontSize: 14, lineHeight: 20 },
  small: { fontSize: 12, lineHeight: 17 },
  bullet: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 18, borderWidth: 1, padding: 14 },
  optionTitle: { fontSize: 15, fontWeight: '700' },
  optionPrice: { fontSize: 20, fontWeight: '800', marginTop: 2 },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  stat: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 10, paddingHorizontal: 9, paddingVertical: 6 },
  gate: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  gateDot: { width: 9, height: 9, borderRadius: 5, marginTop: 5 },
});
