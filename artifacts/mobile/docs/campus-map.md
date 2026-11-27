# Campus map and simulated parking

This is a local rider demo, not navigation, GPS, a reservation service, official
parking policy, or staff validation. No provider, elevation source, dispatch
service, or fleet-management permissions were added.

## Editable demo fixtures

`src/engine/parking.ts` defines separately typed `parking-A`, `parking-B`, and
`parking-C` identifiers. These are unrelated to route A/B, scooter A/B, and the
legacy operator-deficit reward.

- A is a small rectangle around the **snapped demo ASU gate street node**,
  capacity 6, with 2 anonymous simulated occupants.
- B is around the **snapped demo Shafa street node**, capacity 5, with 4 anonymous
  simulated occupants.
- C is around a **middle node of the supported demo route**, capacity 4, initially
  full with 4 anonymous simulated occupants.
- Rectangles extend ±0.00020 latitude and ±0.00024 longitude around their access
  nodes. They are prototype fixtures, not official campus boundaries.
- Anonymous background counts exclude the two individually modeled scooters.
  Each named scooter contributes at most once using its saved position or seed
  position. The active scooter is excluded while riding; completing approved
  parking saves its new position and zone membership. Grounded/unconfirmed safe
  stops do not claim an approved parking space.

`PARKING_DEMO` contains the editable policy assumptions: nearly full starts at
80% occupancy; full starts at capacity; the nearby radius is 1,000 m. A connected
street path is required. Available candidates are ranked by
`approximateDestinationDistanceM + 300 * count / capacity`; ties use distance,
then stable zone ID. Full and unreachable zones are excluded. Full-zone
alternatives use nearest available distance, not the recommendation score.
Walking estimates use 75 m/min and approximate straight-line distance; they are
not pedestrian routing.

`POINT_SNAP_TOLERANCE_M` in `journey.ts` is 150 m. Free-point drafts snap to the
nearest supported **bundled street node**, consistent with the existing router.
The map explains any movement. Invalid or disconnected points cannot be
confirmed. Geometrically connected streets without authorized modeled terrain
can be selected but cannot bypass the terrain-dependent safety gates.

## Map controls

- Drag pans; two-finger pinch and web wheel zoom about their focal point.
- Instant and Route use one bounded composition, not a page or nested scroll
  container. The map consumes remaining height after safe areas and compact
  cards; gestures never expand it. One-finger drag pans on web and native.
  Secondary screens and confirmation sheets may scroll.
- The selected route has continuous rounded casing over its existing geometry,
  with terrain bands above it (unknown remains gray). An available alternate
  is drawn quietly only from the existing planner's geometry.
- Scooter markers are compact; a first tap reveals the ID and a second tap or
  the callout opens its passport. Pickup, destination, stations and parking
  retain distinct markers.
- The translated demo legend and attribution occupy separate bottom rows;
  the external legend contains exactly three translated climb bands.
- A 6 px drag threshold and post-gesture suppression protect markers and drafts.
  Cancellation also suppresses taps.
- Buttons retain zoom/recenter and open a full-screen map. Inline and expanded
  surfaces share normalized viewport, draft, and callout state. Fullscreen
  is explicit, never a consequence of touching the inline map.
- Web arrow keys pan; plus/minus zoom; Enter/Space or **Choose map centre** offers
  a tap-free point selection alternative. Full-screen focus is trapped and
  restored on close.
- Taps create replaceable drafts; only explicit Confirm invokes the authoritative
  rider transition. Cancel does not change saved journey endpoints or prices.
  Save failures keep point drafts available for retry.
- The first route fits once. Subsequent route changes and simulation ticks do
  not reset the viewport. A change in the bounded map's dimensions (for example,
  switching modes) refits the current geometry to keep endpoints visible.
  Recenter explicitly fits the current route after manual panning.
- Raster tile zoom is integral while viewport zoom is fractional. Bundled street
  geometry is projected only when raster zoom changes; terrain segments retain
  their shared geometry/profile cache. Offline raster failures leave streets,
  zones, markers, routes, and attribution visible.

## Completion and storage

Normal feedback and free-ride ending open the same parking step. The original
requested destination is retained separately from any parking continuation.
Selecting a zone alone never relocates a scooter.

Outside a zone, a safe connected continuation is previewed using the existing
drop-off engine and authorized terrain. The rider must explicitly confirm the
displayed price difference before the simulation continues from its actual
point. Prepaid booking fares remain locked. If no safe continuation exists, the
app says so instead of inventing access or elevation.

Completion rechecks containment, proximity, reachability, capacity, and all five
safety gates inside the serialized save transition. Free usage settlement,
receipt, parking evidence, position, and completion rewards are saved together
before being exposed. Duplicate taps and reloads cannot repeat the transition.
Counts are derived rather than incremented, so arrivals/departures are idempotent.

A breakdown can stop at the actual point without parking approval or safe-trip
rewards. If its final free-ride fare cannot be settled, the rider can still save
a maintenance report and ground the scooter; the simulation stays stopped and
settlement remains explicitly pending. Riders cannot release grounded scooters.

Old trips are not assigned new zone evidence. Existing recorded approvals and
already-earned/claimed rewards remain unchanged; unapproved legacy trips cannot
obtain retrospective approval just from an ASU/Shafa destination name.

## Verification

- `pnpm --filter @workspace/mobile test`: viewport math, parking rules, logo and
  React provider wallet/booking checks.
- `pnpm --filter @workspace/mobile test:rider`: actual provider transitions in the
  deterministic storage/clock harness, including save failures, stale totals,
  full zones, connected continuations, duplicate completion/rewards, departures,
  free settlement, legacy hydration, and successful reload without storage error.
- `pnpm run typecheck`: workspace and mobile checks.
- `PORT=<managed-mobile-port> BASE_PATH=/ EXPO_STATIC_BUILD_DIR=../../generated-artifacts/terrainfit-static pnpm run build`:
  workspace build and iOS/Android production JavaScript bundles/manifests.

Bundle generation is not a physical-device run or an App Store/Play Store build.
Native touch arbitration, pinch feel, VoiceOver/TalkBack, device safe areas,
and offline behavior on physical iOS/Android devices need device verification.
No native simulator or physical device was available for this task.

The completed browser pass verified fare confirmation/start, connected parking
preview without teleportation, actual-endpoint parking, full-zone counts, and
one-trip/wallet/reward persistence after reload. Draft cancellation, invalid-point
feedback, wheel/pan, expanded focus/close, Arabic root direction, and non-scrolling
400×720 / 390×844 layouts were also exercised. The compact toolbar separates
parking and control hit areas; the final focused check opened and closed the full
zone B callout with its nearest alternative.

Keyboard zoom responded correctly to focused-host DOM keyboard events in both
directions. The remote browser driver's native-key command produced no change,
even with the correct host focused; actual physical keyboard delivery therefore
remains unverified. Development Fast Refresh produced context errors during
coordinated edits; cold-loaded final screens rendered without an error boundary.

### Bounded-screen polish verification

The superseding composition was checked in English and Arabic at 375×667,
390×844, and 440×956 (the iPhone 16 Pro Max CSS viewport). Both Instant and Route
keep the destination, map, external legend, comparison and complete booking
actions in view, without page or nested vertical scrolling. Saved screenshots
are under `generated-artifacts/rider-<width>-<language>-<mode>.png`.

Rendered regressions cover route selection, discount recomputation, info-dialog
focus/close, translated legends, compact scooter ID callouts, fullscreen,
single-finger pan and two-finger pinch with stable booking geometry. Provider
checks cover neutral/equal comparisons, pass discounts, unequal route summaries,
exact scheduled times, confirmed totals and single wallet transitions.
The interactive browser journey also reserved, reloaded, refunded, requested,
started and completed a simulated ride, with language switching and passport
access. A focused seeded-browser check verified unavailable-booking alternatives,
keyboard access, reassignment and unchanged prepaid balance.

These are development-web checks only. Physical-device touch feel, native
safe areas, VoiceOver/TalkBack and larger system text were not verified.
App-controlled map labels are translated; place names baked into OpenStreetMap
raster tiles remain in the source tiles' language.
