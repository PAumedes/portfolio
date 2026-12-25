/**
 * Dragging into order, on the photos of a series of each test's own. The orders of the series and
 * of the rack are in admin-order.spec.ts, as every test here shares those lists.
 */
import type { CDPSession, Page, Route } from '@playwright/test';

import { centre, drag, firstPastSecond, ids } from './admin-drags';
import { newSeries, picture, upload } from './admin-pages';
import { ADMIN } from './admin-server';
import { expect, PHONE, test } from './fixtures';

test.use({ baseURL: ADMIN });

async function seriesOfThree(page: Page, title: string): Promise<void> {
  const id = await newSeries(page, title);
  const photo = await picture(300, 450, '#dddddd');
  for (let number = 0; number < 3; number++) await upload(page, id, photo);
  await page.reload();
}

test.describe('with a mouse', () => {
  test('photos of a series are put in order, and numbered anew', async ({ page }) => {
    await seriesOfThree(page, 'Dragged');

    await firstPastSecond(page);

    await expect(page.locator('#sheet [data-number]')).toHaveText(['1', '2', '3']);
  });

  test('an order that is refused goes back, and says why', async ({ page, problems }) => {
    await seriesOfThree(page, 'Refused drag');
    await page.route('**/order', (route) =>
      route.fulfill({ status: 422, json: { error: 'Invented refusal' } }),
    );
    const before = await ids(page);

    await drag(page, 0, 2);

    await expect(page.getByRole('alert')).toHaveText('Invented refusal');
    expect(await ids(page)).toEqual(before);
    problems.splice(0);
  });

  test('an order that does not get through says why, each in its way', async ({
    page,
    problems,
  }) => {
    await seriesOfThree(page, 'Unsent');
    const before = await ids(page);

    for (const [fail, said] of [
      [(route: Route) => route.abort('internetdisconnected'), 'no connection'],
      [
        (route: Route) => route.fulfill({ status: 403, body: 'Forbidden' }),
        'sign-in may have ended',
      ],
      [(route: Route) => route.fulfill({ status: 500, body: 'Failed' }), 'the server failed'],
    ] as const) {
      await page.route('**/order', fail, { times: 1 });
      await drag(page, 0, 2);
      await expect(page.getByRole('alert')).toContainText(said);
      expect(await ids(page)).toEqual(before);
    }
    problems.splice(0);
  });

  test('a click still opens what it is on', async ({ page }) => {
    await seriesOfThree(page, 'Clicked');

    await page.locator('#sheet a').first().click();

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
    await seriesOfThree(page, 'Swiped');
    const before = await ids(page);
    const from = await centre(page.locator('#sheet a').first());
    const scrolled = () => page.evaluate(() => window.scrollY);
    const start = await scrolled();

    await swipe(page, from, { x: from.x, y: from.y - 250 });

    await expect.poll(scrolled).toBeGreaterThan(start + 100);
    expect(await ids(page)).toEqual(before);
  });

  test('a finger that rests on a photo first drags it, and the page stays', async ({ page }) => {
    await seriesOfThree(page, 'Held');
    const before = await ids(page);
    const items = page.locator('#sheet a');
    const to = await centre(items.nth(1));
    const from = await centre(items.first());
    const start = await page.evaluate(() => window.scrollY);
    const saved = page.waitForResponse(/\/order$/);

    await swipe(page, from, to, 600);

    expect((await saved).status()).toBe(200);
    expect(await ids(page)).toEqual([before[1], before[0], before[2]]);
    expect(await page.evaluate(() => window.scrollY)).toBe(start);
    await expect(page).toHaveURL(/\/admin\/series\/\d+$/);
  });
});
