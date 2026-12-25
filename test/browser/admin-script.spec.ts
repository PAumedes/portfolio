/** What the script of the admin adds: it makes the plain forms pleasant. */
import type { Page } from '@playwright/test';

import { ADMIN } from './admin-server';
import { newSeries } from './admin-pages';
import { expect, PHONE, test } from './fixtures';

test.use({ baseURL: ADMIN });

/** The questions a page asked before letting itself be left, each answered with no. */
function leaving(page: Page): string[] {
  const asked: string[] = [];
  page.on('dialog', (dialog) => {
    asked.push(dialog.type());
    void dialog.dismiss();
  });
  return asked;
}

test.describe('unsaved changes', () => {
  test.use({ viewport: PHONE });

  test('are asked about before leaving, and not after saving them', async ({ page }) => {
    await newSeries(page, 'Unsaved');
    const asked = leaving(page);
    const address = page.locator('#details').getByLabel('Publication');

    await address.fill('Invented Magazine');
    await page.getByRole('link', { name: 'People', exact: true }).click();
    await expect.poll(() => asked).toEqual(['beforeunload']);
    await expect(address).toHaveValue('Invented Magazine');

    await page.getByRole('button', { name: 'Save details' }).click();
    await expect(page.locator('#details').getByRole('status')).toHaveText('Saved');
    await page.getByRole('link', { name: 'People', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'People' })).toBeVisible();
    expect(asked).toHaveLength(1);
  });

  test('of one section are asked about when another is saved', async ({ page }) => {
    await newSeries(page, 'Two sections');
    const asked = leaving(page);
    await page.locator('#details').getByLabel('Publication').fill('Invented Magazine');

    await page.getByRole('button', { name: 'Save look' }).click();

    await expect.poll(() => asked).toEqual(['beforeunload']);
  });

  test('include what a refused save sent back', async ({ page, problems }) => {
    await newSeries(page, 'Refused and kept');
    await page.locator('#details').getByLabel('Address').fill('Not an address');
    await page.getByRole('button', { name: 'Save details' }).click();
    await expect(page.locator('#details')).toContainText('small letters');
    // The browser reports the 422 itself.
    problems.splice(0);
    const asked = leaving(page);

    await page.getByRole('link', { name: 'People', exact: true }).click();

    await expect.poll(() => asked).toEqual(['beforeunload']);
  });
});
