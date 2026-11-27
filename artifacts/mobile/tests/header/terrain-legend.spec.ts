import { expect, test } from '@playwright/test';

const items = [
  { band: 'gentle', label: 'طلعة خفيفة', color: 'rgb(16, 185, 129)' },
  { band: 'moderate', label: 'طلعة متوسطة', color: 'rgb(245, 158, 11)' },
  { band: 'steep', label: 'طلعة شديدة', color: 'rgb(239, 68, 68)' },
];

for (const width of [320, 390]) {
  for (const language of ['en', 'ar']) {
    test(`slope legend: ${width}px / ${language}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.goto('./');
      await expect(page.getByTestId('wallet-balance')).toHaveText('3.25 JOD');
      await expect(page.getByTestId('retry-storage')).toHaveCount(0);
      if (language === 'ar') {
        await page.getByTestId('account-menu').click();
        await page.getByTestId('language-toggle').click();
      }
      await expect(page.locator('html')).toHaveAttribute('lang', language);
      await page.evaluate(() => document.fonts.ready);
      const legend = page.getByTestId('terrain-legend');
      await expect(legend).toBeVisible();
      // Exact content excludes headings, percentages, downhill, and all former notes.
      expect(await legend.innerText()).toBe(items.map((item) => item.label).join('\n'));
      await expect(legend.locator(':scope > div')).toHaveCount(3);
      await expect(legend.locator('[data-testid^="terrain-dot-"]')).toHaveCount(3);
      const bounds = (await legend.boundingBox())!;
      const boxes = [];
      for (const item of items) {
        const entry = legend.getByTestId(`terrain-legend-${item.band}`);
        await expect(entry).toHaveText(item.label);
        const dot = entry.getByTestId(`terrain-dot-${item.band}`);
        await expect(dot).toHaveCSS('background-color', item.color);
        await expect(dot).toHaveCSS('border-radius', '3px');
        const circle = (await dot.boundingBox())!;
        expect(circle.width).toBe(6);
        expect(circle.height).toBe(6);
        const rect = (await entry.boundingBox())!;
        boxes.push(rect);
        expect(rect.x).toBeGreaterThanOrEqual(bounds.x - 0.75);
        expect(rect.x + rect.width).toBeLessThanOrEqual(bounds.x + bounds.width + 0.75);
        const text = entry.getByText(item.label, { exact: true });
        const metrics = await text.evaluate((element) => {
          const range = document.createRange();
          range.selectNodeContents(element);
          const r = range.getBoundingClientRect();
          const b = element.getBoundingClientRect();
          return {
            fits: r.left >= b.left - 0.75 && r.right <= b.right + 0.75 &&
              r.top >= b.top - 0.75 && r.bottom <= b.bottom + 0.75,
            overflow: element.scrollWidth > element.clientWidth,
          };
        });
        expect(metrics.fits, 'Arabic glyphs fit without clipping').toBe(true);
        expect(metrics.overflow).toBe(false);
        expect(circle.x, 'dot precedes its label in Arabic reading order').toBeGreaterThan((await text.boundingBox())!.x);
      }
      for (let i = 1; i < boxes.length; i++) {
        expect(Math.abs(boxes[i].y - boxes[0].y)).toBeLessThan(0.75);
        expect(boxes[i].x + boxes[i].width).toBeLessThanOrEqual(boxes[i - 1].x - 4);
      }
      expect(await legend.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
    });
  }
}
