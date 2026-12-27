import type { Locator } from '@playwright/test';
import { DESKTOP_ONLY, expect, opacity, PHONE, test } from './fixtures';

const developed = (tile: Locator) => expect.poll(() => opacity(tile.locator('img'))).toBe(1);
const plain = (tile: Locator) => expect.poll(() => opacity(tile.locator('img'))).toBe(0);

test.beforeEach(async ({ page }) => {
  await page.goto('/work');
});

test('pointing at a tile swaps paper and photo', DESKTOP_ONLY, async ({ page }) => {
  const paper = page.locator('.tile:not(.developed)').first();
  const photo = page.locator('.tile.developed').first();
  await plain(paper);
  await developed(photo);

  await paper.hover();
  await developed(paper);
  await photo.hover();
  await plain(photo);
  await plain(paper);
});

test('focusing a tile with the keyboard swaps it too', async ({ page }) => {
  const first = page.locator('.tile').first();
  const startsDeveloped = await first.evaluate((tile) => tile.classList.contains('developed'));
  for (let press = 0; press < 10; press++) {
    await page.keyboard.press('Tab');
    if (await first.evaluate((tile) => tile === document.activeElement)) break;
  }

  await expect(first).toBeFocused();
  await expect.poll(() => opacity(first.locator('img'))).toBe(startsDeveloped ? 0 : 1);
});

test('landscapes take two columns', async ({ page }) => {
  const wide = await page.locator('.tile.wide').first().boundingBox();
  const tall = await page.locator('.tile:not(.wide)').first().boundingBox();

  expect(wide?.width).toBeCloseTo((tall?.width ?? 0) * 2, -1);
});

test.describe('on a touch screen', () => {
  test.use({ viewport: PHONE, hasTouch: true, isMobile: true });

  test('a plain tile develops when it scrolls into view', async ({ page }) => {
    const last = page.locator('.tile:not(.developed)').last();
    await plain(last);

    await last.scrollIntoViewIfNeeded();

    await developed(last);
  });
});

test.describe('on a touch screen without JavaScript', () => {
  test.use({ viewport: PHONE, hasTouch: true, isMobile: true, javaScriptEnabled: false });

  test('every photo shows', async ({ page }) => {
    for (const tile of await page.locator('.tile').all()) await developed(tile);
  });
});

for (const size of [{ width: 1440, height: 900 }, { width: 820, height: 1180 }, PHONE]) {
  test(`at ${size.width}x${size.height}, the tiles start under a slim row`, async ({ page }) => {
    await page.setViewportSize(size);

    const header = await page.locator('.site-header').boundingBox();
    const tiles = await page
      .locator('.tile')
      .evaluateAll((nodes) =>
        nodes.map((node) => node.getBoundingClientRect().top + window.scrollY),
      );

    expect(header?.height).toBeLessThanOrEqual(80);
    expect(Math.min(...tiles)).toBeCloseTo((header?.y ?? 0) + (header?.height ?? 0), 0);
    await expect(page.getByRole('heading', { level: 1, name: 'Todo el trabajo' })).toHaveCount(1);
  });
}
