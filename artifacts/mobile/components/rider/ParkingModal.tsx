import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/hooks/useColors';
import { freeRideQuote, parkingDestination, previewParking, useRider } from '@/src/state/RiderContext';
import type { RideFeedback } from '@/src/state/RiderContext';
import { nearestParkingAlternative, parkingOptions, PARKING_DEMO, type ParkingZoneId } from '@/src/engine/parking';
import { CampusMap } from '@/components/CampusMap';
import { Button, dirProps, jod, useCopy } from './kit';

/** Short, local-only ride-end step. No selection is treated as evidence of arrival. */
export function ParkingModal({ visible, feedback, onClose, notify }: {
  visible: boolean; feedback: RideFeedback; onClose: () => void; notify: (message: string) => void;
}) {
  const { state, travelToParking, finishRide, reportActiveBreakdown, setSimulationPaused } = useRider();
  const { ar, t, align } = useCopy();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const [selected, setSelected] = useState<ParkingZoneId | null>(null);
  const [pending, setPending] = useState(false);
  const destination = parkingDestination(state);
  const options = parkingOptions(state, destination);
  const recommended = options.find((z) => z.usable);
  const chosen = options.find((z) => z.id === selected);
  const preview = selected ? previewParking(state, selected) : null;
  const alternative = chosen?.status === 'full' ? nearestParkingAlternative(state, chosen.accessPoint) : null;
  const movement = preview?.movement;
  const oldTotal = state.ride.paidJod ?? state.ride.fareJod;
  const total = movement ? state.ride.prepaid ? oldTotal : movement.quote.fareJod :
    state.ride.freeRide ? freeRideQuote(state).fareJod : oldTotal;
  const act = async () => {
    if (!selected || pending || !preview) return;
    setPending(true);
    try {
      const ok = movement ? await travelToParking(selected, movement.quote.fareJod) :
        await finishRide(feedback, selected, total);
      if (!ok) { notify(t('actionFailed')); return; }
      if (movement) setSimulationPaused(false);
      setSelected(null); onClose();
      notify(movement ? (ar ? 'تابع المحاكاة إلى الموقف ثم أكّد الوقوف.' : 'Continue the simulation to the zone, then confirm parking.') : t('savedSmooth'));
    } finally { setPending(false); }
  };
  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: c.scrim, justifyContent: 'center', padding: 14, paddingTop: Math.max(insets.top, 24), paddingBottom: Math.max(insets.bottom, 20) }}>
        <View {...dirProps(ar)} accessibilityViewIsModal style={{ maxHeight: '100%', backgroundColor: c.background, borderRadius: 24, padding: 16, gap: 10 }}>
          <Text accessibilityRole="header" style={{ color: c.slate, fontSize: 20, fontWeight: '800', textAlign: align }}>{ar ? 'أكّد الموقف التجريبي' : 'Confirm simulated parking'}</Text>
          <ScrollView contentContainerStyle={{ gap: 10 }}>
            <Text style={{ color: c.slateSoft, textAlign: align }}>{ar ? 'مناطق تجريبية معتمدة لهذا العرض فقط. الأعداد والمواقع محاكاة وليست GPS أو حجزاً أو سياسة رسمية أو اعتماد موظف.' : 'Approved for this demo only. Counts and positions are simulated, not GPS, reservations, official policy or staff approval.'}</Text>
            {!recommended ? <Text accessibilityRole="alert" style={{ color: c.danger }}>{ar ? 'لا موقف متاح قريب ومتصل. لا يمكن تأكيد الوقوف. يمكنك الإبلاغ عن عطل بأمان.' : 'No available nearby connected parking. Parking cannot be confirmed. You can still report a breakdown safely.'}</Text> : null}
            {options.map((z) => (
              <Pressable key={z.id} accessibilityRole="radio" accessibilityState={{ selected: selected === z.id, disabled: !z.usable }} testID={`choose-${z.id}`} disabled={!z.usable}
                onPress={() => setSelected(z.id)} style={{ padding: 12, minHeight: 48, borderWidth: 2, borderColor: selected === z.id ? c.purple : c.border, borderRadius: 12 }}>
                <Text style={{ color: c.slate, fontWeight: '700', textAlign: align }}>{`${ar ? 'موقف' : 'Zone'} ${z.label} · ${z.count}/${z.capacity} · ${z.status === 'full' ? (ar ? 'ممتلئ' : 'Full') : z.status === 'nearly-full' ? (ar ? 'شبه ممتلئ' : 'Nearly full') : (ar ? 'متاح' : 'Available')}${recommended?.id === z.id ? (ar ? ' · مقترح' : ' · Recommended') : ''}`}</Text>
                <Text style={{ color: c.slateSoft, textAlign: align }}>{`${Math.round(z.distanceM)} m · ~${Math.max(1, Math.ceil(z.distanceM / PARKING_DEMO.walkingMetresPerMinute))} ${ar ? 'د مشي تقديري' : 'min approximate walk'}${!z.usable ? (ar ? ' · غير متاح للوقوف' : ' · Unavailable for parking') : ''}`}</Text>
                {z.status === 'full' ? <Text style={{ color: c.purple, textAlign: align }}>{(() => {
                  const alt = nearestParkingAlternative(state, z.accessPoint);
                  return alt ? (ar ? `أقرب بديل متاح: ${alt.label}` : `Nearest available alternative: ${alt.label}`) : (ar ? 'لا بديل متاح قريب' : 'No available nearby alternative');
                })()}</Text> : null}
              </Pressable>
            ))}
            {alternative ? <Text style={{ color: c.purple, textAlign: align }}>{ar ? `أقرب بديل متاح: ${alternative.label}` : `Nearest available alternative: ${alternative.label}`}</Text> : null}
            {chosen?.usable && !preview ? <Text accessibilityRole="alert" style={{ color: c.danger, textAlign: align }}>{ar ? 'لا مسار آمن متصل إلى الموقف. لن يتم نقل السكوتر.' : 'No safe connected route to this zone. The scooter will not be moved.'}</Text> : null}
            {movement ? <>
              <Text style={{ color: c.slate, textAlign: align }}>{ar ? 'أنت خارج الموقف. راجع مسار الشوارع والسعر ثم تابع المحاكاة؛ اختيار المنطقة لا يعني الوصول.' : 'You are outside the zone. Review the connected street route and price, then continue the simulation; selecting a zone does not prove arrival.'}</Text>
              <CampusMap geometry={movement.route.geometry} terrain={movement.route.terrain} walkingGeometry={[]} originId={state.originId} destinationId="CUSTOM"
                destinationPoint={movement.point} scooters={[]} pickMode={null} arabic={ar} disabled height={190}
                labels={{ setPickup: t('setPickup'), setDest: t('setDest'), tilesOffline: t('tilesOffline'), demoPath: t('demoPath'), stations: t('stations'), close: t('close'), outside: t('outsideArea'), recenter: t('recenter') }}
                onScooterPress={() => undefined} onPickStation={() => undefined} />
            </> : null}
            {preview ? <Text style={{ color: c.slate, textAlign: align }}>{`${t('oldTotal')}: ${jod(oldTotal)} → ${t('newTotal')}: ${jod(total)} · Δ ${jod(total - oldTotal)}`}{state.ride.prepaid ? (ar ? ' · السعر المدفوع ثابت' : ' · Prepaid fare unchanged') : ''}</Text> : null}
            <Button testID="confirm-simulated-parking" disabled={!preview || pending} label={movement ? (ar ? 'أكّد السعر وتابع إلى الموقف' : 'Confirm price & ride to zone') : (ar ? 'أكّد أنني ركنت في المحاكاة' : 'Confirm I parked in the simulation')} onPress={() => void act()} />
            <Button testID="parking-breakdown" variant="outline" disabled={pending} label={ar ? 'عطل / توقف آمن دون اعتماد موقف' : 'Breakdown / safe stop without parking approval'} onPress={async () => {
              setPending(true);
              try {
                if (await finishRide('broken', undefined, state.ride.freeRide ? freeRideQuote(state).fareJod : undefined)) {
                  setSelected(null); onClose(); notify(t('savedBroken'));
                } else if (await reportActiveBreakdown()) {
                  setSelected(null); onClose();
                  notify(ar ? 'حُفظ العطل وتوقفت المحاكاة. تسوية الأجرة معلّقة.' : 'Breakdown saved and simulation stopped. Fare settlement is still pending.');
                } else notify(t('actionFailed'));
              }
              finally { setPending(false); }
            }} />
          </ScrollView>
          <Button testID="parking-cancel" variant="outline" disabled={pending} label={t('cancel')} onPress={() => { setSelected(null); onClose(); }} />
        </View>
      </View>
    </Modal>
  );
}
