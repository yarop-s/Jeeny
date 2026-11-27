# Local presentation fleet

This is a single-provider, single-device rider simulation, not live stock,
dispatch or cross-device reservations. Cached street nodes are not GPS.

## Deterministic seed

The five zones are ASU Main Gate, Shafa Badran, Engineering Gate, Campus Library
and Sports Centre, in that order. Each zone has three verified Pro 600W units:
one at the snapped station node and two at the nearest distinct cached street
nodes at least 35 m apart, within 140 m of that station, and no more than 300 m
away along the supported street network. Sorting uses distance,
latitude, then longitude. The ASU centre keeps legacy identity B (48% battery);
the other fourteen are P01–P14 (80%). Legacy A remains Standard 350W (55%).
Pro health remains 80%, with the original power, grip, thermal and brake limits.
No energy equation, terrain profile or gate threshold is changed.

The pickup limit is **500 m along connected supported streets**, measured from
the chosen pickup to each unit's current saved location. A valid preferred unit
is tried first; other units sort by walking distance then stable unit identity.
All five gates must pass on the requested route before any alternate route is
considered. A detour updates the displayed quote before unlock; prepaid terms
are never repriced. Being near a station does not certify terrain on a new route.

Map markers show individually identified, unheld serviceable units within the
pickup limit. Change the pickup to see another zone's nearby reserves. Overlapping
marker labels are spread with leader lines to their unchanged actual locations.
Available
does not mean eligible under every rider/weather/route combination. Grounded,
reserved, requesting, assigned and active units are not available markers.
The active vehicle has its own moving marker. Passports distinguish these states.

## Parking

Identified units are counted by the existing derived parking inventory, never
by incrementing counters. Background scooters are anonymous and exclude this
fleet. Zone B's anonymous count is three (rather than four), replacing one
anonymous scooter with its new identified centre unit. Capacity remains A=6,
B=5, C=4. Nearby roadside reserve nodes outside a parking polygon do not occupy
that zone. Grounded/held parked units still physically occupy their spaces;
the active unit does not. Reset clears position overrides, restoring this same
derived seed occupancy without duplicate arrivals.

## Saved state and reset

Legacy A/B identities, receipts, paid booking terms, grounding and saved
locations survive hydration. New seed units are additive. Optional per-unit
overrides supply current batteries and specifications; every rider assessment
reads the same merged current fleet. This does not introduce per-ride depletion.

**Reset demo** is in the account menu / About sheet. The confirmation discloses
that it restores seed positions, batteries, serviceability, parking and holds,
clears bookings, reports/incidents, trip history, passes, rewards and claims,
and restores the initial 3.25 JOD simulated wallet (not a real refund).
It restores ASU → Shafa, route A, instant mode, no walking/free ride/pass.
Language, rider weight, weather and rush-hour selection remain unchanged.
Wet weather can therefore still fail route A after reset.

Reset is forbidden while requesting, evaluating, assigned or active, with a
second guard inside the serialized persistence transition. One storage snapshot
is saved before any replacement is exposed; failure preserves the previous
snapshot and reports an actionable storage error. Repeated reset taps are
locked. Request callbacks must match both request identity and evaluating
status, and recompute availability and all gates in the committed transition.
