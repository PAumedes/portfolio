/**
 * The order of every series, and of the rack. A new order must list all there are, so it is
 * refused when a series was added since the page was opened, as other tests do. These run alone:
 * after all the others, one at a time (playwright.config.ts).
 */
import { firstPastSecond } from './admin-drags';
import { ADMIN } from './admin-server';
import { test } from './fixtures';

test.use({ baseURL: ADMIN });

test('series are put in order', async ({ page }) => {
  await page.goto('/admin');

  await firstPastSecond(page);
});

test('the papers of the home page are put in order', async ({ page }) => {
  await page.goto('/admin/home');

  await firstPastSecond(page);
});
