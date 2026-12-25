/** The file the browser chooses for each photo, against how large the photo is drawn. */
import type { Page } from '@playwright/test';
import { expect, roll, scene, test } from './fixtures';
import { OPENINGS, openingUrl } from './openings';

const SCREENS = [
  { name: 'a phone', viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 },
  { name: 'a small phone', viewport: { width: 360, height: 640 }, deviceScaleFactor: 2 },
  { name: 'a tablet', viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2 },
  { name: 'a desktop', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  { name: 'a sharp desktop', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 },
  { name: 'a small laptop', viewport: { width: 1024, height: 700 }, deviceScaleFactor: 1 },
];

/** Every photo on show within `selector` whose file is too small or needlessly large. */
async function wrongFiles(page: Page, selector: string): Promise<string[]> {
  const wrong: string[] = [];
  const photos = page.locator(`${selector} img:visible`);
  expect(await photos.count()).toBeGreaterThan(0);
  for (const photo of await photos.all()) {
    await photo.scrollIntoViewIfNeeded();
    const found = await photo.evaluate(async (image: HTMLImageElement) => {
      await image.decode();
      const box = image.getBoundingClientRect();
      const ratio = image.width && Number(image.getAttribute('width'));
      const shape = ratio / Number(image.getAttribute('height'));
      const fit = getComputedStyle(image).objectFit === 'contain' ? Math.min : Math.max;
      const needed = fit(box.width, box.height * shape) * devicePixelRatio;
      const widths = image.srcset.split(', ').map((one) => Number(one.split(' ')[1]?.slice(0, -1)));
      const chosen = Number(/(\d+)\.webp$/.exec(image.currentSrc)?.[1]);
      return { needed: Math.floor(needed), chosen, widths, alt: image.alt };
    });
    const { needed, chosen, widths, alt } = found;
    const at = widths.indexOf(chosen);
    const enough = widths.findIndex((width) => width >= needed);
    const ideal = enough < 0 ? widths.length - 1 : enough;
    if (at < ideal || at > ideal + 1) {
      wrong.push(`${alt}: needs ${needed} px, got ${chosen} of ${widths.join(', ')}`);
    }
  }
  return wrong;
}

/** How much the page has moved under the reader, as the browser scores it. */
const layoutShift = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        let score = 0;
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) score += (entry as unknown as Shift).value;
        }).observe({ type: 'layout-shift', buffered: true });
        setTimeout(() => {
          resolve(score);
        }, 300);
      }),
  );

interface Shift {
  readonly value: number;
}

for (const { name, viewport, deviceScaleFactor } of SCREENS) {
  test.describe(`on ${name}`, () => {
    test.use({ viewport, deviceScaleFactor, contextOptions: { reducedMotion: 'reduce' } });

    test('every paper of the home page gets files large enough', async ({ page }) => {
      await page.goto('/');
      const slugs = await page
        .locator('[data-roll]')
        .evaluateAll((rolls) => rolls.map((one) => one.getAttribute('data-roll') ?? ''));
      const wrong: string[] = [];
      for (const [index, slug] of slugs.entries()) {
        if (index > 0) await roll(page, slug).click();
        await expect(scene(page, slug)).toBeVisible();
        wrong.push(...(await wrongFiles(page, `[data-scene="${slug}"]`)));
      }

      expect(wrong).toEqual([]);
    });

    test('each layout that opens the home page gets files large enough', async ({ page }) => {
      for (const { slug } of OPENINGS) {
        await page.goto(openingUrl(slug));

        expect(await wrongFiles(page, `[data-scene="${slug}"]`), slug).toEqual([]);
      }
    });

    for (const path of ['/', '/work', '/series/lila', '/series/ciudad']) {
      test(`${path} stays put as its photos arrive`, async ({ page }) => {
        // Held back, so that they arrive after the page is laid out.
        await page.route('**/photos/**', async (route) => {
          await new Promise((resolve) => setTimeout(resolve, 300));
          await route.continue();
        });
        await page.goto(path, { waitUntil: 'networkidle' });

        expect(await layoutShift(page)).toBeLessThan(0.01);
      });
    }

    for (const path of ['/work', '/series/lila', '/series/sastreria', '/series/ciudad']) {
      test(`${path} gets files large enough`, async ({ page }) => {
        await page.goto(path);

        expect(await wrongFiles(page, 'main')).toEqual([]);
      });
    }
  });
}
