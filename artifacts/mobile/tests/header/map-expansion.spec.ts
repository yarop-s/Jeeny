import { expect, test, type Page } from '@playwright/test';

async function height(page: Page) {
  return page.getByTestId('campus-map').evaluate((el) => el.getBoundingClientRect().height);
}
async function scrollTop(page: Page) {
  return page.getByTestId('rider-scroll').evaluate((el) => el.scrollTop);
}
async function collapsed(page: Page, compact: number) {
  await page.getByTestId('map-collapse').click();
  await expect.poll(() => height(page)).toBeCloseTo(compact, 0);
  await expect(page.getByTestId('map-collapse')).toHaveCount(0);
}

for (const width of [320, 390]) {
  for (const language of ['en', 'ar']) {
    test(`inline map: ${width}px / ${language}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.goto('./');
      await expect(page.getByTestId('wallet-balance')).toHaveText('3.25 JOD');
      if (language === 'ar') {
        await page.getByTestId('account-menu').click();
        await page.getByTestId('language-toggle').click();
      }
      const map = page.getByTestId('campus-map');
      const compact = await height(page);
      expect(compact).toBeGreaterThanOrEqual(128);
      expect(compact).toBeLessThanOrEqual(210);
      // Non-map selections, route calculation, and measurements must not expand.
      await page.getByTestId('mode-route').click();
      await page.getByTestId('swap-directions').click();
      await expect(page.getByTestId('map-collapse')).toHaveCount(0);
      expect(await height(page)).toBe(compact);
      const top = (await map.boundingBox())!.y;
      const card = (await page.getByTestId('ride-card-slot').boundingBox())!;
      const initialScroll = await scrollTop(page);
      const station = page.getByTestId('map-station-library');
      const stationBefore = await station.boundingBox();
      // A background press expands inline, not into the fullscreen modal.
      await page.getByTestId('map-surface').click({ position: { x: 40, y: 40 } });
      await expect.poll(() => height(page)).toBeCloseTo(compact + 120, 0);
      await expect(page.getByTestId('campus-map-fullscreen')).toHaveCount(0);
      await expect(page.getByTestId('map-collapse')).toHaveAccessibleName(language === 'ar' ? 'تصغير الخريطة' : 'Collapse map');
      expect((await map.boundingBox())!.y).toBeCloseTo(top, 0);
      expect(await scrollTop(page)).toBe(initialScroll);
      const below = (await page.getByTestId('ride-card-slot').boundingBox())!;
      expect(below.y - card.y).toBeGreaterThanOrEqual(119);
      expect(below.height).toBeCloseTo(card.height, 0);
      const stationAfter = await station.boundingBox();
      expect(stationAfter!.y).toBeCloseTo(stationBefore!.y, 0);
      expect(stationAfter!.x).toBeCloseTo(stationBefore!.x, 0);
      // Camera, route changes, and confirmation/cancellation leave it expanded.
      await page.getByTestId('map-zoom-in').click();
      await page.getByTestId('map-recenter').click();
      await page.getByTestId('where-to').click();
      await page.getByTestId('map-select-destination').click();
      await page.getByTestId('map-choose-center').click();
      await expect(page.getByTestId('map-draft-panel')).toBeVisible();
      await page.getByTestId('map-draft-cancel').click();
      await expect.poll(() => height(page)).toBeCloseTo(compact + 120, 0);
      // Natural page flow: scroll the final ride action into view, not a clipped slot.
      await page.getByTestId('request-scooter').scrollIntoViewIfNeeded();
      await expect(page.getByTestId('request-scooter')).toBeInViewport();
      await collapsed(page, compact);
      await page.waitForTimeout(350);
      expect(await height(page)).toBe(compact);
      // A fresh keyboard map action expands again and retains its camera action.
      await map.focus();
      await map.press('ArrowRight');
      await expect.poll(() => height(page)).toBeCloseTo(compact + 120, 0);
      await collapsed(page, compact);
      // Marker and compact zone controls keep their intended action.
      await page.getByTestId('map-parking-a').click();
      await expect(page.getByTestId('parking-callout')).toBeVisible();
      await expect.poll(() => height(page)).toBeCloseTo(compact + 120, 0);
      await page.getByTestId('where-to').click();
      await page.getByTestId('map-select-destination').click();
      await page.getByTestId('map-station-library').click();
      await page.getByTestId('map-draft-confirm').click();
      await expect(page.getByTestId('destination-name')).toHaveText(language === 'ar' ? 'مكتبة الجامعة' : 'Campus Library');
      await expect.poll(() => height(page)).toBeCloseTo(compact + 120, 0);
      await page.reload();
      await expect(page.getByTestId('wallet-balance')).toHaveText('3.25 JOD');
      await expect(page.getByTestId('map-collapse')).toHaveCount(0);
      expect(await height(page)).toBe(compact);
    });
  }
}

test('height animates downward when motion is enabled', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('./');
  await expect(page.getByTestId('wallet-balance')).toHaveText('3.25 JOD');
  const compact = await height(page);
  const samples = await page.getByTestId('campus-map').evaluate(async (el) => {
    const values: number[] = [];
    const start = performance.now();
    el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'mouse', button: 0 }));
    while (performance.now() - start < 320) {
      values.push(el.getBoundingClientRect().height);
      await new Promise(requestAnimationFrame);
    }
    return values;
  });
  expect(samples.some((h) => h > compact + 1 && h < compact + 119)).toBe(true);
  expect(samples.at(-1)).toBeCloseTo(compact + 120, 0);
});

test('ride updates never expand a compact map and never collapse an expanded map', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByTestId('wallet-balance')).toHaveText('3.25 JOD');
  const compact = await height(page);
  await page.getByTestId('request-scooter').click();
  await page.getByTestId('fee-confirm').click();
  await page.getByTestId('start-assigned-ride').click();
  await expect(page.getByTestId('active-ride-card')).toBeVisible();
  expect(await height(page)).toBe(compact);
  await expect(page.getByTestId('map-collapse')).toHaveCount(0);
  await page.getByTestId('map-zoom-in').click();
  await expect.poll(() => height(page)).toBeCloseTo(compact + 120, 0);
  const elapsed = await page.getByTestId('active-elapsed').innerText();
  await expect(page.getByTestId('active-elapsed')).not.toHaveText(elapsed);
  await expect.poll(() => height(page)).toBeCloseTo(compact + 120, 0);
  await page.getByTestId('change-dropoff').scrollIntoViewIfNeeded();
  await expect(page.getByTestId('change-dropoff')).toBeInViewport();
  await collapsed(page, compact);
  await page.getByTestId('advance-ride').click();
  await expect(page.getByTestId('map-collapse')).toHaveCount(0);
  expect(await height(page)).toBe(compact);
});

test('touch web: one finger scrolls; two fingers pan and pinch without selection', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 620 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto(test.info().project.use.baseURL!);
  await expect(page.getByTestId('wallet-balance')).toHaveText('3.25 JOD');
  const session = await context.newCDPSession(page);
  const map = page.getByTestId('campus-map');
  const b = (await map.boundingBox())!;
  const x = b.x + 80; const y = b.y + 100;
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: { x: number; y: number; id: number }[]) => session.send('Input.dispatchTouchEvent', {
    type, touchPoints: points.map((p) => ({ ...p, radiusX: 2, radiusY: 2 })),
  });
  const before = await page.getByTestId('map-station-library').boundingBox();
  await send('touchStart', [{ x, y, id: 1 }, { x: x + 70, y, id: 2 }]);
  await expect(page.getByTestId('map-collapse')).toBeVisible();
  await send('touchMove', [{ x: x + 20, y: y + 15, id: 1 }, { x: x + 90, y: y + 15, id: 2 }]);
  await send('touchEnd', []);
  const panned = await page.getByTestId('map-station-library').boundingBox();
  expect(panned!.x - before!.x).toBeCloseTo(20, 0);
  expect(panned!.y - before!.y).toBeCloseTo(15, 0);
  await send('touchStart', [{ x, y, id: 1 }, { x: x + 70, y, id: 2 }]);
  await send('touchMove', [{ x: x - 20, y, id: 1 }, { x: x + 90, y, id: 2 }]);
  await send('touchEnd', []);
  expect((await page.getByTestId('map-station-library').boundingBox())!.x).not.toBeCloseTo(panned!.x, 0);
  await expect(page.getByTestId('map-draft-panel')).toHaveCount(0);
  await expect(page.getByTestId('parking-callout')).toHaveCount(0);
  const scrollBefore = await scrollTop(page);
  const stable = await page.getByTestId('map-station-library').evaluate((el) => ({ x: (el as HTMLElement).style.left, y: (el as HTMLElement).style.top }));
  await send('touchStart', [{ x, y: y + 80, id: 3 }]);
  for (let dy = 20; dy <= 140; dy += 20) await send('touchMove', [{ x, y: y + 80 - dy, id: 3 }]);
  await send('touchEnd', []);
  await expect.poll(() => scrollTop(page)).toBeGreaterThan(scrollBefore);
  expect(await page.getByTestId('map-station-library').evaluate((el) => ({ x: (el as HTMLElement).style.left, y: (el as HTMLElement).style.top }))).toEqual(stable);
  await expect(page.getByTestId('map-draft-panel')).toHaveCount(0);
  await context.close();
});
