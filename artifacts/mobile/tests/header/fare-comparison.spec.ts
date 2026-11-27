import { expect, test } from '@playwright/test';

for (const language of ['en', 'ar']) {
  test(`compact comparison recomputes and explains prices ${language}`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.addInitScript(({ language }) => localStorage.setItem('jeeny-terrainfit-state-v1', JSON.stringify({ language, walletJod: 3.25 })), { language });
    await page.goto('./');
    await expect(page.getByTestId('request-scooter')).toBeEnabled();
    for (const mode of ['instant', 'route']) {
      await page.getByTestId(`mode-${mode}`).click();
      const comparison = page.getByTestId('fare-comparison');
      const card = page.getByTestId(`${mode}-card`);
      await expect(card).toHaveCSS('background-color', 'rgb(91, 33, 141)');
      await expect(comparison).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
      await expect(comparison.getByTestId('quoted-fare')).toHaveCSS('color', 'rgb(255, 255, 255)');
      await expect(comparison.getByTestId('quoted-fare')).toHaveCSS('font-size', '27px');
      await expect(comparison.getByTestId('comparison-savings-pill')).toHaveCSS('background-color', 'rgb(216, 243, 229)');
      await expect(comparison.getByTestId('comparison-difference')).toHaveCSS('color', 'rgb(20, 90, 58)');
      await expect(page.getByTestId('request-scooter')).toHaveCSS('background-color', 'rgb(230, 0, 126)');
      await expect(page.getByTestId('main-header')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
      await expect(page.getByTestId('request-scooter')).toBeInViewport({ ratio: 1 });
      await expect(comparison.getByTestId('quoted-fare')).toBeInViewport({ ratio: 1 });
      await expect(comparison.getByTestId('comparison-difference')).toBeInViewport({ ratio: 1 });
      const fareBox = (await comparison.getByTestId('quoted-fare').boundingBox())!;
      const carBox = (await comparison.getByTestId('car-estimate-line').boundingBox())!;
      expect(carBox.y).toBeGreaterThanOrEqual(fareBox.y + fareBox.height);
      const assertMath = async () => {
        await expect(page.getByTestId('request-scooter')).toBeEnabled();
        const scooter = Number((await comparison.getByTestId('quoted-fare').innerText()).split(' ')[0]);
        const car = Number((await comparison.getByTestId('car-demo-fare').innerText()).split(' ')[0]);
        await expect(comparison.getByTestId('comparison-difference')).toHaveText(`${Math.round((car - scooter) / car * 100)}%`);
        for (const id of ['quoted-fare', 'car-demo-fare', 'comparison-difference']) await expect(comparison.getByTestId(id)).toHaveAttribute('dir', 'ltr');
      };
      await assertMath();
      await expect(comparison.getByTestId('comparison-label')).toHaveText(language === 'en' ? 'You save' : 'توفيرك');
      if (mode === 'route') {
        await page.getByTestId('route-b').click();
        await expect(page.getByTestId('route-b')).toHaveAttribute('aria-checked', 'true');
        await assertMath();
        // Route B has no modeled segment above the Walk & save threshold.
        // Return to A to exercise its available walking offer.
        await page.getByTestId('route-a').click();
        await expect(page.getByTestId('walk-save-toggle')).toBeVisible();
      }
      const before = await comparison.getByTestId('quoted-fare').innerText();
      await page.getByTestId('walk-save-toggle').click();
      await expect(comparison.getByTestId('quoted-fare')).not.toHaveText(before);
      await assertMath();
      await expect(page.getByTestId('car-demo-disclaimer')).toHaveCount(0);
      await comparison.getByTestId('comparison-info').click();
      await expect(page.getByTestId('car-demo-disclaimer')).toBeVisible();
      await expect(page.getByTestId('comparison-info-close')).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('car-demo-disclaimer')).toHaveCount(0);
      await expect(comparison.getByTestId('comparison-info')).toBeFocused();
    }
  });
}

test('unavailable and unlock-only journeys have no car estimate', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('jeeny-terrainfit-state-v1', JSON.stringify({ walletJod: 3.25, freeRide: true })));
  await page.goto('./');
  await expect(page.getByTestId('quoted-fare')).toHaveText('0.15 JOD');
  await expect(page.getByTestId('car-demo-fare')).toHaveCount(0);
});
