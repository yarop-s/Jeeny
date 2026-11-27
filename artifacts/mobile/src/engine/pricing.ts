export interface FareQuote {
  distanceKm: number;
  minutes: number;
  unlockFeeJod: number;
  standardFareJod: number;
  fareJod: number;
  passDiscount: boolean;
  walkDiscount: boolean;
  pickupFlexFeeJod?: number;
  dropoffFlexFeeJod?: number;
  passDiscountJod?: number;
  walkDiscountJod?: number;
  rideFareJod?: number;
}
export const roundJod = (amount: number) => Math.round((amount + Number.EPSILON) * 100) / 100;
export function calculateFare(distanceKm: number, passDiscount = false, walkDiscount = false, fees: { pickup?: number; dropoff?: number } = {}): FareQuote {
  const minutes = distanceKm / 18 * 60;
  const standardFareJod = roundJod(0.15 + 0.075 * minutes);
  const discounted = roundJod(standardFareJod * (passDiscount ? 0.6 : 1) * (walkDiscount ? 0.7 : 1));
  const pickupFlexFeeJod = fees.pickup ?? 0;
  const dropoffFlexFeeJod = fees.dropoff ?? 0;
  const fareJod = roundJod(discounted + pickupFlexFeeJod + dropoffFlexFeeJod);
  return {
    distanceKm, minutes, unlockFeeJod: 0.15, standardFareJod, fareJod,
    passDiscount, walkDiscount,
    pickupFlexFeeJod, dropoffFlexFeeJod, rideFareJod: discounted,
    passDiscountJod: roundJod(standardFareJod - roundJod(standardFareJod * (passDiscount ? 0.6 : 1))),
    walkDiscountJod: roundJod(roundJod(standardFareJod * (passDiscount ? 0.6 : 1)) - discounted),
  };
}
