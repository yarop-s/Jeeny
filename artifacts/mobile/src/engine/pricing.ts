export interface FareQuote {
  distanceKm: number;
  minutes: number;
  unlockFeeJod: number;
  standardFareJod: number;
  fareJod: number;
  carEstimateJod: number;
  savingsJod: number;
  savingsPercent: number;
  passDiscount: boolean;
  walkDiscount: boolean;
}
export const roundJod = (amount: number) => Math.round((amount + Number.EPSILON) * 100) / 100;
export function carEstimate(distanceKm: number) {
  return roundJod(Math.max(1.10, 0.48 + 0.38 * distanceKm + 0.086));
}
export function calculateFare(distanceKm: number, passDiscount = false, walkDiscount = false): FareQuote {
  const minutes = distanceKm / 18 * 60;
  const standardFareJod = roundJod(0.15 + 0.075 * minutes);
  const fareJod = roundJod(standardFareJod * (passDiscount ? 0.6 : 1) * (walkDiscount ? 0.7 : 1));
  const carEstimateJod = carEstimate(distanceKm);
  const savingsJod = roundJod(carEstimateJod - fareJod);
  return {
    distanceKm, minutes, unlockFeeJod: 0.15, standardFareJod, fareJod,
    carEstimateJod, savingsJod, savingsPercent: Math.round(savingsJod / carEstimateJod * 100),
    passDiscount, walkDiscount,
  };
}
