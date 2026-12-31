/** The admin as the owner uses it, on a phone and a desktop, with no script of its own. */
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { framesLoaded, newSeries, openPart, picture, toNewPage, upload } from './admin-pages';
import { ADMIN, UNSIGNED } from './admin-server';
import { expect, PHONE, test } from './fixtures';

test.use({ baseURL: ADMIN });

const DESKTOP = { width: 1440, height: 900 };

/** A photo on the contact sheet of the editor. */
const onSheet = (page: Page, number: number) => page.locator('#sheet li').nth(number - 1);
const toItsPage = (page: Page, number: number) => onSheet(page, number).locator('a.edit');
const saved = (page: Page) => page.locator('.topbar').getByRole('status');
const save = (page: Page) => page.getByRole('button', { name: 'Save', exact: true });

const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

const loaded = async (page: Page, selector: string) => {
  const images = page.locator(selector);
  for (const image of await images.all()) {
    await image.scrollIntoViewIfNeeded();
    await expect
      .poll(() => image.evaluate((node: HTMLImageElement) => node.naturalWidth))
      .toBeGreaterThan(0);
  }
  return images.count();
};

for (const [device, viewport] of [
  ['a phone', PHONE],
  ['a desktop', DESKTOP],
] as const) {
  test.describe(`on ${device}, without JavaScript`, () => {
    test.use({ viewport, javaScriptEnabled: false });

    test('a series goes from nothing to published', async ({ page }) => {
      const title = `Made on ${device}`;
      const id = await newSeries(page, title);
      // Not made from the title here: a run repeated finds it taken, and gets a number after it.
      const slug = await page.locator('#details').getByLabel('Address').inputValue();
      await upload(page, id, await picture(900, 1350, '#f4d9e8'));
      await upload(page, id, await picture(1350, 900, '#f4d9e8'));
      await page.reload();

      expect(await loaded(page, '#photos img')).toBe(2);
      await toItsPage(page, 1).click();
      await page.getByLabel('Description in Spanish').fill('Un bloque sobre rosa');
      await page.getByLabel('Description in English').fill('A block on pink');
      await page.getByLabel('Opens the series').selectOption('First');
      await page.getByRole('button', { name: 'Save photo' }).click();
      await expect(page.getByRole('status')).toHaveText('Saved');
      await page.getByRole('link', { name: 'Next photo' }).click();
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Photo 2 of 2');
      await page.getByRole('link', { name: `All photos of ${title}` }).click();
      await expect(onSheet(page, 1)).toContainText('Opens');
      await expect(onSheet(page, 2)).toContainText('No description');

      // All of it is one form, saved at once.
      const look = page.locator('#look');
      await look.getByRole('radio', { name: /^One on paper/ }).check();
      await look.getByText('Choose my own colours').click();
      await look.getByLabel('Colour 1', { exact: true }).fill('#f4d9e8');
      await look.getByLabel('Ink (the colour').fill('#5b1238');
      await look.getByLabel('Feather').fill('12');
      const credits = page.locator('#credits');
      await credits.getByLabel('Name of person 1').fill(`Model of ${device}`);
      await credits.getByRole('group', { name: 'Roles of person 1' }).getByLabel('Model').check();
      await save(page).click();
      await expect(saved(page)).toHaveText('Saved');
      await expect(look.locator('[data-contrast]')).toBeHidden();

      // Not on the site yet, and on show in the preview.
      expect((await page.request.get(`/series/${slug}`)).status()).toBe(404);
      // The editor has the title as its heading too, and photos of its own.
      await toNewPage(page, () => page.getByRole('link', { name: 'Series page, English' }).click());
      await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
      expect(await loaded(page, 'main img')).toBe(2);
      await page.getByRole('link', { name: 'Back to the editor' }).click();

      await toNewPage(page, () =>
        page.getByRole('button', { name: 'Publish', exact: true }).click(),
      );
      await expect(saved(page)).toHaveText('Saved');

      // Ticked from the start, it is on the home page.
      await page.goto('/en/');
      await expect(page.locator(`[data-scene="${slug}"]`)).toHaveCount(1);

      await page.goto(`/en/series/${slug}`);
      await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
      await expect(page.getByText(`Model of ${device}`)).toBeVisible();
      expect(await loaded(page, 'main img')).toBe(2);
    });

    test('a save that is refused keeps what was typed, and leads to it', async ({
      page,
      problems,
    }) => {
      await newSeries(page, `Refused on ${device}`);
      const details = page.locator('#details');
      await details.getByText('Address of the page').click();
      await details.getByLabel('Address').fill('Not an address');
      await save(page).click();

      const why = page.getByRole('alert');
      await expect(why).toContainText('Nothing was saved');
      await expect(why).toBeInViewport();
      await why.getByRole('link', { name: 'Details' }).click();
      await expect(details.getByLabel('Address')).toHaveValue('Not an address');
      await expect(details).toContainText('small letters');
      await expect(details.getByRole('heading', { name: 'Details' })).toBeInViewport();
      // The browser reports the 422 itself.
      problems.splice(0);
    });
  });
}

test.describe('by keyboard alone', () => {
  test.use({ javaScriptEnabled: false });

  test('photos are put in order and their focus is set', async ({ page }) => {
    const id = await newSeries(page, 'Keys');
    await upload(page, id, await picture(600, 900, '#dddddd'));
    await upload(page, id, await picture(900, 600, '#dddddd'));
    await page.reload();
    const widths = () =>
      page.locator('#photos img').evaluateAll((all) => all.map((one) => one.getAttribute('width')));
    expect(await widths()).toEqual(['600', '900']);

    const tabTo = async (target: ReturnType<Page['locator']>) => {
      for (let press = 0; press < 80; press++) {
        await page.keyboard.press('Tab');
        if (await target.evaluate((node) => node === document.activeElement)) break;
      }
      await expect(target).toBeFocused();
      await expect(target).toHaveCSS('outline-style', 'solid');
    };

    await tabTo(onSheet(page, 2).getByRole('button', { name: 'Move earlier' }));
    await page.keyboard.press('Enter');
    await expect(saved(page)).toHaveText('Not saved yet.');
    expect(await widths()).toEqual(['900', '600']);
    await tabTo(save(page));
    await page.keyboard.press('Enter');
    await expect(saved(page)).toHaveText('Saved');
    expect(await widths()).toEqual(['900', '600']);

    await tabTo(toItsPage(page, 1));
    await page.keyboard.press('Enter');
    await page.waitForURL(/\/admin\/photos\/\d+$/);
    const across = page.getByLabel('Across');
    await tabTo(across);
    for (let press = 0; press < 3; press++) await page.keyboard.press('ArrowRight');
    await expect(across).toHaveValue('53');
    await tabTo(page.getByRole('button', { name: 'Save photo' }));
    await page.keyboard.press('Enter');
    await page.waitForLoadState();
    await expect(page.getByRole('status')).toHaveText('Saved');
    await expect(across).toHaveValue('53');

    await toNewPage(page, () => page.getByRole('link', { name: 'All photos of Keys' }).click());
    expect(await widths()).toEqual(['900', '600']);
  });
});

test('the buttons of a strip stand at the end of its row on a desktop', async ({ page }) => {
  for (const address of ['/admin', '/admin/home']) {
    await page.goto(address);
    const row = page.locator('.strips li').first();
    const strip = await row.locator('.strip').boundingBox();
    const moves = await row.locator('.moves').boundingBox();
    if (!strip || !moves) throw new Error('Nothing to measure');

    expect(moves.x, address).toBeGreaterThanOrEqual(strip.x + strip.width);
    expect(moves.y, address).toBeGreaterThanOrEqual(strip.y);
    expect(moves.y + moves.height, address).toBeLessThanOrEqual(strip.y + strip.height);
  }
});

test.describe('the contact sheet', () => {
  test('holds twenty photos in two screens of a phone, in columns', async ({ page }) => {
    await page.setViewportSize(PHONE);
    const id = await newSeries(page, 'Twenty');
    const [upright, across] = [
      await picture(300, 450, '#dddddd'),
      await picture(450, 300, '#dddddd'),
    ];
    for (let number = 0; number < 20; number++) {
      await upload(page, id, number % 4 === 3 ? across : upright);
    }
    await page.reload();
    expect(await loaded(page, '#sheet img')).toBe(20);

    for (const [width, columns] of [
      [390, 3],
      [320, 3],
      [1440, 3],
    ] as const) {
      await page.setViewportSize({ width, height: PHONE.height });
      const boxes = await page.locator('#sheet .thumb').evaluateAll((all) =>
        all.map((one) => {
          const { x, y, height } = one.getBoundingClientRect();
          return { x, y, height };
        }),
      );
      expect(new Set(boxes.map(({ x }) => x)).size, `${width} px`).toBe(columns);
      expect(new Set(boxes.map(({ height }) => Math.round(height))).size, `${width} px`).toBe(1);
    }
    await page.setViewportSize(PHONE);
    const sheet = await page.locator('#sheet').boundingBox();
    expect(sheet?.height).toBeLessThanOrEqual(2 * PHONE.height);
    // The number of a photo stands under its middle, and a field is no wider than is read.
    await expect(page.locator('#sheet li').first()).toHaveCSS('text-align', 'center');
    await page.setViewportSize({ width: 1440, height: 900 });
    await openPart(page, 'Details');
    const field = await page.locator('#details').getByLabel('Title', { exact: true }).boundingBox();
    expect(field?.width).toBeLessThanOrEqual(640);
    await page.setViewportSize(PHONE);
    // Each fills its place, so that all are as tall.
    await expect(page.locator('#sheet img').first()).toHaveCSS('object-fit', 'cover');
  });
});

test('the bar of a series stays in sight, over the parts that scroll', async ({ page }) => {
  for (const size of [DESKTOP, PHONE]) {
    await page.setViewportSize(size);
    await page.goto('/admin/series/1');
    await openPart(page, 'Details');
    await page.locator('#details').getByRole('link', { name: 'Delete this series' }).focus();

    const box = await page.locator('.topbar').boundingBox();
    expect(box?.y, `${size.width} px`).toBe(0);
    await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeInViewport();
  }
});

/** Every page of the admin, on the sample's series and one of its people. */
const PAGES = [
  '/admin',
  '/admin/series/new',
  '/admin/series/1',
  '/admin/series/1/delete',
  '/admin/photos/1',
  '/admin/home',
  '/admin/people',
  '/admin/people/1',
  '/admin/texts',
  '/admin/preview/home/lila',
  '/admin/preview/en/series/ciudad',
];

/** What a finger presses, less than 44 px one way or the other. */
const smallTargets = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('a, button, summary, select, textarea, input, label.check')]
      .filter(
        (node) => !node.matches('input[type=hidden], input[type=checkbox], input[type=radio]'),
      )
      .filter((node) => !node.closest('.visually-hidden, p, li.warning, .warnings'))
      .filter((node) => !node.matches('.visually-hidden'))
      .map((node) => ({ node, box: node.getBoundingClientRect() }))
      .filter(({ box }) => box.width > 0 && (box.width < 44 || box.height < 44))
      .map(({ node, box }) => `${node.outerHTML.slice(0, 60)} ${box.width}x${box.height}`),
  );

for (const path of PAGES) {
  test.describe(path, () => {
    test('passes the accessibility check, on a desktop and on a phone', async ({ page }) => {
      for (const size of [DESKTOP, PHONE]) {
        await page.setViewportSize(size);
        await page.goto(path);
        // What is folded away is checked too.
        await page.evaluate(() => {
          for (const details of document.querySelectorAll('details')) details.open = true;
        });
        await framesLoaded(page);
        const { violations } = await new AxeBuilder({ page }).analyze();

        expect(violations.map(({ id, nodes }) => `${id}: ${nodes[0]?.target.join(' ')}`)).toEqual(
          [],
        );
      }
    });

    test('never scrolls sideways, at 320 px or with text twice as large', async ({ page }) => {
      for (const [width, text] of [
        [320, '100%'],
        [320, '200%'],
        [390, '200%'],
        [1440, '200%'],
      ] as const) {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(path);
        await page.evaluate((size) => {
          document.documentElement.style.fontSize = size;
          for (const details of document.querySelectorAll('details')) details.open = true;
        }, text);

        expect(await overflow(page), `${width} ${text}`).toBeLessThanOrEqual(0);
      }
    });

    if (!path.includes('/preview/')) {
      test('has targets large enough for a finger', async ({ page }) => {
        await page.setViewportSize(PHONE);
        await page.goto(path);

        expect(await smallTargets(page)).toEqual([]);
      });
    }
  });
}

test('a visitor without Access gets nothing', async ({ page }) => {
  for (const path of ['/admin', '/admin/series/1', '/admin/preview/home/lila']) {
    const response = await page.request.get(`${UNSIGNED}${path}`);

    expect(response.status(), path).toBe(403);
  }
});
