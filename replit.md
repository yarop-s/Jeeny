# Jeeny TerrainFit

A bilingual rider-only campus scooter simulation with offline route matching, five safety gates, wallet-backed bookings, and local trip history.

## Run & Operate

- `pnpm --filter @workspace/mobile run dev` — managed Expo preview workflow
- `pnpm --filter @workspace/mobile exec tsc --noEmit` — check the mobile app
- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `artifacts/mobile/app/index.tsx` and `components/rider/` — light-mode rider screens and native modal sheets
- `artifacts/mobile/src/engine/physics.ts` — slide-reference energy equations and all five safety gates
- `artifacts/mobile/src/engine/terrain.ts` — geometry-bound elevation samples, signed grades, provenance, and map/safety terrain metrics
- `artifacts/mobile/src/state/RiderContext.tsx` — AsyncStorage-backed rider state, fare calculation, bookings, rewards, and ride lifecycle
- `artifacts/mobile/components/CampusMap.tsx` — interactive geographic map with OpenStreetMap raster tiles and bundled reference streets as an offline fallback
- `artifacts/mobile/constants/colors.ts` — Jeeny palette

## Architecture decisions

- Presentation inventory, matching radius, migration and destructive reset baseline are documented in `artifacts/mobile/docs/presentation-fleet.md`. Keep all assessments on the shared current-fleet view; availability is local simulation only, never live dispatch or cross-device locking.

- The mobile experience is deliberately frontend-only: it does not need a server, live maps, login, or payment provider.
- All wallet and vehicle behavior is a local simulation, not a real charge, reservation, or vehicle certification.
- New ride fares use one shared distance-based quote. Existing trip fares and prepaid bookings retain their recorded price; unknown historical unlock fees and distances remain unknown.
- Rider distance is read-only and measured from the cached street polyline. Unconnected routes are unavailable, never replaced by straight lines. Five station locations are demo data, snapped to the cached network, not official Jeeny inventory.
- Store the complete measured route with each new quote and trip. Pre-confirmation recovery requotes the actual detour before Start; post-charge safety detours retain the confirmed fare and say so explicitly.
- The route profile models Route A's climb as 400 m at 8%, and Route B's as 600 m at 5%; the rest is flat. Walk & Save bypasses the entire modeled steep segment.
- Only covered ASU demo edges inherit those modeled elevations. Other cached streets have geometry, not measured elevation: show unknown terrain in gray and fail terrain-dependent eligibility closed. No elevation provider/key is required.
- Direction swaps reverse elevation samples, not just ascent totals. Future slope gates include descents and wet grip. Recovery keeps the travelled geometry/profile, joins its own connected alternate profile, and preserves the already-confirmed fare.
- Build scripts respect the managed `PORT`. For a workspace shell build, supply `PORT` and `BASE_PATH`; `EXPO_STATIC_BUILD_DIR=../../generated-artifacts/terrainfit-static` keeps native verification output outside source.
- Peak power uses a controlled 10 km/h climbing speed and the same rolling resistance model as trip energy; this is a modeled assumption, not a certified motor curve.

## Product

- English-first UI with a saved Arabic toggle and mirrored rider controls.
- Light mode only: white header and existing map palette; solid selected-tab purple booking cards, white prominent fares/names, lavender secondary details/actions, magenta Request action, and soft mint positive-savings pills.
- Scooter-only Instant/Route matching, measured Route A/B comparison, selected future-time reservations, and read-only My Trips with report submission.
- Simulated destination/free rides, confirmed flexible-location fees and drop-off changes, smooth map movement, and persisted scooter endpoints.
- Reports remain pending without authenticated staff confirmation. Rider screens and context expose no incident review, telemetry verification, or maintenance/release controls. FleetOS is not implemented in this workspace; do not claim local reports are synchronized.
- Campus Pass savings, reward claims, terrain quiz, and scooter passports.

## Gotchas

- Do not add native map or heavy chart packages; use SVG. Additional app libraries are restricted to Expo packages, AsyncStorage, SVG, and lucide-react-native.
- Do not add fleet dashboards or AI X-Ray screens, fake phone frames, or device-status decorations.
- Keep monetary state changes single-shot and check eligibility again before starting prepaid rides.
- Keep both main ride modes non-scrolling; move complex confirmations into short secondary steps. Flexible-location amounts and station boundaries are configurable demo assumptions, never official Jeeny policy.
- The map consumes remaining main-screen height, yielding space to Route's controls. Map interaction never expands the inline surface; single-finger pan and pinch stay inside it. Header and destination remain anchored across modes.
- Native exports go in `/generated-artifacts/`, excluded from Git and publication.
- Campus map controls, draft confirmation, editable A/B/C parking fixtures, occupancy rules, and verification limits are documented in `artifacts/mobile/docs/campus-map.md`. Parking is local and simulated; it does not grant staff approval or reinterpret the legacy operator-deficit reward.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
