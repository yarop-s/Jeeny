import { expect, test, type Page } from '@playwright/test';
import type { CompletedTrip } from '../../src/state/RiderContext';

const STORAGE_KEY = 'jeeny-terrainfit-state-v1';
const trip: CompletedTrip = {
  id: 'saved-reward-trip', routeId: 'A', scooterId: 'B', feedback: 'smooth',
  completedAt: 1, fareJod: 0.45, arrivalPercent: 30, incidentApproved: false,
  incidentReported: false, uphillPoints: 10, startBatteryPercent: 48,
  parkingApproved: true, deficitEligible: true, requestId: 'saved-request',
  destinationZone: 'SHAFA', eligibleAtCompletion: true,
};

async function openRewards(page: Page) {
  await page.getByTestId('account-menu').click();
  await page.getByTestId('rewards-open').click();
  await expect(page.getByTestId('screen-rewards')).toBeVisible();
}

for (const language of ['en', 'ar'] as const) {
  test(`rewards shows only benefits and preserves saved points / ${language}`, async ({ page }) => {
    // A valid saved wallet and two trips exercise formerly conditional claim and
    // pagination controls. Seed once, so reload must use the surviving record.
    const saved = {
      language, walletJod: 2.17, rewardPoints: 75,
      trips: [trip, { ...trip, id: 'second-saved-trip', completedAt: 2 }],
      claimedDeficitRideIds: ['second-saved-trip'],
      claimedParkingRideIds: ['second-saved-trip'], quizClaimed: true,
    };
    await page.addInitScript(({ key, value }) => {
      if (!sessionStorage.getItem('rewards-test-seeded')) {
        localStorage.setItem(key, JSON.stringify(value));
        sessionStorage.setItem('rewards-test-seeded', 'true');
      }
    }, { key: STORAGE_KEY, value: saved });
    await page.goto('./');

    const assertHydrated = async () => {
      // The non-default wallet proves successful hydration, not just a finished
      // load. An error must never count as a successful persistence check.
      await expect(page.getByTestId('wallet-balance')).toHaveText('2.17 JOD');
      await expect(page.getByTestId('retry-storage')).toHaveCount(0);
    };
    const assertSaved = async () => {
      const record = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), STORAGE_KEY);
      // The unchanged provider can fill defaults and persist background pause
      // state during reload. Every original saved field must remain exact.
      for (const [key, value] of Object.entries(saved)) expect(record[key]).toEqual(value);
    };
    const assertBenefits = async () => {
      const screen = page.getByTestId('screen-rewards');
      await expect(screen.getByRole('heading')).toHaveText(language === 'ar' ? 'المكافآت والهدايا' : 'Rewards & Benefits');
      await expect(page.getByTestId('reward-points')).toHaveText('75 pts');
      await expect(screen.getByText(language === 'ar' ? 'نقاط المكافآت' : 'Reward points', { exact: true })).toBeVisible();
      const benefits = language === 'ar' ? [
        '+10 لرحلة صعود آمنة مكتملة',
        '+5 للوقوف في منطقة معتمدة',
        '+10 للإنهاء في منطقة يطلبها المشغّل',
        'لا نقاط للسرعة أو المسافة.',
      ] : [
        '+10 for a completed eligible hill trip',
        '+5 for an approved parking zone',
        '+10 for finishing in an operator-requested zone',
        'Never awarded for speed or distance.',
      ];
      for (const text of benefits) await expect(screen.getByText(text, { exact: true })).toBeVisible();
      // The benefits card is the very next sibling after the balance card.
      const nextCard = page.getByTestId('reward-points').locator('..').locator('xpath=following-sibling::*[1]');
      for (const text of benefits) await expect(nextCard.getByText(text, { exact: true })).toBeVisible();
      await expect(screen.getByRole('tablist')).toHaveCount(0);
      await expect(screen.getByRole('tab')).toHaveCount(0);
      await expect(screen.locator('[data-testid^="rewards-tab-"], [data-testid^="claim-"], [data-testid^="quiz-"], [data-testid="rewards-prev"], [data-testid="rewards-next"]')).toHaveCount(0);
      await expect(screen.getByText(/Trip rewards|Quiz|Same 1\.2 km|No trips yet|مكافآت الرحلات|اختبار|المسافة 1\.2 كم/)).toHaveCount(0);
      await expect(screen.getByText(/Try again|Correct ·|already claimed|حاول مجدداً|صحيح ·|تم استلام المكافأة/)).toHaveCount(0);
      // No replacement claim/redeem actions: only the original bottom return.
      await expect(screen.getByRole('button')).toHaveCount(1);
      for (const id of ['back-to-ride', 'back-to-ride-bottom']) {
        await expect(page.getByTestId(id)).toHaveText(language === 'ar' ? 'العودة للرحلة' : 'Back to ride');
      }
      await expect(page.getByTestId('retry-storage')).toHaveCount(0);
      await assertSaved();
    };

    await assertHydrated();
    for (const back of ['back-to-ride', 'back-to-ride-bottom']) {
      await openRewards(page);
      await assertBenefits();
      await page.getByTestId(back).click();
      await expect(page.getByTestId('screen-rewards')).toHaveCount(0);
      await expect(page.getByTestId('where-to')).toBeVisible();
      await assertHydrated();
      await assertSaved();
    }
    await page.reload();
    await assertHydrated();
    await openRewards(page);
    await assertBenefits();
  });
}
