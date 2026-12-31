/**
 * Dragging into order, on the photos of a series of each test's own. The orders of the series and
 * of the rack are in admin-order.spec.ts, as every test here shares those lists.
 */
import type { CDPSession, Page } from '@playwright/test';

import { centre, drag, ids } from './admin-drags';
import { newSeries, picture, toNewPage, upload } from './admin-pages';
import { ADMIN } from './admin-server';
import { expect, PHONE, test } from './fixtures';

test.use({ baseURL: ADMIN });

async function seriesOfThree(page: Page, title: string, photos = 3): Promise<void> {
  const id = await newSeries(page, title);
  const photo = await picture(300, 450, '#dddddd');
  for (let number = 0; number < photos; number++) await upload(page, id, photo);
  await page.reload();
}

const ticked = (page: Page) => page.locator('#sheet input[name="opens"]:checked');
const tapped = (page: Page) => page.locator('[data-opening-order]');

test.describe('with a mouse', () => {
  test('photos are put in order and numbered anew, to be saved by Save', async ({ page }) => {
    await seriesOfThree(page, 'Dragged');
    const before = await ids(page);
    const after = [before[1], before[0], before[2]];
    await drag(page, 0, 1);

    expect(await ids(page)).toEqual(after);
    await expect(page.locator('#sheet [data-number]')).toHaveText(['1', '2', '3']);
    // The drag tapped nothing: what opens by itself follows the order.
    await expect(tapped(page)).toHaveValue('');
    await expect(ticked(page)).toHaveAttribute('value', after[0] ?? '');
    await toNewPage(page, () => page.getByRole('button', { name: 'Save', exact: true }).click());
    await expect(page.locator('.topbar').getByRole('status')).toHaveText('Saved');
    expect(await ids(page)).toEqual(after);
  });

  test('a click ticks the photo, and its link opens its page', async ({ page }) => {
    await seriesOfThree(page, 'Clicked');

    await page.locator('#sheet [data-handle]').nth(1).click();
    await expect(page.locator('#sheet input[name="opens"]').nth(1)).toBeChecked();
    await page.locator('#sheet [data-handle]').nth(1).click();

    await page.locator('#sheet a.edit').first().click();

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Photo 1 of 3');
  });
});

test.describe('with a finger', () => {
  test.use({ viewport: PHONE, hasTouch: true, isMobile: true });

  type Point = { x: number; y: number };
  const touch = (session: CDPSession, type: 'touchStart' | 'touchMove' | 'touchEnd', at?: Point) =>
    session.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [at] : [] });

  async function swipe(page: Page, from: Point, to: Point, rest = 0): Promise<void> {
    const session = await page.context().newCDPSession(page);
    await touch(session, 'touchStart', from);
    await page.waitForTimeout(rest);
    for (let step = 1; step <= 10; step++) {
      const part = step / 10;
      await touch(session, 'touchMove', {
        x: from.x + (to.x - from.x) * part,
        y: from.y + (to.y - from.y) * part,
      });
      await page.waitForTimeout(16);
    }
    await touch(session, 'touchEnd');
  }

  test('a swipe over the sheet scrolls the page and moves nothing', async ({ page }) => {
    // Enough to have somewhere to scroll to.
    await seriesOfThree(page, 'Swiped', 12);
    const before = await ids(page);
    const from = await centre(page.locator('#sheet [data-handle]').first());
    const scrolled = () => page.evaluate(() => window.scrollY);
    const start = await scrolled();

    await swipe(page, from, { x: from.x, y: from.y - 250 });

    await expect.poll(scrolled).toBeGreaterThan(start + 100);
    expect(await ids(page)).toEqual(before);
  });

  test('a finger that rests on a photo first drags it, and the page stays', async ({ page }) => {
    await seriesOfThree(page, 'Held');
    const before = await ids(page);
    const items = page.locator('#sheet [data-handle]');
    const to = await centre(items.nth(1));
    const from = await centre(items.first());
    const start = await page.evaluate(() => window.scrollY);

    await swipe(page, from, to, 600);

    await expect(tapped(page)).toHaveValue('');
    expect(await ids(page)).toEqual([before[1], before[0], before[2]]);
    expect(await page.evaluate(() => window.scrollY)).toBe(start);
    await expect(page).toHaveURL(/\/admin\/series\/\d+$/);
  });
});
