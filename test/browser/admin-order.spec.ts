/**
 * The order of every series, and of the rack. A new order must list all there are, so it is
 * refused when a series was added since the page was opened, as other tests do. These run alone:
 * after all the others, one at a time (playwright.config.ts).
 */
import type { Route } from '@playwright/test';

import { drag, firstPastSecond, ids } from './admin-drags';
import { ADMIN } from './admin-server';
import { expect, test } from './fixtures';

test.use({ baseURL: ADMIN });

test('series are put in order', async ({ page }) => {
  await page.goto('/admin');

  await firstPastSecond(page);
});

test('the papers of the home page are put in order', async ({ page }) => {
  await page.goto('/admin/home');

  await firstPastSecond(page);
});

test('an order that is refused goes back, and says why', async ({ page, problems }) => {
  await page.goto('/admin');
  await page.route('**/order', (route) =>
    route.fulfill({ status: 422, json: { error: 'Invented refusal' } }),
  );
  const before = await ids(page);

  await drag(page, 0, 1);

  await expect(page.getByRole('alert')).toHaveText('Invented refusal');
  expect(await ids(page)).toEqual(before);
  problems.splice(0);
});

test('an order that does not get through says why, each in its way', async ({ page, problems }) => {
  await page.goto('/admin');
  const before = await ids(page);

  for (const [fail, said] of [
    [(route: Route) => route.abort('internetdisconnected'), 'no connection'],
    [(route: Route) => route.fulfill({ status: 403, body: 'Forbidden' }), 'sign-in may have ended'],
    [(route: Route) => route.fulfill({ status: 500, body: 'Failed' }), 'the server failed'],
  ] as const) {
    await page.route('**/order', fail, { times: 1 });
    await drag(page, 0, 1);
    await expect(page.getByRole('alert')).toContainText(said);
    expect(await ids(page)).toEqual(before);
  }
  problems.splice(0);
});
