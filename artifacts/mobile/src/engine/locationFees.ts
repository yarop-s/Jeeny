import { CAMPUS_PLACES, type MapCoordinate } from './journey';
import { metres } from './campusStreets';

/** Configurable demonstration assumptions, NOT official Jeeny policies or zones. */
export const FLEX_LOCATION_DEMO = { stationRadiusM: 35, pickupJod: 0.10, dropoffJod: 0.10 };
export const isApprovedParkingPoint = (point: MapCoordinate) =>
  CAMPUS_PLACES.some((station) => metres(station, point) <= FLEX_LOCATION_DEMO.stationRadiusM);
export function locationFees(pickup: MapCoordinate, dropoff?: MapCoordinate) {
  return {
    pickup: isApprovedParkingPoint(pickup) ? 0 : FLEX_LOCATION_DEMO.pickupJod,
    dropoff: !dropoff || isApprovedParkingPoint(dropoff) ? 0 : FLEX_LOCATION_DEMO.dropoffJod,
  };
}
