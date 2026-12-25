/** The admin as the owner uses it, on a phone and a desktop, with no script of its own. */
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import sharp from 'sharp';

import { ADMIN, UNSIGNED } from './admin-server';
import { expect, PHONE, test } from './fixtures';

test.use({ baseURL: ADMIN });

const DESKTOP = { width: 1440, height: 900 };

/** A generated photo: a dark block on a flat backdrop. */
async function picture(width: number, height: number, backdrop: string): Promise<Buffer> {
  const block = await sharp({
    create: { width: width / 2, height: height / 2, channels: 3, background: '#3a1f2b' },
  })
    .png()
    .toBuffer();
  return sharp({ create: { width, height, channels: 3, background: backdrop } })
    .composite([{ input: block }])
    .jpeg()
    .toBuffer();
}

/** The steps of an upload, which the script of the editor takes. */
async function upload(page: Page, series: string, bytes: Buffer): Promise<void> {
  const post = async (address: string, options: { data?: Buffer } = {}) => {
    const response = await page.request.post(address, {
      headers: { Origin: ADMIN, ...(options.data && { 'Content-Type': 'image/jpeg' }) },
      ...options,
    });
    expect(response.ok(), address).toBe(true);
    return response;
  };
  const received = await post(`/admin/series/${series}/photos`, { data: bytes });
  const { key, widths } = (await received.json()) as { key: string; widths: number[] };
  for (const width of widths) await post(`/admin/photos/${key}/sizes/${width}`);
  await post(`/admin/series/${series}/photos/${key}`);
}

/** Makes a draft and returns its id. */
async function newSeries(page: Page, title: string): Promise<string> {
  await page.goto('/admin');
  await page.getByRole('link', { name: 'New series' }).click();
  await page.getByLabel('Title in Spanish').fill(title);
  await page.getByLabel('Title in English').fill(title);
  await page.getByRole('button', { name: 'Create the series' }).click();
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
  return new URL(page.url()).pathname.split('/').at(-1) ?? '';
}

/** A photo on the contact sheet of the editor. */
const onSheet = (page: Page, number: number) => page.locator('#sheet li a').nth(number - 1);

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
      const slug = title.toLowerCase().replaceAll(' ', '-');
      const id = await newSeries(page, title);
      await upload(page, id, await picture(900, 1350, '#f4d9e8'));
      await upload(page, id, await picture(1350, 900, '#f4d9e8'));
      await page.reload();

      expect(await loaded(page, '#photos img')).toBe(2);
      await onSheet(page, 1).click();
      await page.getByLabel('Description in Spanish').fill('Un bloque sobre rosa');
      await page.getByLabel('Description in English').fill('A block on pink');
      await page.getByLabel('Opens the series').selectOption('First');
      await page.getByRole('button', { name: 'Save photo' }).click();
      await expect(page.getByRole('status')).toHaveText('Saved');
      await page.getByRole('link', { name: 'Next photo' }).click();
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Photo 2 of 2');
      await page.getByRole('link', { name: `All photos of ${title}` }).click();
      await expect(onSheet(page, 1)).toContainText('Home 1');
      await expect(onSheet(page, 2)).toContainText('No description');

      const look = page.locator('#look');
      await look.getByRole('radio', { name: /^Single/ }).check();
      await look.getByLabel('Colour 1', { exact: true }).fill('#f4d9e8');
      await look.getByLabel('Ink').fill('#5b1238');
      await look.getByLabel('Feather').fill('12');
      await look.getByRole('button', { name: 'Save look' }).click();
      await expect(look.getByRole('status')).toHaveText('Saved');
      await expect(look).toContainText('Easy to read');

      const credits = page.locator('#credits');
      await credits.getByLabel('Name, person 1').fill(`Model of ${device}`);
      await credits.getByRole('button', { name: 'Save credits' }).last().click();
      await expect(credits.getByRole('status')).toHaveText('Saved');

      // Not on the site yet, and on show in the preview.
      expect((await page.request.get(`/series/${slug}`)).status()).toBe(404);
      await page.getByRole('link', { name: 'Series page, English' }).click();
      await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
      expect(await loaded(page, 'main img')).toBe(2);
      await page.getByRole('link', { name: 'Back to the editor' }).click();

      await page.getByRole('button', { name: 'Publish', exact: true }).click();
      await expect(page.locator('#publish').getByRole('status')).toHaveText('Saved');

      await page.goto(`/en/series/${slug}`);
      await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
      await expect(page.getByText(`Model of ${device}`)).toBeVisible();
      expect(await loaded(page, 'main img')).toBe(2);
    });

    test('a save that is refused keeps what was typed, beside why', async ({ page, problems }) => {
      await newSeries(page, `Refused on ${device}`);
      const details = page.locator('#details');
      await details.getByLabel('Address').fill('Not an address');
      await details.getByRole('button', { name: 'Save details' }).click();

      await expect(details.getByLabel('Address')).toHaveValue('Not an address');
      await expect(details).toContainText('small letters');
      await expect(details.getByLabel('Address')).toBeInViewport();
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

    await tabTo(onSheet(page, 2));
    await page.keyboard.press('Enter');
    await page.waitForURL(/\/admin\/photos\/\d+$/);
    await tabTo(page.getByRole('button', { name: 'Move earlier' }));
    await page.keyboard.press('Enter');
    await page.waitForURL(/saved=photo/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Photo 1 of 2');

    const across = page.getByLabel('Across');
    await tabTo(across);
    for (let press = 0; press < 3; press++) await page.keyboard.press('ArrowRight');
    await expect(across).toHaveValue('53');
    await tabTo(page.getByRole('button', { name: 'Save photo' }));
    await page.keyboard.press('Enter');
    await page.waitForLoadState();
    await expect(page.getByRole('status')).toHaveText('Saved');
    await expect(across).toHaveValue('53');

    await page.getByRole('link', { name: 'All photos of Keys' }).click();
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
  test('holds twenty photos in two screens of a phone, whole and in columns', async ({ page }) => {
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
      [320, 2],
      [1440, 5],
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
    // Whole photos, never cropped to fill their place.
    await expect(page.locator('#sheet img').first()).toHaveCSS('object-fit', 'contain');
  });
});

test('the menu of a series stays at the top of a desktop', async ({ page }) => {
  await page.goto('/admin/series/1');
  await page.locator('#publish').scrollIntoViewIfNeeded();
  const box = await page.getByRole('navigation', { name: 'Sections of this series' }).boundingBox();

  expect(box?.y).toBe(0);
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
        const { violations } = await new AxeBuilder({ page }).analyze();

        expect(violations.map(({ id, nodes }) => `${id}: ${nodes[0]?.target.join(' ')}`)).toEqual(
          [],
        );
      }
    });

    test('never scrolls sideways, at 320 px or with text twice as large', async ({ page }) => {
      for (const [width, text] of [
        [320, '100%'],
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
