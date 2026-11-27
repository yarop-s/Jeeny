# Main header layout regression checks

These tests exercise the actual Expo web screen and `JeenyLogo`, not a
recreated layout or a snapshot of style constants. No header design is changed.

With the managed mobile preview running:

```sh
pnpm --filter @workspace/mobile exec playwright install chromium
pnpm --filter @workspace/mobile run test:header
```

The tests use `REPLIT_EXPO_DEV_DOMAIN` automatically. Outside Replit, point
`HEADER_TEST_BASE_URL` at an already running Expo **web** preview. Missing URLs,
unavailable previews, and missing browser binaries fail explicitly; nothing is
silently skipped.

Eight isolated cases cover 320/390 CSS-pixel widths × English/Arabic × the
wallet/back-to-ride states. They use the real language menu and My trips
navigation. Assertions check:

- The header and logo remain 42 units tall.
- Header, logo, and controls stay within their containers and viewport.
- Logo/actions and wallet-or-back/account controls never overlap.
- Icons and actual text ranges fit inside controls, without hidden overflow.
- Arabic reverses the row order without mirroring the logo image.
- The loaded image uses contain fitting on the actual painted surface.

Failures retain screenshots and Playwright traces under
`generated-artifacts/header-tests/` (excluded from Git and deployment).
The suite is registered as the `header-layout` completion validation.

`terrain-legend.spec.ts` also covers 320/390 widths in English and Arabic.
It checks exact Arabic-only content, three circular dots using the unchanged
terrain colors, consistent right-to-left ordering, one row, and text bounds
without clipping or horizontal overflow. Run just these four cases with:

```sh
pnpm --filter @workspace/mobile exec playwright test --config tests/header/playwright.config.ts terrain-legend.spec.ts
```

This is rendered web-layout protection; it is not an iOS/Android font or
safe-area certification. No simulator, native build, or production service
is required.

`fare-comparison.spec.ts` covers the destination comparison in Instant and Route
at 320/390 widths in English and Arabic: final-fare arithmetic, route selection,
visible demo disclaimers, isolated LTR amounts, wrapping text, reachable ride
controls and absence on unavailable routes or unlock-only free entries.
Run it with:

```sh
pnpm --filter @workspace/mobile exec playwright test --config tests/header/playwright.config.ts fare-comparison.spec.ts
```

The rider-flow suite also exercises the shared calculation, loading suppression,
live pass/walking/fee updates, frozen confirmed quotes, wallet-debit agreement
and both white/purple component treatments. Web and component checks do not
certify VoiceOver/TalkBack pronunciation, native Arabic fonts or large text.

`map-expansion.spec.ts` protects inline expansion on the real rider screen:
320/390 widths in English/Arabic, compact reloads, non-map route changes,
downward displacement without card shrinking or automatic scrolling, stable
marker positions, collapse/re-expansion, keyboard input, station confirmation,
parking controls, active-ride ticks, and the 220 ms animation. A Chromium touch
context delivers two-finger pan/pinch and one-finger page scrolling through CDP.
These are web gesture checks, not an iOS/Android device certification.

Run only this coverage with:

```sh
pnpm --filter @workspace/mobile exec playwright test --config tests/header/playwright.config.ts map-expansion.spec.ts
```
