import { expect, type Page, type TestInfo } from '@playwright/test';

export const STORAGE_KEY = 'jeeny-terrainfit-state-v1';
const BASE = new URL(process.env.PRODUCTION_BASE_URL ?? 'http://127.0.0.1:3000/');

/** Same-origin = the production review server. Anything else (OSM tiles, CDNs) is external. */
export const isLocal = (url: string) => {
  try { return new URL(url).origin === BASE.origin; } catch { return false; }
};

export interface Diagnostics {
  consoleErrors: string[];
  consoleWarnings: string[];
  pageErrors: string[];
  localRequestFailures: string[];
  localHttpErrors: string[];
  externalRequestFailures: string[];
  externalHttpErrors: string[];
  requestCount: number;
}

/** Attach listeners before navigation. Each test gets its own diagnostics record. */
export function instrument(page: Page): Diagnostics {
  const d: Diagnostics = {
    consoleErrors: [], consoleWarnings: [], pageErrors: [],
    localRequestFailures: [], localHttpErrors: [],
    externalRequestFailures: [], externalHttpErrors: [], requestCount: 0,
  };
  page.on('console', (m) => {
    // Prefix with the source URL so external tile errors can be told apart from local ones.
    const text = `${m.location().url || ''}|${m.text()}`.slice(0, 400);
    if (m.type() === 'error') d.consoleErrors.push(text);
    else if (m.type() === 'warning') d.consoleWarnings.push(text);
  });
  page.on('pageerror', (e) => d.pageErrors.push(e.message.slice(0, 400)));
  page.on('request', () => { d.requestCount++; });
  page.on('requestfailed', (r) => {
    const line = `${r.method()} ${r.url().slice(0, 220)} ${r.failure()?.errorText ?? ''}`;
    (isLocal(r.url()) ? d.localRequestFailures : d.externalRequestFailures).push(line);
  });
  page.on('response', (r) => {
    if (r.status() < 400) return;
    const line = `${r.status()} ${r.url().slice(0, 220)}`;
    (isLocal(r.url()) ? d.localHttpErrors : d.externalHttpErrors).push(line);
  });
  return d;
}

/** Persist the diagnostics record and attach it; `expectClean` fails on same-origin problems. */
export async function saveDiagnostics(d: Diagnostics, testInfo: TestInfo, label: string) {
  await testInfo.attach(`diagnostics-${label}`, {
    body: JSON.stringify(d, null, 2), contentType: 'application/json',
  });
}

/** Same-origin failures and uncaught page errors must be zero. External tile failures are reported only. */
export function expectNoLocalProblems(d: Diagnostics) {
  expect(d.pageErrors, 'uncaught page errors').toEqual([]);
  expect(d.localRequestFailures, 'failed same-origin requests').toEqual([]);
  expect(d.localHttpErrors, 'same-origin HTTP >= 400').toEqual([]);
  // Console errors are attributed by source URL; only local or source-less errors fail.
  const unexplained = d.consoleErrors.filter((line) => {
    const source = line.split('|')[0];
    return !source || isLocal(source);
  });
  expect(unexplained, 'console errors from local or unattributed sources').toEqual([]);
}

export async function shot(page: Page, testInfo: TestInfo, name: string) {
  await page.screenshot({ path: testInfo.outputPath(`${name}.png`) });
}

export async function openApp(page: Page, language?: 'en' | 'ar') {
  await page.goto('./', { waitUntil: 'load' });
  await expect(page.getByTestId('wallet-balance')).toHaveText(/3\.25/, { timeout: 20_000 });
  await expect(page.getByTestId('retry-storage')).toHaveCount(0);
  if (language === 'ar') await setLanguage(page, 'ar');
}

export async function setLanguage(page: Page, language: 'en' | 'ar') {
  const isArabic = await page.evaluate(() => document.documentElement.dir === 'rtl');
  if ((language === 'ar') === isArabic) return;
  await page.getByTestId('account-menu').click();
  await page.getByTestId('language-toggle').click();
  await expect(page.evaluate(() => document.documentElement.dir)).resolves.toBe(language === 'ar' ? 'rtl' : 'ltr');
  await page.keyboard.press('Escape').catch(() => undefined);
}

export async function openTrips(page: Page) {
  await page.getByTestId('account-menu').click();
  await page.getByTestId('menu-trips').click();
  await expect(page.getByTestId('trips-panel')).toBeVisible();
}

export async function closeTrips(page: Page) {
  await page.getByTestId('back-to-ride').click();
  await expect(page.getByTestId('trips-panel')).toHaveCount(0);
}

/** Request, confirm, and start a simulated instant ride; returns once the active card shows. */
export async function startInstantRide(page: Page) {
  await page.getByTestId('request-scooter').click();
  await expect(page.getByTestId('fee-modal')).toBeVisible();
  await page.getByTestId('fee-confirm').click();
  await expect(page.getByTestId('start-assigned-ride')).toBeVisible({ timeout: 20_000 });
  await page.getByTestId('start-assigned-ride').click();
  await expect(page.getByTestId('active-ride-card')).toBeVisible();
}

/** Press the existing Continue demo control until the arrival feedback appears. */
export async function continueUntilArrived(page: Page, maxClicks = 30) {
  for (let i = 0; i < maxClicks; i++) {
    if (await page.getByTestId('feedback-smooth').isVisible().catch(() => false)) return i;
    await page.getByTestId('advance-ride').click();
    await page.waitForTimeout(120);
  }
  await expect(page.getByTestId('feedback-smooth')).toBeVisible();
  return maxClicks;
}
