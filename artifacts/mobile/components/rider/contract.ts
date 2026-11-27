import { previewDropOff, useRider, type RiderState } from '@/src/state/RiderContext';
import type { FareQuote } from '@/src/engine/pricing';

export type ReportCategory = 'steep-hill' | 'weak-scooter' | 'brakes' | 'flat-tire' | 'other';
export const REPORT_CATEGORIES: ReportCategory[] = ['steep-hill', 'weak-scooter', 'brakes', 'flat-tire', 'other'];
export type FareQuoteX = FareQuote;
export type StateX = RiderState;
export type RideX = RiderState['ride'];
export type DropOffPreview = NonNullable<ReturnType<typeof previewDropOff>>;
export const totalOf = (quote: FareQuote) => quote.fareJod;
export const sx = (state: RiderState) => state;
export const rx = (ride: RiderState['ride']) => ride;
export const previewDropOffX = previewDropOff;
export const useRiderX = useRider;
