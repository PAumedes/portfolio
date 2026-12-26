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
