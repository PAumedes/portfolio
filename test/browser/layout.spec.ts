import type { Page } from '@playwright/test';
import { DESKTOP_ONLY, expect, isUpright, scene, settled, SIZES, test } from './fixtures';
import { OPENINGS, openingUrl } from './openings';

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
                const natural =
                  (box.width * Number(image.getAttribute('height'))) /
                  Number(image.getAttribute('width'));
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
      for (const { slug } of OPENINGS) {
        await page.goto(openingUrl(slug));
        await expect(page.locator('.scene.first')).toHaveAttribute('data-scene', slug);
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
        // Half a pixel more, for the fractions an engine lays out in.
        expect(photo.bottom).toBeLessThan(Math.max(size.height, 544) + 0.5);
      }
      await expect(scene(page, 'lila')).toBeVisible();
    });
  });
}

test(
  'a gradient paper is as tall as its photo, so the two meet',
  DESKTOP_ONLY,
  async ({ page }) => {
    await page.goto('/');
    await page.locator('[data-roll="costa"]').click();
    await settled(page);

    const photos = page.locator('[data-scene="costa"] .photos');
    const image = await photos.locator('img').boundingBox();
    const paper = await photos.boundingBox();

    expect(image?.y).toBeCloseTo(paper?.y ?? 0, 0);
    expect(image?.height).toBeCloseTo(paper?.height ?? 0, 0);
    await expect(photos).toHaveCSS('background-image', /^linear-gradient/);
  },
);

test('the name keeps its space when it sits on one line', async ({ page }) => {
  // A phone does not show the name there.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(openingUrl('menta-y-manteca'));

  expect(await page.locator('.masthead').innerText()).toBe('Patricio Aumedes');
});
