import { expect, test } from '@playwright/test';

for (const width of [375, 390, 440]) {
  for (const language of ['en', 'ar']) {
    test(`translated terrain legend ${width} ${language}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.goto('./');
      await expect(page.getByTestId('wallet-balance')).toHaveText('3.25 JOD');
      if (language === 'ar') {
        await page.getByTestId('account-menu').click();
        await page.getByTestId('language-toggle').click();
      }
      const legend = page.getByTestId('terrain-legend');
      const labels = language === 'en' ? ['Gentle climb', 'Moderate climb', 'Steep climb'] : ['طلعة خفيفة', 'طلعة متوسطة', 'طلعة شديدة'];
      await expect(legend.locator('[data-testid^="terrain-dot-"]')).toHaveCount(3);
      const rects = [];
      for (const [i, band] of ['gentle', 'moderate', 'steep'].entries()) {
        const item = legend.getByTestId(`terrain-legend-${band}`);
        await expect(item).toHaveText(labels[i]);
        expect(await item.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
        rects.push((await item.boundingBox())!);
      }
      expect(Math.max(...rects.map((r) => r.y)) - Math.min(...rects.map((r) => r.y))).toBeLessThan(1);
      await expect(page.getByTestId('map-demo-legend')).toHaveText(language === 'en' ? 'Demo: Stations · Scooters · Parking' : 'محاكاة: محطات · سكوترات · مواقف');
    });
  }
}
