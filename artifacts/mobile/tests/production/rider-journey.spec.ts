import { expect, test, type Page } from '@playwright/test';
import {
  STORAGE_KEY, closeTrips, continueUntilArrived, expectNoLocalProblems, instrument, openApp,
  openTrips, saveDiagnostics, shot, startInstantRide,
} from './support';

async function checkFontAndLogo(page: Page) {
  // Fonts: at least one Inter face must actually be loaded, not just requested.
  const fonts = await page.evaluate(async () => {
    await document.fonts.ready;
    return {
      loaded: [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family),
      bodyFont: getComputedStyle(document.body).fontFamily,
    };
  });
  expect(fonts.loaded.some((family) => /Inter/i.test(family)), `Inter loaded (${fonts.loaded.join(', ')})`).toBe(true);

  // Logo: accessible name and a decoded, non-empty painted image.
  const logo = page.getByTestId('jeeny-logo');
  await expect(logo).toHaveAccessibleName('Jeeny TerrainFit');
  const logoState = await logo.evaluate(async (element) => {
    const img = element.querySelector('img') ?? (element instanceof HTMLImageElement ? element : null);
    if (img instanceof HTMLImageElement) {
      await img.decode();
      return { source: 'img', width: img.naturalWidth, height: img.naturalHeight, rect: element.getBoundingClientRect().width };
    }
    const bg = [element, ...element.querySelectorAll('*')].map((n) => getComputedStyle(n).backgroundImage).find((v) => v !== 'none');
    const url = bg?.match(/url\("?(.*?)"?\)/)?.[1];
    if (!url) return { source: 'none', width: 0, height: 0, rect: element.getBoundingClientRect().width };
    const loaded = await new Promise<{ w: number; h: number }>((resolve, reject) => {
      const probe = new Image();
      probe.onload = () => resolve({ w: probe.naturalWidth, h: probe.naturalHeight });
      probe.onerror = () => reject(new Error(`logo background failed: ${url}`));
      probe.src = url;
    });
    return { source: 'background', width: loaded.w, height: loaded.h, rect: element.getBoundingClientRect().width };
  });
  expect(logoState.source, 'logo has an image source').not.toBe('none');
  expect(logoState.width, 'logo image has pixels').toBeGreaterThan(0);
  expect(logoState.rect, 'logo is laid out').toBeGreaterThan(0);
}

async function readRecord(page: Page) {
  return page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null'), STORAGE_KEY);
}

test('rider journey: hydrate, request, start, continue, park, single charge, history and report persist', async ({ page }, testInfo) => {
  const diagnostics = instrument(page);
  await openApp(page);
  await checkFontAndLogo(page);
  await shot(page, testInfo, '01-hydrated-logo-font');

  // Request: the fee dialog charges nothing until the scooter is assigned and started.
  await page.getByTestId('request-scooter').click();
  await expect(page.getByTestId('fee-modal')).toBeVisible();
  await expect(page.getByTestId('fee-final-total')).toHaveText('0.54 JOD');
  await shot(page, testInfo, '02-fee-confirm');
  await page.getByTestId('fee-confirm').click();
  await expect(page.getByTestId('start-assigned-ride')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('wallet-balance')).toHaveText('3.25 JOD');
  await shot(page, testInfo, '03-assigned');

  // Start: the one and only wallet debit of the ride.
  await page.getByTestId('start-assigned-ride').click();
  await expect(page.getByTestId('active-ride-card')).toBeVisible();
  await expect(page.getByTestId('wallet-balance')).toHaveText('2.71 JOD');
  await shot(page, testInfo, '04-active');

  // Continue demo control until the arrival feedback appears.
  const clicks = await continueUntilArrived(page);
  expect(clicks).toBeLessThanOrEqual(10);
  await expect(page.getByTestId('wallet-balance')).toHaveText('2.71 JOD');
  await shot(page, testInfo, '05-arrived-feedback');

  // Finish: smooth feedback, then the parking confirmation (Zone B, recommended).
  await page.getByTestId('feedback-smooth').click();
  await expect(page.getByTestId('confirm-simulated-parking')).toBeVisible();
  await page.getByTestId('choose-parking-B').click();
  await expect(page.getByTestId('confirm-simulated-parking')).toBeEnabled();
  await page.getByTestId('confirm-simulated-parking').click();
  await expect(page.getByTestId('confirm-simulated-parking')).toHaveCount(0);
  await expect(page.getByTestId('request-scooter')).toBeVisible();
  await expect(page.getByTestId('wallet-balance')).toHaveText('2.71 JOD');
  await shot(page, testInfo, '06-parked-idle');

  // History: the trip is listed once with the single fare and feedback.
  await openTrips(page);
  const panel = page.getByTestId('trips-panel');
  await expect(panel).toContainText('0.54 JOD');
  await expect(panel).toContainText('Smooth');
  const fareCount = ((await panel.innerText()).match(/0\.54 JOD/g) ?? []).length;
  expect(fareCount, 'trip fare appears once in history').toBe(1);
  await shot(page, testInfo, '07-trips-before-reload');

  // Report a problem from history (mouse), then submit a category.
  await page.locator('[data-testid^="report-trip-"]').first().click();
  await expect(page.getByTestId('report-modal')).toBeVisible();
  await page.getByTestId('report-cat-flat-tire').click();
  await page.getByTestId('report-submit').click();
  await expect(page.getByTestId('report-confirmation')).toBeVisible();
  await shot(page, testInfo, '08-report-confirmation');
  await page.getByTestId('report-done').click();
  await expect(page.getByTestId('report-modal')).toHaveCount(0);
  await closeTrips(page);

  // Reload: the wallet, trip history and report all survive a fresh hydration.
  await page.reload({ waitUntil: 'load' });
  await expect(page.getByTestId('wallet-balance')).toHaveText('2.71 JOD', { timeout: 20_000 });
  await expect(page.getByTestId('retry-storage')).toHaveCount(0);
  const record = await readRecord(page);
  expect(record.walletJod).toBeCloseTo(2.71, 2);
  expect(record.trips.length, 'one completed trip is stored').toBe(1);
  await openTrips(page);
  await expect(page.getByTestId('trips-panel')).toContainText('0.54 JOD');
  await expect(page.locator('[data-testid^="trip-report-"]').first()).toBeVisible();
  await shot(page, testInfo, '09-trips-after-reload');
  await closeTrips(page);
  await expect(page.getByTestId('wallet-balance')).toHaveText('2.71 JOD');

  await saveDiagnostics(diagnostics, testInfo, 'rider-journey');
  expectNoLocalProblems(diagnostics);
});
