/** Small and unusual screens, and what the home page fetches and exposes on each. */
import type { Page } from '@playwright/test';
import { DESKTOP_ONLY, expect, PAGES, PHONE, roll, scene, settled, test } from './fixtures';

const DESKTOP = { width: 1440, height: 900 };

test.use({ contextOptions: { reducedMotion: 'reduce' } });

const boxOf = async (page: Page, selector: string) => {
  const box = await page.locator(selector).boundingBox();
  if (!box) throw new Error(`Nothing to measure at ${selector}`);
  return box;
};

test.describe('on a narrow phone on its side', () => {
  test.use({ viewport: { width: 568, height: 320 } });

  test('the title has the width of the screen and the photo stays large', async ({ page }) => {
    await page.goto('/');

    expect((await boxOf(page, '.scene.current .caption')).width).toBe(568);
    const photo = await boxOf(page, '.scene.current img:visible');
    expect(photo.height).toBeGreaterThanOrEqual(150);
    expect(photo.y).toBeGreaterThanOrEqual(
      (await boxOf(page, '.scene.current .caption')).y +
        (await boxOf(page, '.scene.current .caption')).height,
    );
  });
});

test('a long title leaves the credits readable', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 680 });
  await page.goto('/');
  await page
    .locator('[data-credits="lila"] .bar-title')
    .evaluate((title) => (title.textContent = 'An extraordinarily long title '.repeat(6)));

  const bar = await boxOf(page, '.bar');
  const title = await boxOf(page, '[data-credits="lila"] .bar-title');
  const credits = await boxOf(page, '[data-credits="lila"] dl');
  expect(title.width).toBeLessThanOrEqual(bar.width / 2);
  expect(credits.width).toBeGreaterThanOrEqual(title.width * 0.9);
  await expect(page.locator('[data-credits="lila"] .bar-title')).toHaveCSS(
    'text-overflow',
    'ellipsis',
  );
});

/** The photos a scene shows, as the accessibility tree has them. */
const exposed = (page: Page, slug: string) => scene(page, slug).getByRole('img');

for (const [name, viewport] of [
  ['a phone', PHONE],
  ['a desktop', DESKTOP],
] as const) {
  test(`on ${name}, the photo shown is described by its own text`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/');
    await expect(exposed(page, 'lila')).toHaveCount(1);
    const src = (await exposed(page, 'lila').getAttribute('src')) ?? '';
    const alt = await exposed(page, 'lila').getAttribute('alt');

    await page.goto('/series/lila');

    await expect(page.locator(`img[src="${src}"]`)).toHaveAttribute('alt', alt ?? '');
  });
}

/** The storage key in the address of a photo, whatever the width. */
const keyOf = (address: string) => new URL(address).pathname.split('/')[2] ?? '';

/** The keys of the photos asked for, in order. */
function photoRequests(page: Page): string[] {
  const paths: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.startsWith('/photos/')) paths.push(keyOf(request.url()));
  });
  return paths;
}

const shownBy = async (page: Page, slug: string) => {
  const addresses = await exposedOrHidden(page, slug).evaluateAll((images: HTMLImageElement[]) =>
    images
      .filter((image) => getComputedStyle(image.closest('picture') ?? image).display !== 'none')
      .map((image) => image.src),
  );
  return addresses.map(keyOf);
};

const exposedOrHidden = (page: Page, slug: string) => scene(page, slug).locator('img');

for (const [name, viewport] of [
  ['a phone', PHONE],
  ['a desktop', DESKTOP],
] as const) {
  const tags = viewport === DESKTOP ? DESKTOP_ONLY : {};
  test.describe(`what the home page fetches on ${name}`, tags, () => {
    test.use({ viewport });

    test('is the series on show, then the next one', async ({ page }) => {
      const fetched = photoRequests(page);
      await page.goto('/', { waitUntil: 'networkidle' });
      const expected = [
        ...(await shownBy(page, 'lila')),
        ...(await shownBy(page, 'menta-y-manteca')),
      ];

      expect(fetched.toSorted()).toEqual(expected.toSorted());
    });

    test('adds a series when its segment is pointed at or focused', async ({ page }) => {
      const fetched = photoRequests(page);
      await page.goto('/', { waitUntil: 'networkidle' });

      for (const [slug, approach] of [
        ['gris', () => roll(page, 'gris').hover()],
        ['costa', () => roll(page, 'costa').focus()],
      ] as const) {
        const before = fetched.length;
        await approach();
        const wanted = await shownBy(page, slug);

        await expect.poll(() => fetched.slice(before)).toEqual(wanted);
      }
    });
  });
}

test('the paper drops over the photos of the one before', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  await roll(page, 'gloss').click();

  await expect(scene(page, 'lila').locator('img:visible')).toHaveCount(1);
  await settled(page);
});

const sidewaysOverflow = (page: Page) =>
  page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const beyond = [...document.querySelectorAll('a, button, h1, h2, p, dd, b')]
      .filter((element) => element.checkVisibility())
      .filter((element) => getComputedStyle(element).clipPath === 'none')
      .filter((element) => element.getBoundingClientRect().right > width + 0.5)
      .map((element) => element.textContent.trim().slice(0, 30));
    return { scrolls: document.documentElement.scrollWidth - width, beyond };
  });

for (const [name, width, rootSize] of [
  ['320 pixels wide', 320, ''],
  ['with large text', 390, '32px'],
] as const) {
  test(`no page scrolls sideways ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 });
    for (const path of PAGES) {
      await page.goto(path);
      await page.evaluate((size) => (document.documentElement.style.fontSize = size), rootSize);

      expect(await sidewaysOverflow(page), path).toEqual({ scrolls: 0, beyond: [] });
    }
  });
}

test.describe('the keyboard on a phone', () => {
  test.use({ viewport: PHONE });

  test('reaches the header bar before the credits of the series', async ({ page }) => {
    await page.goto('/');
    const stops: string[] = [];
    for (let press = 0; press < 14; press++) {
      await page.keyboard.press('Tab');
      stops.push(
        await page.evaluate(() =>
          document.activeElement?.closest('[data-scene]')
            ? 'scene'
            : document.activeElement?.closest('.bar')
              ? 'bar'
              : 'other',
        ),
      );
    }

    expect(stops).toContain('scene');
    expect(stops.indexOf('bar')).toBeLessThan(stops.indexOf('scene'));
  });
});
