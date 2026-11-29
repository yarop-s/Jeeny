import { expect, test } from '@playwright/test';
import { expectNoLocalProblems, instrument, openApp, saveDiagnostics } from './support';

test('exported map loads raster sources and confirms a station selection', async ({ page }, testInfo) => {
  const diagnostics = instrument(page);
  await openApp(page);
  // External imagery can fail independently; the exported app must still create
  // its real tile sources rather than silently removing the raster layer.
  await expect(page.locator('img[src*="tile.openstreetmap.org"]').first()).toBeAttached();
  await page.getByTestId('where-to').click();
  await page.getByTestId('map-select-destination').click();
  await page.getByTestId('map-fullscreen').click();
  const map = page.getByTestId('campus-map-fullscreen');
  await expect(map).toBeVisible();
  await map.getByTestId('map-station-engineering').click();
  await expect(map.getByTestId('map-draft-confirm')).toBeEnabled();
  await map.getByTestId('map-draft-confirm').click();
  await page.getByTestId('map-fullscreen-close').click();
  await expect(page.getByTestId('destination-name')).toContainText('Engineering');
  await expect(page.getByTestId('retry-storage')).toHaveCount(0);
  await saveDiagnostics(diagnostics, testInfo, 'map-station-pick');
  expectNoLocalProblems(diagnostics);
});
