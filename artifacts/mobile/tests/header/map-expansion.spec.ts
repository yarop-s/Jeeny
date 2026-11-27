import { expect, test } from '@playwright/test';

// The bounded screen supersedes interaction-driven expansion.
for (const size of [{ width: 375, height: 667 }, { width: 390, height: 844 }, { width: 440, height: 956 }]) {
  for (const language of ['en', 'ar']) {
    test(`bounded rider ${size.width}x${size.height} ${language}`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.addInitScript(({ language }) => localStorage.setItem('jeeny-terrainfit-state-v1', JSON.stringify({ language, walletJod: 3.25 })), { language });
      await page.goto('./');
      await expect(page.getByTestId('wallet-balance')).toHaveText('3.25 JOD');
      await expect(page.getByTestId('retry-storage')).toHaveCount(0);
      await page.evaluate(() => document.fonts.ready);
      const destination = (await page.getByTestId('where-to').boundingBox())!;
      const header = (await page.getByTestId('main-header').boundingBox())!;
      let instantHeight = 0;
      for (const mode of ['instant', 'route']) {
        await page.getByTestId(`mode-${mode}`).click();
        await expect(page.getByTestId('request-scooter')).toBeEnabled();
        const map = page.getByTestId('campus-map');
        for (const id of ['main-header', 'where-to', 'campus-map', 'terrain-legend', 'mode-instant', 'mode-route', 'fare-comparison', 'request-scooter', 'walk-save-toggle', 'ride-freely']) {
          const control = page.getByTestId(id);
          await expect(control).toBeInViewport({ ratio: 1 });
          const b = (await control.boundingBox())!;
          expect(b.y).toBeGreaterThanOrEqual(0);
          expect(b.y + b.height).toBeLessThanOrEqual(size.height - 34);
          expect(b.x).toBeGreaterThanOrEqual(0);
          expect(b.x + b.width).toBeLessThanOrEqual(size.width);
        }
        expect((await page.getByTestId('where-to').boundingBox())!.y).toBe(destination.y);
        expect((await page.getByTestId('main-header').boundingBox())!.y).toBe(header.y);
        const mapBox = (await map.boundingBox())!;
        expect(mapBox.height).toBeGreaterThanOrEqual(96);
        if (mode === 'instant') instantHeight = mapBox.height;
        else expect(mapBox.height).toBeLessThan(instantHeight);
        const requestBox = (await page.getByTestId('request-scooter').boundingBox())!;
        await page.getByTestId('map-zoom-in').click();
        await page.getByTestId('map-recenter').click();
        await page.mouse.move(mapBox.x + 15, mapBox.y + mapBox.height / 2);
        await page.mouse.down();
        await page.mouse.move(mapBox.x + 35, mapBox.y + mapBox.height / 2 + 10, { steps: 4 });
        await page.mouse.up();
        expect((await map.boundingBox())!.height).toBe(mapBox.height);
        expect((await page.getByTestId('request-scooter').boundingBox())!.y).toBe(requestBox.y);
        await expect(page.getByTestId('map-collapse')).toHaveCount(0);
        // Detect hidden overflow as well as actual vertical scroll containers.
        expect(await page.evaluate(() => {
          const root = document.scrollingElement!;
          if (root.scrollHeight > innerHeight + 1) return false;
          return [...document.querySelectorAll('div')].every((el) => {
            const css = getComputedStyle(el);
            return !(['auto', 'scroll'].includes(css.overflowY) && el.scrollHeight > el.clientHeight + 1);
          });
        })).toBe(true);
        const textFits = await page.getByTestId(`${mode}-card`).evaluate((el) =>
          [...el.querySelectorAll('[dir="ltr"],[data-testid="comparison-label"],[data-testid="request-scooter"] *')]
            .every((node) => node.scrollWidth <= node.clientWidth + 1));
        expect(textFits).toBe(true);
        const fullRequest = await page.getByTestId('request-scooter').evaluate((el) => {
          const text = [...el.querySelectorAll('div')].find((node) => node.childNodes.length === 1 && node.firstChild?.nodeType === Node.TEXT_NODE);
          if (!text) return false;
          const range = document.createRange();
          range.selectNodeContents(text);
          return range.getBoundingClientRect().width <= text.getBoundingClientRect().width + 1;
        });
        expect(fullRequest, 'full booking label is painted without ellipsis').toBe(true);
        await page.screenshot({ path: `../../generated-artifacts/rider-${size.width}-${language}-${mode}.png` });
      }
    });
  }
}

test('map controls, compact scooter IDs and fullscreen remain functional', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByTestId('request-scooter')).toBeEnabled();
  const pin = page.locator('[data-testid^="map-scooter-"]').first();
  await pin.click();
  await expect(page.getByTestId('map-scooter-callout')).toBeVisible();
  await page.getByTestId('map-fullscreen').click();
  await expect(page.getByTestId('campus-map-fullscreen')).toBeVisible();
  await page.getByTestId('map-fullscreen-close').click();
  await expect(page.getByTestId('campus-map-fullscreen')).toHaveCount(0);
  await expect(page.getByTestId('request-scooter')).toBeInViewport({ ratio: 1 });
});

test('bounded touch map owns one-finger pan and two-finger pinch', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto(test.info().project.use.baseURL!);
  await expect(page.getByTestId('request-scooter')).toBeEnabled();
  const map = page.getByTestId('campus-map');
  const b = (await map.boundingBox())!;
  const marker = page.getByTestId('map-station-library');
  const initial = (await marker.boundingBox())!;
  const session = await context.newCDPSession(page);
  const x = b.x + 60; const y = b.y + 70;
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', pts: { x: number; y: number; id: number }[]) =>
    session.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p) => ({ ...p, radiusX: 2, radiusY: 2 })) });
  await send('touchStart', [{ x, y, id: 1 }]);
  await send('touchMove', [{ x: x + 10, y: y + 5, id: 1 }]);
  await send('touchMove', [{ x: x + 30, y: y + 15, id: 1 }]);
  await send('touchEnd', []);
  await expect.poll(async () => (await marker.boundingBox())!.x).not.toBeCloseTo(initial.x, 0);
  const panned = (await marker.boundingBox())!;
  expect(panned.x).not.toBeCloseTo(initial.x, 0);
  await send('touchStart', [{ x, y, id: 1 }, { x: x + 60, y, id: 2 }]);
  await send('touchMove', [{ x: x - 20, y, id: 1 }, { x: x + 80, y, id: 2 }]);
  await send('touchEnd', []);
  await expect.poll(async () => (await marker.boundingBox())!.x).not.toBeCloseTo(panned.x, 0);
  expect((await marker.boundingBox())!.x).not.toBeCloseTo(panned.x, 0);
  expect((await map.boundingBox())!.height).toBe(b.height);
  expect(await page.evaluate(() => document.scrollingElement!.scrollTop)).toBe(0);
  await expect(page.getByTestId('map-draft-panel')).toHaveCount(0);
  await expect(page.getByTestId('request-scooter')).toBeInViewport({ ratio: 1 });
  await context.close();
});
