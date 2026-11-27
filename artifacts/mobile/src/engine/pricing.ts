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

export interface FareComparison {
  carJod: number;
  differenceJod: number;
  percent: number;
}

/** Informational demo only: the congestion allowance is illustrative, not a tariff. */
export function compareCarFare(distanceKm: number, scooterTotalJod: number): FareComparison | null {
  if (!Number.isFinite(distanceKm) || !Number.isFinite(scooterTotalJod) ||
      distanceKm < 0 || scooterTotalJod < 0) return null;
  const carJod = roundJod(Math.max(1.10, 0.48 + 0.38 * distanceKm + 0.086));
  const scooterJod = roundJod(scooterTotalJod);
  if (!Number.isFinite(carJod) || !Number.isFinite(scooterJod)) return null;
  const differenceJod = roundJod(carJod - scooterJod);
  const percent = Math.round(differenceJod / carJod * 100);
  if (!Number.isFinite(percent)) return null;
  return { carJod, differenceJod, percent: percent === 0 ? 0 : percent };
}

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
