# TerrainFit feature and claim audit

## Source inventory and precedence

Audit date: 27 November 2026. No mobile product files or stored creator records are to be changed.

| Source | Inspection | Authority / use |
|---|---|---|
| Official pasted JUDGES’ SCORECARD | Full text, six categories and exact scale | Governs evidence and final mock scoring |
| Two critical-update texts | Full text | Current app > earlier submission/decks; rubric > generic pitch framework |
| Original task text | Full supplied outline and palette | Eight-slide order, brand, team names, deliverables; superseded technical/survey claims rejected |
| TerrainFit_Replit_Upload_Files ZIP | Listed before isolated extraction; 5 entries | Contains HTML, logo, campus clip, ten-page submission PDF; no workbook |
| TerrainFit_Unexpected_Submission.pdf | All ten pages extracted; visual montage inspected | Project context, proposed pilot and ask; AI/FleetOS aspirational claims are not current functionality |
| Opportunities_Ahmad_Al_Saif PDF | All 13 rendered pages inspected because text was garbled | General opportunity/resources talk, platform lists, Arabic closing poetry/contact QR; not an official track brief or timing rule |
| 50_Pitching_Skills PDF | All 56 pages extracted; relevant hook, demo, timing and Q&A guidance reviewed | Presentation guidance only; no local evidence; generic investor advice does not supersede scorecard |
| TerrainFit_4min_Clean_Pitch PDF | All 6 pages extracted and visual montage inspected | Old survey claims, conceptual screens and outdated readiness wording excluded |
| TerrainFit_Competition_Pitch_4min PPTX | Imported as reference, all 7 slide texts audited | Wrong video placement, survey claims and old pilot promises not carried forward |
| TerrainFit_Pitch_Final_Judges PPTX | Imported as reference, all 6 slide texts audited | Accelerated clip and unsupported statistics rejected |
| TerrainFit_Pitch_Refined PPTX | Imported as reference, all 6 slide texts audited | 2× video, generalized rental comparisons and survey claims rejected |
| TerrainFit_4_Minute_Pitch PPTX | Imported as reference, all 6 slide texts audited | Useful rider-first framing; no official timing authority |
| Supplied logo / PNG | Original archive logo visually inspected against supplied image | Use original pixels, not a redrawn mark |
| Original supplied MP4 | ffprobe: H.264 + AAC, 960×944, 24 fps, 29.080 seconds; poster extracted | Full local embedding on slide 5; not app-operation footage |
| Current source and running Expo app | Engine/state/screens audited, bounded isolated runtime capture | Product truth; runtime report distinguishes observations from source inference |

Duplicate PDF uploads were also extracted; their repeated text adds no independent evidence. The archive HTML was read as a historical reference, never used for product screenshots.

No independent official competition time limit was found. Use “MOBILITY × AI HACKATHON | FROM IDEA TO DEMO” from the scorecard. “JEENY NEXT STOP 2026” is supported by the team submission, not independently established organizer timing material.

## Feature / claim ledger

Paths below are relative to `artifacts/mobile/`. A code finding is not automatically a runtime observation.

| Feature / claim | Source evidence location | Implementation status | Runtime evidence / inclusion decision |
|---|---|---|---|
| English/Arabic rider UI | `app/index.tsx`, `components/rider/kit.tsx` | Implemented, local saved language | Include “bilingual rider prototype”; do not claim native accessibility certification |
| Instant and Route screens | `app/index.tsx`, `RideCards.tsx` | Implemented rider UI | Show real runtime screens; no operator UI |
| Pickup/destination, cached connected routing | `engine/journey.ts` `journeyRoute`, `campusStreets.ts` | Implemented local street graph, no live router | Show supported ASU→Shafa example; not turn-by-turn navigation |
| Geometry-measured distance | `journey.ts`, `terrain.ts` | Implemented current polyline lengths | Use observed distance, not legacy 1.2/1.8 km benchmark constants |
| A/B modeled hills | `journey.ts` canonical profiles; `terrain.ts` `modeledClimb` | A has modeled 400m at 8%; B 600m at 5%; rest flat on covered edges | Clearly modeled, not surveyed topography |
| Missing terrain | `terrain.ts` `alignTerrain`, `physics.ts` `routeTerrain` | Unsupported/missing/unreliable elevation withholds terrain-dependent passes | Explain fail-closed behavior; no invented elevation |
| Energy calculation | `physics.ts` `calculateTripEnergyWh` | Deterministic climb + interpolated rolling load, divided by 0.75, +0.4Wh; 360Wh nominal pack with health/charge | Include physics-informed, not a calibrated predictive model |
| Five eligibility gates | `physics.ts` `assessScooter` | All five must pass | Explain exact gates below; labels saying “verified” are fixture assumptions |
| Nearby vehicle ordering | `fleet.ts` `nearbyFleet`, rider `model.ts` | Available units within 500m connected-network walking distance; preferred unit if usable, then proximity and stable ID; first eligible | “Filter before proximity selection”; NOT global or AI optimization |
| Seed inventory | `physics.ts` `SCOOTERS` | 16 simulated units: Standard A, Pro B and 14 Pro reserves, five demo zones | Do not describe current fleet as just two scooters; show only relevant units |
| Walk & Save | `journey.ts` `walkingJourney`, `RideCards.tsx` `WalkAction` | Can remove modeled unsafe prefix; offered only if remaining supported route has passing unit | Do not promise every unavailable route gets a viable walk/ride option |
| Request, assignment, start, ride progression | `state/RiderContext.tsx`, `services/terrainfitRepository.ts` | Local mock assignment with eligibility recheck; simulated movement | Include in spoken evidence only if runtime observed; screenshots before request do not prove completed ride |
| Wallet, fare and booking | `RiderContext.tsx`, `pricing.ts`, `ScheduleModal.tsx` | Local simulated wallet, frozen paid terms, future reservations | No actual payments, fleet lock across devices or guaranteed timed dispatch |
| Trips and reports | `TripsPanel.tsx`, `ReportModal.tsx`, repository | Saved locally; rider reports remain pending without authenticated staff confirmation | Describe as source-implemented, not independently observed unless captured |
| Passes, rewards, quiz, passports | `Sheets.tsx`, `RiderContext.tsx` | Implemented local simulation | Secondary features in audit, not pitch distraction; no real redemption |
| Parking / flexible locations | `parking.ts`, `locationFees.ts`, `ParkingModal.tsx` | Local geometry, demo capacities/fees, confirmed finish choices | No legal parking authorization or operator approval |
| Car fare comparison | `pricing.ts` `compareCarFare` | Illustrative local estimate | Do not use on-screen percentage as validated savings or official Jeeny tariff |
| Map and offline behavior | `CampusMap.tsx`, `assets/data/asu-map.json` | Bundled roads/route computation; OSM raster tiles need internet and may fail | Offline fallback is screenshots/PDF; do not promise downloaded basemap |
| Persistent local history | repository `localTerrainFitRepository`, `persistTransition` | AsyncStorage, persist before wallet transitions | No cloud sync, production backend or cross-device record sharing |
| AI / ML / telemetry | Engine and repository inspection | No trained model, inference service, live Jeeny telemetry/dispatch | Explicitly omit AI-powered, predictive ML and live dispatch claims |
| FleetOS | Current rider app and docs | Not implemented | Future operator hypothesis only |
| Voltage sag / thermal dynamics / braking physics | `physics.ts` | No voltage-sag solver; thermal threshold and brake boolean only | Do not reuse submission’s more expansive engineering claims |
| Survey demand percentages | Workspace and ZIP search: no original workbook | Unverifiable | Omit 102 / 81.4% / 22.5% / 75.5% as evidence; do not reverse-engineer counts |
| Pilot / business / adoption | Team proposal only | Not approved or validated | Explicit hypotheses, no partner agreement, market size, revenue or impact result |

## Five gates, precisely

1. **Zone + permit:** fixture `zonePermit` and connected route availability. This is not legal clearance.
2. **Grade + wet grip:** known terrain; maximum absolute climb/descent no greater than weather-dependent model cap.
3. **20% battery reserve:** available energy minus modeled trip energy must preserve 20% of health-adjusted usable pack capacity, not 20% of starting charge.
4. **Peak motor power:** known terrain, fixture specifications flag, and modeled peak demand no greater than motor W. Controlled climbing speed is assumed 10 km/h; this is not a dynamometer curve.
5. **Thermal + brakes:** known terrain, motor temperature ≤65°C, and brakes-ok fixture. No measured thermal prediction or certified stopping-distance model.

`specificationsVerified`, `brakesOk`, permit and temperature values are **demo assumptions**, not independently verified hardware specifications or real permissions.

## Explicit exclusions from final pitch

No trained AI, autonomous dispatch, live vehicle data, safety certification, implemented FleetOS, guaranteed availability, global constrained optimizer, validated tariff, verified survey demand, customer traction, emissions reduction, or partner endorsement.

## Historical HTML reference

The archive `terrainfit_demo.html` is historical evidence of the initial idea. Its conditional profiles and manual model-verification switches are not the current rider application. Current screenshots must come from the running Expo artifact.
