import { expect, test } from '@playwright/test';

const storageKey = 'jeeny-terrainfit-state-v1';
const round = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

for (const width of [320, 390]) {
  for (const language of ['en', 'ar'] as const) {
    test(`destination fare comparison / ${width}px / ${language}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.addInitScript(({ key, language }) => {
        localStorage.setItem(key, JSON.stringify({ language, walletJod: 3.25 }));
      }, { key: storageKey, language });
      await page.goto('./');
      await expect(page.getByTestId('wallet-balance')).toHaveText('3.25 JOD');
      await expect(page.getByTestId('retry-storage')).toHaveCount(0);
      for (const mode of ['instant', 'route']) {
        await page.getByTestId(`mode-${mode}`).click();
        const card = page.getByTestId(`${mode}-card`);
        const comparison = card.getByTestId('fare-comparison');
        await expect(comparison).toBeVisible();
        await expect(comparison.getByTestId('comparison-label')).toHaveText(language === 'en' ? 'Scooter saves' : 'توفير السكوتر');
        await expect(comparison.getByTestId('car-demo-disclaimer')).toHaveText(language === 'en'
          ? 'Illustrative congestion allowance included. Not an official tariff or actual Jeeny quote.'
          : 'يشمل بدل ازدحام توضيحياً. ليس تعرفة رسمية أو عرض سعر فعلياً من جيني.');
        const assertMath = async () => {
          const fare = Number((await card.getByTestId('quoted-fare').innerText()).split(' ')[0]);
          const car = Number((await comparison.getByTestId('car-demo-fare').innerText()).split(' ')[0]);
          const difference = round(car - fare);
          await expect(comparison.getByTestId('comparison-difference')).toHaveText(
            `${Math.abs(difference).toFixed(2)} JOD · ${Math.abs(Math.round(difference / car * 100))}%`,
          );
        };
        await assertMath();
        if (mode === 'route') {
          await page.getByTestId('route-b').click();
          await expect.poll(() => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).routeId, storageKey)).toBe('B');
          await expect(comparison).toBeVisible();
          await assertMath();
        }
        await page.evaluate(() => document.fonts.ready);
        expect(await comparison.getByRole('button').count()).toBe(0);
        for (const id of ['car-demo-fare', 'comparison-difference']) {
          await expect(comparison.getByTestId(id)).toHaveAttribute('dir', 'ltr');
        }
        // Check actual text fragments, not just container boxes: Arabic glyphs
        // and LTR values must wrap without clipping or escaping the narrow card.
        const fits = await comparison.evaluate((element) => {
          const parent = element.getBoundingClientRect();
          const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
          while (walker.nextNode()) {
            const range = document.createRange();
            range.selectNodeContents(walker.currentNode);
            for (const r of range.getClientRects()) {
              if (r.left < parent.left - .75 || r.right > parent.right + .75) return false;
            }
          }
          return element.scrollWidth <= element.clientWidth;
        });
        expect(fits).toBe(true);
        const quoteBox = (await card.getByTestId('quoted-fare').boundingBox())!;
        const comparisonBox = (await comparison.boundingBox())!;
        expect(comparisonBox.y).toBeGreaterThanOrEqual(quoteBox.y + quoteBox.height);
        const request = card.getByTestId('request-scooter');
        await request.scrollIntoViewIfNeeded();
        await expect(request).toBeEnabled();
        const afterScroll = (await comparison.boundingBox())!;
        expect((await request.boundingBox())!.y).toBeGreaterThanOrEqual(afterScroll.y + afterScroll.height);
        await expect(page.getByTestId('map-fullscreen')).toHaveCount(1);
      }
    });
  }
}

test('unavailable routes do not offer car estimates', async ({ page }) => {
  await page.addInitScript((key) => localStorage.setItem(key, JSON.stringify({
    walletJod: 3.25, originId: 'CUSTOM', originPoint: { latitude: 0, longitude: 0 },
  })), storageKey);
  await page.goto('./');
  await expect(page.getByTestId('no-safe-scooter')).toHaveText('Route unavailable');
  await expect(page.getByTestId('fare-comparison')).toHaveCount(0);
  await page.getByTestId('mode-route').click();
  await expect(page.getByTestId('route-card')).toBeVisible();
  await expect(page.getByTestId('fare-comparison')).toHaveCount(0);
});

test('unlock-only free entry does not offer a car estimate', async ({ page }) => {
  await page.addInitScript((key) => localStorage.setItem(key, JSON.stringify({ walletJod: 3.25, freeRide: true })), storageKey);
  await page.goto('./');
  await expect(page.getByTestId('quoted-fare')).toHaveText('0.15 JOD');
  await expect(page.getByTestId('fare-comparison')).toHaveCount(0);
  await page.getByTestId('mode-route').click();
  await expect(page.getByTestId('quoted-fare')).toHaveText('0.15 JOD');
  await expect(page.getByTestId('fare-comparison')).toHaveCount(0);
});
