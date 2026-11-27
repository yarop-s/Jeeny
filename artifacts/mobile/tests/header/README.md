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
