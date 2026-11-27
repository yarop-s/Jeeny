# Genuine running-app evidence

Captured 27 November 2026 from the current Expo artifact, root route `/`, in a fresh isolated browser context at **440×956**. Captures are PNG conversions of session JPEG frames; they are genuine UI pixels, not generated screens. No source, fleet fixtures or creator storage was changed. Reset demo was not used. No request, booking or payment was started.

## Inputs and observations

| State | Directly observed |
|---|---|
| Initial Instant | ASU Main Gate → Shafa Badran, wallet 3.25 JOD; Pro 600W B recommended, 40% at arrival, 2 min away, fare 0.54 JOD |
| Ride conditions | 75kg, Dry default; −5/+5kg steppers and Dry/Wet controls in Account → About this demo |
| Dry Route tab | A: 1.55km / 5.2min / 0.54JOD. B: 1.56km / 5.2min / 0.54JOD. Both eligible; “Same fare and time on both routes” |
| Passport B | Pro 600W, Unit B, Guardian, 48% charge, simulated availability, 0 rides, modeled values not live telemetry |
| Passport A | Standard 350W, Unit A, City, 55% charge, simulated availability |
| Wet Route tab at 75kg | A disabled with “No safe scooter on this route”; B remains eligible. Same displayed fares/times as dry. Instant still recommends B |

The car comparison shows 1.16 JOD and “You save 53%,” but its price-info sheet explicitly says it is illustrative, not an official tariff or actual Jeeny quote. These pixels remain in the genuine full screenshot but are **not evidence of validated savings** and are not a spoken pitch claim.

## Evidence files

`public/evidence/` contains:

1. `01-instant-dry-75kg-scooterB-recommendation.png`
2. `02-route-tab-dry-75kg-routeA-routeB-both-eligible.png`
3. `03-scooter-passport-B-pro600w-unit-B.png`
4. `04-ride-conditions-wet-75kg.png`
5. `05-route-tab-wet-75kg-routeA-no-safe-routeB-eligible.png`

Slide 4 displays the full Instant screenshot and enlarged unaltered crops from 02/05. Cropping isolates the route decision; captions distinguish it from source inference. The app truncates the unavailable message visually; the caption supplies its observed full label. No screenshot is claimed to prove an unobserved completed ride.

## Reproduction — ordinary UI only

1. Open the running mobile artifact in a separate fresh browser profile. Do not clear or reset the creator's data.
2. Confirm English, ASU Main Gate → Shafa Badran, 75kg and Dry. If not available without altering existing records, use captured evidence.
3. Open Route: observe both options and equal displayed fare/time.
4. Account menu → About this demo. Choose Wet; Close.
5. Open Route: A is disabled; B is still eligible.
6. Do not attempt to force-click disabled A. Stop here; do not create a transaction.

This sequence is reproducible in the captured seed state, not a guarantee about a user's later modified local fleet.

## What the source explains — not visible UI proof

The canonical modeled Route A climb reaches 8%; B reaches 5%. Pro B's grade cap is 10% dry / 7% wet; Standard A's is 6% dry / 5% wet. Route A therefore exceeds both profiles' wet caps. This agrees with the captured unavailable result.

The UI does **not** show these slope percentages or the individual gate verdicts. Passports contain no per-route gate explanations. No direct Standard-A-versus-Pro-B gate contrast was observed. The meaningful observed contrast is **the route decision under dry versus wet**, with Pro B's identity independently observed.

## Gaps and limits

- No booking, assignment, ride progression, completion, trip-history or redemption was exercised. Their implementation is code-audited only.
- Clicking map markers did not open passports in this test; accessible “Open passport” controls did.
- Price-info was not the conditions sheet; ride conditions are in About this demo.
- The isolated context ended wet at 75kg. Creator records were untouched.
- “Safety checks run by operator” in a passport is prototype copy, not proof of an operator or hardware inspection.
- Gate-reason presentation is a product gap. The deck explains the code without pretending the UI already does.
