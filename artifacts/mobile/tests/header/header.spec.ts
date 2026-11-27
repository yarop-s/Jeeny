import { expect, test, type Locator } from '@playwright/test';

const EPSILON = 0.75; // Allow fractional CSS-pixel rounding, not whole-unit regressions.
type Box = { x: number; y: number; width: number; height: number };

async function box(locator: Locator): Promise<Box> {
  await expect(locator).toBeVisible();
  const rect = await locator.boundingBox();
  expect(rect).not.toBeNull();
  return rect!;
}

function inside(child: Box, parent: Box, label: string) {
  expect(child.width, `${label} has width`).toBeGreaterThan(0);
  expect(child.height, `${label} has height`).toBeGreaterThan(0);
  expect(child.x, `${label} left edge`).toBeGreaterThanOrEqual(parent.x - EPSILON);
  expect(child.y, `${label} top edge`).toBeGreaterThanOrEqual(parent.y - EPSILON);
  expect(child.x + child.width, `${label} right edge`).toBeLessThanOrEqual(parent.x + parent.width + EPSILON);
  expect(child.y + child.height, `${label} bottom edge`).toBeLessThanOrEqual(parent.y + parent.height + EPSILON);
}

function separate(a: Box, b: Box, label: string) {
  expect(
    a.x + a.width <= b.x + EPSILON || b.x + b.width <= a.x + EPSILON,
    `${label} must not overlap`,
  ).toBe(true);
}

for (const width of [320, 390]) {
  for (const language of ['en', 'ar'] as const) {
    for (const state of ['wallet', 'back'] as const) {
      test(`${width}px / ${language} / ${state}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 844 });
        // Each test gets a fresh browser context. Use real controls for language
        // and navigation, rather than replacing the header with a test fixture.
        await page.goto('./');
        const header = page.getByTestId('main-header');
        const menu = page.getByTestId('account-menu');
        const balance = page.getByTestId('wallet-balance');
        await expect(balance).toHaveText('3.25 JOD');
        await expect(page.getByTestId('retry-storage')).toHaveCount(0);
        if (language === 'ar') {
          await menu.click();
          await page.getByTestId('language-toggle').click();
        }
        await expect(menu).toHaveAccessibleName(language === 'ar' ? 'قائمة الحساب' : 'Account menu');
        if (state === 'back') {
          await menu.click();
          await page.getByTestId('menu-trips').click();
        }
        await expect(page.getByTestId('account-menu-list')).toHaveCount(0);
        const control = page.getByTestId(state === 'wallet' ? 'header-wallet' : 'back-to-ride');
        await expect(page.getByTestId(state === 'wallet' ? 'back-to-ride' : 'header-wallet')).toHaveCount(0);
        if (state === 'back') {
          await expect(control).toHaveText(language === 'ar' ? 'العودة للرحلة' : 'Back to ride');
        }
        await page.evaluate(() => document.fonts.ready);
        const logo = header.getByTestId('jeeny-logo');
        await expect(logo).toHaveAccessibleName('Jeeny TerrainFit');
        const actions = page.getByTestId('header-actions');
        const [h, l, a, c, m] = await Promise.all([header, logo, actions, control, menu].map(box));
        expect(h.height, 'header stays compact').toBeGreaterThanOrEqual(42);
        expect(h.height, 'header stays compact').toBeLessThanOrEqual(48);
        inside(h, { x: 0, y: 0, width, height: 844 }, 'header in viewport');
        inside(l, h, 'logo');
        inside(a, h, 'actions');
        inside(c, a, 'wallet/back control');
        inside(m, a, 'account button');
        expect(m.width, 'account button retains full width').toBeCloseTo(40, 0);
        expect(m.height, 'account button retains full height').toBeCloseTo(40, 0);
        expect(c.height, 'control retains its minimum height').toBeGreaterThanOrEqual(state === 'wallet' ? 34 : 38);
        separate(l, a, 'logo and actions');
        separate(c, m, 'control and account button');
        // Assert RTL really took effect, not just Arabic labels in an LTR row.
        expect(l.x < a.x, 'logo follows layout direction').toBe(language === 'en');
        expect(c.x < m.x, 'controls follow layout direction').toBe(language === 'en');

        // Check descendants against their control bounds, including text ranges:
        // flex boxes can fit while their glyphs/icons are clipped or overflowing.
        for (const target of [control, menu]) {
          const bounds = await box(target);
          const contents = await target.evaluate((element) => {
            const rects = [...element.querySelectorAll('svg')].map((icon) => {
              const r = icon.getBoundingClientRect();
              return { x: r.x, y: r.y, width: r.width, height: r.height };
            });
            const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
            while (walker.nextNode()) {
              if (!walker.currentNode.textContent?.trim()) continue;
              const range = document.createRange();
              range.selectNodeContents(walker.currentNode);
              for (const r of range.getClientRects()) {
                rects.push({ x: r.x, y: r.y, width: r.width, height: r.height });
              }
            }
            return rects;
          });
          expect(contents.length, 'control has visible content').toBeGreaterThan(0);
          for (const content of contents) inside(content, bounds, 'control content');
          const overflow = await target.evaluate((element) => ({
            width: element.scrollWidth - element.clientWidth,
            height: element.scrollHeight - element.clientHeight,
          }));
          expect(overflow.width, 'no hidden horizontal overflow').toBeLessThanOrEqual(1);
          expect(overflow.height, 'no hidden vertical overflow').toBeLessThanOrEqual(1);
        }

        // React Native Web implements Image.resizeMode with a background image
        // and an underlying img for loading/accessibility. Inspect the painted
        // surface, not the img's unrelated default object-fit.
        const image = await logo.evaluate(async (element) => {
          const img = element.querySelector('img') ?? (element instanceof HTMLImageElement ? element : null);
          if (!(img instanceof HTMLImageElement)) throw new Error('Logo has no image element');
          await img.decode();
          const surfaces = [element, ...element.querySelectorAll('*')];
          const painted = surfaces.filter((node) => getComputedStyle(node).backgroundImage !== 'none');
          const mirrored: string[] = [];
          for (let node: Element | null = img; node; node = node.parentElement) {
            const css = getComputedStyle(node);
            const matrix = new DOMMatrixReadOnly(css.transform === 'none' ? undefined : css.transform);
            if (matrix.a <= 0 || matrix.d <= 0 || css.scale.startsWith('-')) mirrored.push(node.tagName);
          }
          // Also inspect the separate background surface used by RN Web.
          for (const node of painted) {
            const css = getComputedStyle(node);
            const matrix = new DOMMatrixReadOnly(css.transform === 'none' ? undefined : css.transform);
            if (matrix.a <= 0 || matrix.d <= 0 || css.scale.startsWith('-')) mirrored.push(node.tagName);
          }
          return {
            naturalWidth: img.naturalWidth,
            naturalHeight: img.naturalHeight,
            fits: painted.length ? painted.map((node) => getComputedStyle(node).backgroundSize) : [getComputedStyle(img).objectFit],
            mirrored,
          };
        });
        expect(image.naturalWidth).toBeGreaterThan(0);
        expect(image.naturalHeight).toBeGreaterThan(0);
        expect(image.fits.length).toBeGreaterThan(0);
        for (const fit of image.fits) expect(fit, 'full logo uses contain fitting').toBe('contain');
        expect(image.mirrored, 'logo and its ancestors must not mirror the image').toEqual([]);
        expect(Math.abs(l.height - 42), 'logo keeps header height').toBeLessThanOrEqual(EPSILON);
      });
    }
  }
}
