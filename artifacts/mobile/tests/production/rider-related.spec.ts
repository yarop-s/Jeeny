import { expect, test, type Page } from '@playwright/test';
import {
  STORAGE_KEY, closeTrips, continueUntilArrived, expectNoLocalProblems, instrument, openApp,
  openTrips, saveDiagnostics, setLanguage, shot,
} from './support';

const wallet = (page: Page) => page.getByTestId('wallet-balance');
const readRecord = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null'), STORAGE_KEY);

// Install once per page: raw storage methods are captured before any patch, and
// sessionStorage flags (read with the raw getter) let a test toggle denial between loads.
const denyScript = () => {
  const rawGet = Storage.prototype.getItem;
  const rawSet = Storage.prototype.setItem;
  const flag = (name: string) => rawGet.call(window.sessionStorage, name) === '1';
  Storage.prototype.getItem = function (key: string) {
    if (flag('deny-read')) throw new DOMException('storage read denied by test', 'SecurityError');
    return rawGet.call(this, key);
  };
  Storage.prototype.setItem = function (key: string, value: string) {
    if (flag('deny-write')) throw new DOMException('storage write denied by test', 'QuotaExceededError');
    return rawSet.call(this, key, value);
  };
};

test('scheduled prepaid booking debits once, cancel refunds, both survive reload', async ({ page }, testInfo) => {
  const diagnostics = instrument(page);
  await openApp(page);
  await page.getByTestId('mode-route').click();
  await page.getByTestId('reserve-route').click();
  await expect(page.getByTestId('schedule-review-open')).toBeEnabled();
  await page.getByTestId('schedule-review-open').click();
  await expect(page.getByTestId('schedule-confirm')).toHaveText(/Confirm and prepay/);
  await shot(page, testInfo, 'sched-01-review');
  await page.getByTestId('schedule-confirm').click();
  await expect(page.getByTestId('booking-card')).toBeVisible();
  await expect(page.getByTestId('booking-fare')).toHaveText('0.54 JOD');
  await expect(wallet(page)).toHaveText('2.71 JOD');
  await shot(page, testInfo, 'sched-02-booked');

  await page.reload({ waitUntil: 'load' });
  await expect(wallet(page)).toHaveText('2.71 JOD', { timeout: 20_000 });
  await expect(page.getByTestId('booking-card')).toBeVisible();

  await page.getByTestId('cancel-reservation').click();
  await expect(page.getByTestId('booking-card')).toHaveCount(0);
  await expect(wallet(page)).toHaveText('3.25 JOD');
  await page.reload({ waitUntil: 'load' });
  await expect(wallet(page)).toHaveText('3.25 JOD', { timeout: 20_000 });
  await expect(page.getByTestId('booking-card')).toHaveCount(0);
  await shot(page, testInfo, 'sched-03-cancelled-reloaded');

  await saveDiagnostics(diagnostics, testInfo, 'scheduling');
  expectNoLocalProblems(diagnostics);
});

test('campus pass debits once and stays active; rewards benefits screen returns to ride', async ({ page }, testInfo) => {
  const diagnostics = instrument(page);
  await openApp(page);
  await page.getByTestId('account-menu').click();
  await page.getByTestId('campus-pass-open').click();
  await expect(page.getByTestId('buy-weekly-pass')).toBeEnabled();
  await expect(page.locator('body')).toContainText('Campus Pass');
  await shot(page, testInfo, 'pass-01-sheet');
  await page.getByTestId('buy-weekly-pass').click();
  await expect(page.locator('body')).toContainText('Pass active');
  await expect(page.getByTestId('buy-weekly-pass')).toBeDisabled();
  await shot(page, testInfo, 'pass-02-activated');
  // The full-screen pass sheet hides the header wallet; return to the ride to read it.
  await page.getByTestId('back-to-ride').click();
  await expect(wallet(page)).toHaveText('2.00 JOD');
  await page.reload({ waitUntil: 'load' });
  await expect(wallet(page)).toHaveText('2.00 JOD', { timeout: 20_000 });
  await page.getByTestId('account-menu').click();
  await expect(page.getByTestId('menu-wallet-balance')).toHaveText('2.00 JOD');
  await page.getByTestId('campus-pass-open').click();
  await expect(page.locator('body')).toContainText('Pass active');
  await expect(page.getByTestId('buy-weekly-pass')).toBeDisabled();
  await page.getByTestId('back-to-ride').click();

  await page.getByTestId('account-menu').click();
  await page.getByTestId('rewards-open').click();
  await expect(page.getByTestId('screen-rewards')).toBeVisible();
  await expect(page.getByTestId('screen-rewards').getByRole('heading')).toHaveText('Rewards & Benefits');
  await expect(page.getByText('+10 for a completed eligible hill trip', { exact: true })).toBeVisible();
  await expect(page.getByText('Never awarded for speed or distance.', { exact: true })).toBeVisible();
  await shot(page, testInfo, 'rewards-01-benefits');
  await page.getByTestId('back-to-ride-bottom').click();
  await expect(page.getByTestId('screen-rewards')).toHaveCount(0);
  await expect(wallet(page)).toHaveText('2.00 JOD');

  await saveDiagnostics(diagnostics, testInfo, 'passes-rewards');
  expectNoLocalProblems(diagnostics);
});

test('Arabic rider journey runs right-to-left, completes one charge, and keeps Arabic after reload', async ({ page }, testInfo) => {
  const diagnostics = instrument(page);
  await openApp(page, 'ar');
  await expect(page.evaluate(() => document.documentElement.dir)).resolves.toBe('rtl');
  await expect(page.getByTestId('request-scooter')).toHaveText('اطلب سكوتر');
  await shot(page, testInfo, 'ar-01-hydrated');

  await page.getByTestId('request-scooter').click();
  await expect(page.getByTestId('fee-modal')).toBeVisible();
  await shot(page, testInfo, 'ar-02-fee');
  await page.getByTestId('fee-confirm').click();
  await expect(page.getByTestId('start-assigned-ride')).toBeVisible({ timeout: 20_000 });
  await expect(wallet(page)).toContainText('3.25');
  await page.getByTestId('start-assigned-ride').click();
  await expect(page.getByTestId('active-ride-card')).toBeVisible();
  await expect(wallet(page)).toContainText('2.71');

  await continueUntilArrived(page);
  await page.getByTestId('feedback-smooth').click();
  await expect(page.getByTestId('confirm-simulated-parking')).toBeVisible();
  await page.getByTestId('choose-parking-B').click();
  await page.getByTestId('confirm-simulated-parking').click();
  await expect(page.getByTestId('request-scooter')).toBeVisible();
  await expect(wallet(page)).toContainText('2.71');
  await shot(page, testInfo, 'ar-03-finished');

  await page.reload({ waitUntil: 'load' });
  await expect(wallet(page)).toContainText('2.71', { timeout: 20_000 });
  expect((await readRecord(page)).language).toBe('ar');
  await expect(page.evaluate(() => document.documentElement.dir)).resolves.toBe('rtl');
  await openTrips(page);
  await expect(page.getByTestId('trips-panel')).toContainText('0.54 JOD');
  await shot(page, testInfo, 'ar-04-trips-after-reload');
  await closeTrips(page);

  await saveDiagnostics(diagnostics, testInfo, 'arabic-journey');
  expectNoLocalProblems(diagnostics);
});

test('keyboard-only booking: request, confirm, start, continue, park, report and schedule dialogs', async ({ page }, testInfo) => {
  const diagnostics = instrument(page);
  await openApp(page);

  // Fee dialog: open with Enter, close with Escape, no charge.
  await page.getByTestId('request-scooter').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('fee-modal')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('fee-modal')).toHaveCount(0);
  await expect(wallet(page)).toHaveText('3.25 JOD');

  // Confirm the fee and start entirely by keyboard.
  await page.getByTestId('request-scooter').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('fee-modal')).toBeVisible();
  await page.getByTestId('fee-confirm').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('start-assigned-ride')).toBeVisible({ timeout: 20_000 });
  await page.getByTestId('start-assigned-ride').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('active-ride-card')).toBeVisible();
  await expect(wallet(page)).toHaveText('2.71 JOD');

  for (let i = 0; i < 15 && !(await page.getByTestId('feedback-smooth').isVisible().catch(() => false)); i++) {
    await page.getByTestId('advance-ride').focus();
    await page.keyboard.press('Enter');
    await page.waitForTimeout(120);
  }
  await expect(page.getByTestId('feedback-smooth')).toBeVisible();
  await page.getByTestId('feedback-smooth').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('confirm-simulated-parking')).toBeVisible();
  await page.getByTestId('choose-parking-B').focus();
  await page.keyboard.press('Enter');
  await page.getByTestId('confirm-simulated-parking').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('confirm-simulated-parking')).toHaveCount(0);
  await expect(wallet(page)).toHaveText('2.71 JOD');
  await shot(page, testInfo, 'kbd-01-parked');

  // Report dialog from history, by keyboard.
  await openTrips(page);
  await page.locator('[data-testid^="report-trip-"]').first().focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('report-modal')).toBeVisible();
  await page.getByTestId('report-cat-brakes').focus();
  await page.keyboard.press('Enter');
  await page.getByTestId('report-submit').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('report-confirmation')).toBeVisible();
  await shot(page, testInfo, 'kbd-02-report-confirmed');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('report-modal')).toHaveCount(0);
  await closeTrips(page);

  // Schedule dialog: open, review, dismiss with Escape without booking.
  await page.getByTestId('mode-route').focus();
  await page.keyboard.press('Enter');
  await page.getByTestId('reserve-route').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('schedule-review-open')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('schedule-review-open')).toHaveCount(0);
  await expect(wallet(page)).toHaveText('2.71 JOD');
  await expect(page.getByTestId('booking-card')).toHaveCount(0);

  await saveDiagnostics(diagnostics, testInfo, 'keyboard-dialogs');
  expectNoLocalProblems(diagnostics);
});

test('denied localStorage reads show the protective banner and retry recovers without wallet loss', async ({ page }, testInfo) => {
  const diagnostics = instrument(page);
  await page.addInitScript(denyScript);
  await page.goto('./', { waitUntil: 'load' });
  await page.waitForSelector('[data-testid="wallet-balance"]', { timeout: 20_000 });
  await page.evaluate(() => sessionStorage.setItem('deny-read', '1'));
  await page.reload({ waitUntil: 'load' });

  await expect(page.getByTestId('retry-storage')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('body')).toContainText('Saved data could not be loaded');
  await expect(page.getByTestId('request-scooter')).toBeDisabled();
  await shot(page, testInfo, 'storage-01-read-denied');

  await page.evaluate(() => sessionStorage.removeItem('deny-read'));
  await page.getByTestId('retry-storage').click();
  await expect(page.getByTestId('retry-storage')).toHaveCount(0, { timeout: 20_000 });
  await expect(wallet(page)).toHaveText('3.25 JOD');
  await shot(page, testInfo, 'storage-02-retry-recovered');

  await saveDiagnostics(diagnostics, testInfo, 'storage-read-denied');
  expectNoLocalProblems(diagnostics);
});

test('denied localStorage writes block a scheduled charge with a banner and leave the wallet unchanged', async ({ page }, testInfo) => {
  const diagnostics = instrument(page);
  await page.addInitScript(denyScript);
  await openApp(page);
  // Mode switching is itself persisted, so select Route before writes are denied.
  await page.getByTestId('mode-route').click();
  await expect(page.getByTestId('reserve-route')).toBeVisible();
  await page.evaluate(() => sessionStorage.setItem('deny-write', '1'));

  await page.getByTestId('reserve-route').click();
  await page.getByTestId('schedule-review-open').click();
  await page.getByTestId('schedule-confirm').click();
  await expect(page.locator('body')).toContainText('could not be saved', { timeout: 15_000 });
  await expect(page.getByTestId('retry-storage')).toBeVisible();
  await expect(wallet(page)).toHaveText('3.25 JOD');
  await expect(page.getByTestId('booking-card')).toHaveCount(0);
  await shot(page, testInfo, 'storage-03-write-denied');

  await page.evaluate(() => sessionStorage.removeItem('deny-write'));
  await saveDiagnostics(diagnostics, testInfo, 'storage-write-denied');
  // Unrelated persistence must not hide the wallet truth after the denial clears.
  await expect(wallet(page)).toHaveText('3.25 JOD');
  expectNoLocalProblems(diagnostics);
});

// A browser-level check kept separate so tile failures are reported, not hidden.
test('external OpenStreetMap tile failures are classified as external, never local', async ({ page }, testInfo) => {
  const diagnostics = instrument(page);
  await openApp(page);
  await page.waitForTimeout(1500);
  const external = [...diagnostics.externalRequestFailures, ...diagnostics.externalHttpErrors];
  testInfo.annotations.push({ type: 'external-failures', description: JSON.stringify(external.slice(0, 20)) });
  await saveDiagnostics(diagnostics, testInfo, 'external-classification');
  expectNoLocalProblems(diagnostics);
});
