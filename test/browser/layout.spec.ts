import type { Page } from '@playwright/test';
import { expect, isUpright, scene, settled, SIZES, test } from './fixtures';

/**
 * Puts a series where the first of the rack goes, with the large name, so that every layout can
 * be checked as the opening one.
 */
async function openWith(page: Page, slug: string) {
  await page.goto('/');
  await page.evaluate((chosen) => {
    const first = document.querySelector('.scene.first');
    const next = document.querySelector(`[data-scene="${chosen}"]`);
    const name = first?.querySelector('.masthead');
    if (!first || !next || !name) throw new Error('No such scene');
    first.classList.remove('first', 'current');
    next.classList.add('first', 'current');
    name.className = 'masthead masthead-left';
    next.append(name);
  }, slug);
  await page.waitForLoadState('load');
}

const boxes = (page: Page, selector: string) =>
  page.locator(selector).evaluateAll((nodes) =>
    nodes.map((node) => {
      const { left, top, right, bottom } = node.getBoundingClientRect();
      return { left, top, right, bottom };
    }),
  );

for (const size of SIZES) {
  const desktop = !isUpright(size);

  test.describe(`at ${size.width}x${size.height}`, () => {
    test.use({ viewport: size });

    if (desktop) {
      test('a pair keeps most of each photo, flush with the sides', async ({ page }) => {
        for (const slug of ['menta-y-manteca', 'gloss']) {
          await page.goto('/');
          await page.locator(`[data-roll="${slug}"]`).click();
          await settled(page);
          const [left, right] = await page
            .locator(`[data-scene="${slug}"] img`)
            .evaluateAll((images: HTMLImageElement[]) =>
              images.map((image) => {
                const box = image.getBoundingClientRect();
                const natural = (box.width * image.naturalHeight) / image.naturalWidth;
                return { left: box.left, right: box.right, shown: box.height / natural };
              }),
            );
          expect(left?.left).toBeCloseTo(0, 0);
          expect(right?.right).toBeCloseTo(size.width, 0);
          expect(Math.min(left?.shown ?? 0, right?.shown ?? 0)).toBeGreaterThanOrEqual(0.779);
        }
      });
    }

    test('the name stays off the photos of an opening without a cover', async ({ page }) => {
      for (const slug of ['menta-y-manteca', 'sastreria', 'ciudad']) {
        await openWith(page, slug);
        if (size.width <= 600) {
          await expect(page.locator('.masthead')).toBeHidden();
          continue;
        }
        const [name] = await boxes(page, '.masthead');
        for (const photo of await boxes(page, `[data-scene="${slug}"] img`)) {
          const hidden = photo.right === photo.left;
          const apart =
            !name ||
            hidden ||
            name.right <= photo.left ||
            name.left >= photo.right ||
            name.bottom <= photo.top;
          expect(apart, `${slug}: ${JSON.stringify({ name, photo })}`).toBe(true);
          expect(name?.right).toBeLessThanOrEqual(size.width);
        }
      }
    });

    test('photos stay inside the screen', async ({ page }) => {
      await page.goto('/');
      for (const photo of await boxes(page, '.scene.current img')) {
        if (photo.right === photo.left) continue;
        expect(photo.left).toBeGreaterThanOrEqual(0);
        expect(photo.right).toBeLessThanOrEqual(size.width);
        // A screen shorter than the stage needs scrolls to the rest of it.
        expect(photo.bottom).toBeLessThanOrEqual(Math.max(size.height, 544));
      }
      await expect(scene(page, 'lila')).toBeVisible();
    });
  });
}

test('a gradient paper is as tall as its photo, so the two meet', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-roll="costa"]').click();
  await settled(page);

  const photos = page.locator('[data-scene="costa"] .photos');
  const image = await photos.locator('img').boundingBox();
  const paper = await photos.boundingBox();

  expect(image?.y).toBeCloseTo(paper?.y ?? 0, 0);
  expect(image?.height).toBeCloseTo(paper?.height ?? 0, 0);
  await expect(photos).toHaveCSS('background-image', /^linear-gradient/);
});

test('the name keeps its space when it sits on one line', async ({ page }) => {
  await openWith(page, 'menta-y-manteca');

  expect(await page.locator('.masthead').innerText()).toBe('Patricio Aumedes');
});
