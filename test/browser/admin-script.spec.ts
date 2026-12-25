/** What the script of the admin adds: it makes the plain forms pleasant. */
import type { Locator, Page } from '@playwright/test';

import { ADMIN } from './admin-server';
import { newSeries, seriesWithPhoto } from './admin-pages';
import sharp from 'sharp';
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

/** The channels of a colour field, to compare colours that JPEG has shifted a little. */
async function channels(field: Locator): Promise<number[]> {
  const hex = await field.inputValue();
  return [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
}

async function expectColour(field: Locator, hex: string): Promise<void> {
  const wanted = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
  for (const [at, channel] of (await channels(field)).entries()) {
    expect(Math.abs(channel - (wanted[at] ?? 0))).toBeLessThanOrEqual(6);
  }
}

test.describe('the look', () => {
  test('says as the colours change whether the ink can be read, and shows them', async ({
    page,
  }) => {
    await seriesWithPhoto(page, 'Live');
    const look = page.locator('#look');
    const sample = look.locator('[data-sample]');
    await expect(sample).toBeVisible();

    await look.getByLabel(/^Ink \(/).fill('#eeeeee');
    await expect(look.locator('[data-contrast]')).toContainText('Hard to read');
    await expect(sample).toHaveCSS('color', 'rgb(238, 238, 238)');

    await look.getByLabel('Colour 1', { exact: true }).fill('#101010');
    await expect(look.locator('[data-contrast]')).toContainText('Easy to read');
    await expect(sample).toHaveCSS('background-color', 'rgb(16, 16, 16)');

    await look.getByRole('radio', { name: /^Single/ }).check();
    await expect(sample.locator('img')).toHaveCSS('mask-image', /gradient/);
    await look.getByRole('radio', { name: /^Cover/ }).check();
    await expect(sample.locator('img')).toHaveCSS('mask-image', 'none');
  });

  test('suggests colours from a photo, and saves none until told', async ({ page }) => {
    await seriesWithPhoto(page, 'Suggested');
    const look = page.locator('#look');
    const paper = look.getByLabel('Colour 1', { exact: true });

    await look.getByRole('button', { name: 'Suggest colours' }).click();
    await look.getByRole('button', { name: 'Use this paper' }).click();
    await expectColour(paper, '#f4d9e8');
    const ink = look.getByRole('button', { name: /^Use ink/ }).first();
    const name = (await ink.getAttribute('aria-label')) ?? '';
    await ink.click();
    await expect(look.getByLabel(/^Ink \(/)).toHaveValue(name.replace('Use ink ', ''));
    await expect(look.locator('[data-contrast]')).toContainText('Easy to read');
    await expect(look).not.toContainText('too busy');
    const stored = await (await page.request.get(page.url())).text();
    expect(stored).toContain('value="#ffffff"');

    await look.getByRole('button', { name: 'Save look' }).click();
    await expect(look.getByRole('status')).toHaveText('Saved');
    await expectColour(paper, '#f4d9e8');
  });

  test('takes every colour of a graded paper into use', async ({ page }) => {
    const graded = Buffer.from(
      '<svg width="600" height="900"><linearGradient id="g" x2="0" y2="1">' +
        '<stop offset="0" stop-color="#e0e8f0"/><stop offset="1" stop-color="#506880"/>' +
        '</linearGradient><rect width="600" height="900" fill="url(#g)"/></svg>',
    );
    await seriesWithPhoto(page, 'Graded', await sharp(graded).jpeg().toBuffer());
    const look = page.locator('#look');

    await look.getByRole('button', { name: 'Suggest colours' }).click();
    await look.getByRole('button', { name: 'Use this paper' }).click();

    await expect(look.getByLabel('Use colour 2')).toBeChecked();
    await expect(look.getByLabel('Colour 2', { exact: true })).toBeVisible();
    await look.getByRole('button', { name: 'Save look' }).click();
    await expect(look.getByRole('status')).toHaveText('Saved');
    await expect(look.getByLabel('Use colour 2')).toBeChecked();
  });
});
