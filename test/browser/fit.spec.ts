/** Long titles, large text and the drop's end: what must still fit, and stay still. */
import type { Page } from '@playwright/test';
import { expect, PHONE, roll, scene, settled, test } from './fixtures';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

const boxOf = async (page: Page, selector: string) => {
  const box = await page.locator(selector).boundingBox();
  if (!box) throw new Error(`Nothing to measure at ${selector}`);
  return box;
};

const TITLES = [
  'Una tarde larga de verano en Tigre',
  'Retratos de una temporada entera entre el río, la ciudad y el campo, con amigas y vecinos hoy',
];

for (const [width, height] of [
  [320, 568],
  [390, 844],
  [568, 320],
  [768, 1024],
] as const) {
  for (const title of TITLES) {
    const length = String(title.length);
    test(`at ${String(width)}x${String(height)}, a title of ${length} characters leaves the photo large`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      await page.goto('/');
      // Not the first paper: on a tablet that one has the name for its band.
      await roll(page, 'gloss').click();
      const heading = scene(page, 'gloss').locator('h2');
      await heading.evaluate((element, text) => (element.textContent = text), title);

      const stage = await scene(page, 'gloss').evaluate(
        (element) => element.clientHeight - parseFloat(getComputedStyle(element).paddingBottom),
      );
      const photo = await boxOf(page, '.scene.current img:visible');
      const band = await boxOf(page, '.scene.current .caption');
      const titled = await boxOf(page, '.scene.current h2');
      expect(photo.height).toBeGreaterThanOrEqual(stage * 0.55 - 1);
      expect(photo.y).toBeGreaterThanOrEqual(band.y + band.height - 1);
      expect(titled.y + titled.height).toBeLessThanOrEqual(band.y + band.height + 1);
      const lines = await heading.evaluate(
        (element) => element.clientHeight / parseFloat(getComputedStyle(element).lineHeight),
      );
      expect(lines).toBeLessThanOrEqual(3.1);
      await expect(scene(page, 'gloss').getByRole('heading')).toHaveText(title);
    });
  }
}

for (const [width, height] of [
  [768, 1024],
  [1280, 680],
] as const) {
  for (const size of ['24px', '32px']) {
    test(`at ${String(width)}x${String(height)} with ${size} text, the bar holds all it has`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      await page.goto('/');
      await page.evaluate((text) => (document.documentElement.style.fontSize = text), size);

      const spilled = () =>
        page.evaluate(() => {
          const bar = document.querySelector('.bar')?.getBoundingClientRect();
          const photos = [...document.querySelectorAll('.scene.current img')].filter((image) =>
            image.checkVisibility(),
          );
          if (!bar) return ['no bar'];
          const outside = [...document.querySelectorAll('.bar h1, .bar p, .bar a')]
            .filter((element) => element.checkVisibility())
            .filter((element) => {
              const box = element.getBoundingClientRect();
              return box.top < bar.top - 1 || box.bottom > bar.bottom + 1 || box.right > bar.right;
            })
            .map((element) => element.textContent.trim().slice(0, 30));
          const under = photos.filter(
            (image) => image.getBoundingClientRect().bottom > bar.top + 1,
          );
          return [...outside, ...under.map(() => 'a photo under the bar')];
        });

      await expect.poll(spilled).toEqual([]);
    });
  }
}

for (const path of ['/', '/series/lila']) {
  test(`with large text, the phone menu of ${path} does not cover its button`, async ({ page }) => {
    await page.setViewportSize(PHONE);
    await page.goto(path);
    await page.evaluate(() => (document.documentElement.style.fontSize = '32px'));
    await page.getByRole('button', { name: 'Menú' }).click();

    const button = await boxOf(page, '.menu-button');
    const menu = await boxOf(page, '.menu');
    expect(menu.y).toBeGreaterThanOrEqual(button.y + button.height - 1);
    expect(menu.x).toBeGreaterThanOrEqual(0);
    expect(menu.x + menu.width).toBeLessThanOrEqual(PHONE.width);
  });
}

for (const motion of ['no-preference', 'reduce'] as const) {
  test(`once the paper has landed (motion: ${motion}), nothing is left to replay`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: motion });
    await page.goto('/');
    await roll(page, 'gloss').click();
    await settled(page);

    await expect(page.locator('.dropping')).toHaveCount(0);
    await page.setViewportSize(PHONE);
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  });
}
