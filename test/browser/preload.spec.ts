/**
 * The photos the home page opens with are asked for as soon as the page is read, before any
 * layout, each once and only on the screens that show it.
 */
import type { Page } from '@playwright/test';
import { DESKTOP_ONLY, expect, test } from './fixtures';
import { openingUrl } from './openings';

const SCREENS = [
  { name: 'a phone', viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 },
  { name: 'a tablet', viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2 },
  { name: 'a desktop', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  { name: 'a sharp desktop', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 },
];

/** Chromium warns of an unused preload a few seconds after the load event. */
const UNTIL_WARNED = 4000;

/** Loads a home page and reports how the photos of its first paper were asked for. */
async function opened(page: Page, path: string) {
  const requested: string[] = [];
  const warnings: string[] = [];
  page.on('request', (request) => requested.push(request.url()));
  page.on('console', (message) => {
    if (/preload/i.test(message.text())) warnings.push(message.text());
  });
  await page.goto(path, { waitUntil: 'load' });
  await page.waitForTimeout(UNTIL_WARNED);
  const photos = await page
    .locator('.scene.current .photos img')
    .evaluateAll((images: HTMLImageElement[]) =>
      images.map((image) => ({
        shown: image.checkVisibility(),
        url: image.currentSrc,
        key: new URL(image.src).pathname.split('/')[2] ?? '',
      })),
    );
  return { photos, requested, warnings };
}

for (const { name, viewport, deviceScaleFactor } of SCREENS) {
  test.describe(`on ${name}`, viewport.width > 600 ? DESKTOP_ONLY : {}, () => {
    test.use({ viewport, deviceScaleFactor });

    for (const [opening, path] of [
      ['a cover', '/'],
      ['a pair', openingUrl('menta-y-manteca')],
    ] as const) {
      test(`${opening} asks once for each photo shown`, async ({ page }) => {
        const { photos, requested, warnings } = await opened(page, path);
        const shown = photos.filter((photo) => photo.shown);
        const hidden = photos.filter((photo) => !photo.shown);

        expect(shown.length).toBeGreaterThan(0);
        for (const { url } of shown) {
          expect(requested.filter((one) => one === url)).toHaveLength(1);
        }
        for (const { key } of hidden) {
          expect(requested.filter((one) => one.includes(`/photos/${key}/`))).toEqual([]);
        }
        expect(warnings).toEqual([]);
      });

      test(`${opening} asks for its photos before the styles have come`, async ({ page }) => {
        const styles = Promise.withResolvers<undefined>();
        await page.route('**/assets/site-*.css', async (route) => {
          await styles.promise;
          await route.continue();
        });
        const asked = page.waitForRequest('**/photos/**', { timeout: UNTIL_WARNED });

        await page.goto(path, { waitUntil: 'commit' });
        await asked;

        styles.resolve(undefined);
        await page.waitForLoadState('load');
      });
    }
  });
}
