# Production web review (no publishing)

TerrainFit uses the existing Expo/React Native Web app, not a second web app.
Its browser export is `artifacts/mobile/dist-web`. Native Expo Go production
files continue to belong to `artifacts/mobile/static-build`.

## Build and review

Use Node.js 24 and the pinned pnpm version from the workspace root:

```sh
pnpm install --frozen-lockfile
pnpm --filter @workspace/mobile run build:web
PORT=3000 BASE_PATH=/ pnpm --filter @workspace/mobile run serve
```

Open `http://localhost:3000` on that machine, or its configured sandbox endpoint.
No Replit-specific workflow, publication, account sign-in or database is needed
for this browser review. Browser state is local to its origin: a different port
or preview hostname has a separate simulated wallet and trip history.

Do not use `build` for a browser-only review. It intentionally runs the original
native pipeline first, then adds the browser export:

```text
build -> build:native (unchanged scripts/build.js) -> build:web
```

The existing artifact production command already invokes `build`; artifact
metadata, native domain registration and deployment settings are unchanged.
The native pipeline still needs its deployment-domain configuration and manages
its own Metro process and output cleanup. Use `build:web` for isolated review.

## Serving contract

- Browser `/` serves exported `index.html`, not the Expo Go landing page.
- `GET`/`HEAD` `/` and `/manifest` with `expo-platform: ios|android` return
  native manifests with the Expo protocol headers.
- Native files come from `static-build`; browser files come from `dist-web`.
  Identical paths in both outputs cause an explicit startup error.
- Extensionless routes resolve to their exported HTML. Unknown page requests
  can receive exported not-found HTML with status 404.
- Missing scripts, styles, fonts, images and native URLs never receive an HTML
  fallback. `/api`, `/terrainfit-pitch/` and `/__mockup` remain sibling-owned;
  this server returns 404 for them.
- Missing browser output fails startup with the build command to run.
  Missing native output returns explicit native 404 responses.
- The original Expo Go landing template remains unchanged as a source file.
- Base paths use segment boundaries; root native asset URLs remain supported.
  For a browser export under a prefix, its generated asset URLs must also match
  that hosting configuration.

## Verification

From the workspace root, with the production review server running:

```sh
pnpm --filter @workspace/mobile run test:serve
pnpm --filter @workspace/mobile run typecheck
pnpm --filter @workspace/mobile test
pnpm --filter @workspace/mobile run test:rider
HEADER_TEST_BASE_URL=http://127.0.0.1:3000 pnpm --filter @workspace/mobile run test:header
pnpm --filter @workspace/mobile exec playwright test \
  --config tests/production/playwright.config.ts \
  --project chromium-desktop-1440 --project chromium-mobile-390
```

Install the matching Playwright browser and its OS dependencies when preparing a
new machine. Set `PRODUCTION_BASE_URL` to test another production-equivalent host.
Firefox and WebKit projects are opt-in; their presence does not imply coverage.

The tests cover native manifests and referenced assets with isolated fixtures,
HTTP methods/MIME types/HEAD responses, path safety and output collisions. Browser
journeys exercise a single wallet debit, parking, history/report persistence,
scheduling/refunds, passes/rewards, Arabic RTL, keyboard dialogs, storage failures
and fullscreen station selection. External tile failures are recorded separately
from same-origin failures; source presence is not a provider-availability guarantee.
Rider-flow regressions also check dry/wet/dry eligibility, illustrative fare
comparisons, all five safety gates and rejection of unknown terrain.

Generated diagnostics, screenshots and test outputs belong under
`generated-artifacts/production-web/` or `generated-artifacts/header-tests/`,
not Git. `dist-web/` is excluded from Git but must be included in the production
payload after building.

## Scope and limits

These changes selectively continue the app updates from Terrain-Fit prototype
commit `d9591070e6b8bf79d2a5a59409996de306ccc99b`, based on Jeeny commit
`8b2add7274b523ef7aba3e3555172941f9b97d3b`. Pitch assets/tooling, agent memory,
generated exports and unrelated environment changes are excluded.

This remains a local rider simulation: no real charges, fleet locking, staff
approval or telemetry synchronization. Backend tables, authentication and product
APIs are separate future work. No merge, publication or deployment is part of
this catch-up.

Native host contracts use fixtures, not device certification. Browser checks do
not establish physical iOS/Android behavior, store packaging, full native
production export, screen-reader coverage or real payment/fleet integration.
Validation results for this catch-up are recorded in its pull request rather than
copied from the prototype's historical review.
