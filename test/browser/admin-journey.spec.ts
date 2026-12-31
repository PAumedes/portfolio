/**
 * The admin from end to end with its script, as the owner adds a series: the one journey of the
 * admin that runs in every engine (playwright.config.ts).
 */
import { ADMIN } from './admin-server';
import { newSeries, openPart, picture, toNewPage } from './admin-pages';
import { expect, test } from './fixtures';

test.use({ baseURL: ADMIN });

test('a photo is added by the script, described, and published', async ({ page }, info) => {
  // Each project leaves its own on the server.
  const title = `Journey in ${info.project.name}`;
  await newSeries(page, title);
  await openPart(page, 'Details');
  const slug = await page.locator('#details').getByLabel('Address').inputValue();

  await openPart(page, 'Photos');
  await page.getByLabel(/^Add photos/).setInputFiles({
    name: 'invented.jpg',
    mimeType: 'image/jpeg',
    buffer: await picture(900, 1350, '#f4d9e8'),
  });
  await expect(page.locator('#sheet li')).toHaveCount(1);
  await page.locator('#sheet a.edit').click();
  await page.getByLabel('Description in Spanish').fill('Un bloque sobre rosa');
  await page.getByLabel('Description in English').fill('A block on pink');
  await page.getByRole('button', { name: 'Save photo' }).click();
  await expect(page.getByRole('status')).toHaveText('Saved');
  await page.getByRole('link', { name: `All photos of ${title}` }).click();

  // The editor says "Saved" before Publish too: going on then would cut the publishing short.
  await toNewPage(page, () => page.getByRole('button', { name: 'Publish', exact: true }).click());
  await expect(page.locator('.topbar').getByRole('status')).toHaveText('Saved');
  await page.goto(`/en/series/${slug}`);

  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
  const photo = page.getByRole('img', { name: 'A block on pink' });
  await expect
    .poll(() => photo.evaluate((node: HTMLImageElement) => node.naturalWidth))
    .toBeGreaterThan(0);
});
