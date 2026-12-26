/** The home page under less usual circumstances. */
import type { Page } from '@playwright/test';
import {
  DESKTOP_ONLY,
  expect,
  FORCED_COLOURS,
  PHONE,
  roll,
  scene,
  settled,
  test,
} from './fixtures';

const onShow = async (page: Page, slug: string) => {
  await expect(roll(page, slug)).toHaveAttribute('aria-current', 'true');
  await expect(scene(page, slug)).toBeVisible();
};

test.describe('with forced colours', FORCED_COLOURS, () => {
  test.use({ viewport: PHONE });

  test('the unlabelled papers of a phone can still be told apart', async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active' });
    await page.goto('/');

    await expect(roll(page, 'ciudad')).toHaveCSS('forced-color-adjust', 'none');
    await expect(roll(page, 'ciudad')).toHaveCSS('background-color', 'rgb(107, 36, 18)');
    await expect(roll(page, 'ciudad')).toHaveCSS('border-top-width', '1px');
  });
});

for (const motion of ['no-preference', 'reduce'] as const) {
  test(`a double click on a segment only chooses it, with motion ${motion}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: motion });
    await page.goto('/');

    await roll(page, 'gloss').dblclick();

    await settled(page);
    await onShow(page, 'gloss');
    await expect(page).toHaveURL('/');
  });
}

test(
  'coming back finds the series that was open, without dropping it again',
  DESKTOP_ONLY,
  async ({ page }) => {
    await page.goto('/');
    await roll(page, 'gris').click();
    await settled(page);
    await page.locator('[data-this-series]').click();
    await expect(page).toHaveURL('/series/gris');

    await page.goBack();

    await onShow(page, 'gris');
    await expect(page.locator('[data-credits="gris"]')).toBeVisible();
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
    await expect(page).toHaveURL('/');
  },
);

test('coming back to a page that is painted before its script changes nothing before the eyes', async ({
  page,
}) => {
  await page.goto('/');
  await roll(page, 'gris').click();
  await settled(page);
  // Safari and Firefox paint the page as it was served before the script puts the series back.
  await page.route('**/assets/rack-*.js', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 500));
    await route.continue();
  });

  // And their photos may not be there yet when it does, even ones they had before.
  await page.route('**/photos/**', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    await route.continue();
  });

  await page.reload();
  await onShow(page, 'gris');
  const fading = () =>
    page.evaluate(() =>
      document.getAnimations().map((animation) => (animation as CSSTransition).transitionProperty),
    );

  expect(await fading()).toEqual([]);
  await expect(scene(page, 'gris').locator('img:visible')).toHaveJSProperty('complete', true);
  expect(await fading()).toEqual([]);
});

for (const path of ['/', '/work', '/series/sastreria']) {
  test(`a photo that fails leaves its paper on ${path}`, async ({ page, problems }) => {
    let refused = 0;
    await page.route('**/photos/**', (route) => {
      refused++;
      return route.abort();
    });
    await page.goto(path);
    const images = page.locator('img:visible');

    await expect(images.first()).toHaveCSS('opacity', '0');
    expect(refused).toBeGreaterThan(0);
    // Chromium reports the requests aborted above and the other engines say nothing of them.
    // Nothing else is wrong.
    await page.waitForLoadState('networkidle');
    expect(problems.filter((problem) => !problem.includes('ERR_FAILED'))).toEqual([]);
    problems.length = 0;
  });
}
