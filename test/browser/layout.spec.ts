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

    test('the first paper is treated as the others, with no large name', async ({ page }) => {
      for (const { slug } of OPENINGS) {
        await page.goto(openingUrl(slug));
        const first = scene(page, slug);
        await expect(first).toHaveClass(/current/);
        const [stage] = await boxes(page, `[data-scene="${slug}"]`);
        const [title] = await boxes(page, `[data-scene="${slug}"] h2`);
        const [photos] = await boxes(page, `[data-scene="${slug}"] .photos`);

        // A pair reaches both sides, so its title is in the bar; the others show theirs.
        const inBar = desktop && slug === 'menta-y-manteca';
        expect((title?.right ?? 0) - (title?.left ?? 0) > 1, slug).toBe(!inBar);
        if (desktop) {
          // The photos have the whole height of the stage, and no column of it is set aside.
          expect(photos?.top, slug).toBeCloseTo(stage?.top ?? 0, 0);
          await expect(first.locator('.photos')).toHaveCSS('padding-left', '0px');
        }
        // The name is the heading, for screen readers alone.
        await expect(page.getByRole('heading', { level: 1 })).toHaveText('Patricio Aumedes');
        await expect(page.getByRole('heading', { level: 1 })).toHaveClass('visually-hidden');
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
