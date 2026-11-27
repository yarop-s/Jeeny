# Rider Preview regression checks

Start the managed mobile workflow, then run:

```sh
pnpm --filter @workspace/mobile exec playwright install chromium
pnpm --filter @workspace/mobile run test:header
```

The suite uses `REPLIT_EXPO_DEV_DOMAIN`, or `HEADER_TEST_BASE_URL` for an already
running Expo web preview. Browser binaries and their Linux shared libraries must
both be available. Missing prerequisites fail explicitly.

- `header.spec.ts`: narrow 320/390px headers, wallet and secondary-screen Back
  control, English/Arabic mirroring, full logo and text bounds.
- `map-expansion.spec.ts`: the filename is retained for existing callers, but
  the contract is now **no expansion**. Both modes and languages at 375×667,
  390×844 and 440×956 (iPhone 16 Pro Max CSS viewport) must show destination,
  map, legends, comparison and full primary/secondary booking controls together.
  Controls and gestures cannot resize the map or displace actions; no page or
  nested vertical scrolling. Explicit fullscreen and scooter ID callouts remain.
- `terrain-legend.spec.ts`: exactly three translated bands on one row and the
  exact translated in-map demo legend.
- `fare-comparison.spec.ts`: same-route scooter/car values, percentage-only
  arithmetic, route and walking-discount recomputation, isolated LTR values,
  explanation behind an accessible info action, no car quote for free rides.
- `rewards.spec.ts`: existing secondary-screen benefits and persistence checks.
- `booking-details.spec.ts`: an unavailable prepaid unit keeps its main actions
  visible; alternatives open in a keyboard-accessible sheet, reassignment closes
  the sheet, and the paid wallet amount stays unchanged.

Screenshots and traces are saved under `generated-artifacts/` (excluded from Git
and deployment). The suite is registered as the `header-layout` validation.

`test:rider` separately exercises real provider transitions with deterministic
storage/clock: exact-time scheduling, wallet debits/refunds, pass/walking/flex
discounts, frozen fares, unequal/equal route summaries, and neutral comparisons.
`test` covers map math, parking rules, logo and wallet/booking regressions.

These are rendered browser and provider checks, not native-device certification.
No physical iOS/Android gesture feel, VoiceOver/TalkBack, device safe areas or
system-large-text certification is implied by CSS viewport coverage.
