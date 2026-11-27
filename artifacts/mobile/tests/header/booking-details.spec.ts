import { expect, test } from '@playwright/test';

test('unavailable prepaid scooter details stay accessible without overflowing the main screen', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.addInitScript(() => localStorage.setItem('jeeny-terrainfit-state-v1', JSON.stringify({
    language: 'en', mode: 'route', walletJod: 2.71, brokenScooterIds: ['B'],
    bookings: [{
      id: 'bounded-prepaid', routeId: 'A', fareJod: .54, status: 'booked',
      createdAt: 1, walkAndSave: false, reverseDirection: false, reservedScooterId: 'B',
    }],
  })));
  await page.goto('./');
  await expect(page.getByTestId('wallet-balance')).toHaveText('2.71 JOD');
  await expect(page.getByTestId('retry-storage')).toHaveCount(0);
  await expect(page.getByTestId('booking-availability')).toBeInViewport({ ratio: 1 });
  await expect(page.getByTestId('cancel-reservation')).toBeInViewport({ ratio: 1 });
  await expect(page.getByTestId('start-prepaid-ride')).toBeDisabled();
  await page.getByTestId('booking-availability').click();
  await expect(page.getByTestId('booking-availability-close')).toBeFocused();
  const alternative = page.locator('[data-testid^="reassign-"]').first();
  await expect(alternative).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(alternative).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('booking-availability')).toBeFocused();
  await page.getByTestId('booking-availability').click();
  await alternative.click();
  await expect(page.getByTestId('booking-availability-close')).toHaveCount(0);
  await expect(page.getByTestId('booking-availability')).toHaveCount(0);
  await expect(page.getByTestId('start-prepaid-ride')).toBeEnabled();
  await expect(page.getByTestId('wallet-balance')).toHaveText('2.71 JOD');
});
