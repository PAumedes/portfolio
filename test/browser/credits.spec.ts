/** The credits in columns: whole or not at all, on the bar, under a title and on a series page. */
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, roll, scene, settled, test } from './fixtures';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

const ROLES = ['Modelo', 'Agencia', 'Maquillaje', 'Pelo', 'Estilismo', 'Retoque'];

/** Gives every list on the home page these columns, as a series with them would have. */
const credit = (page: Page, roles: readonly string[], name: string) =>
  page.locator('.home dl.credits').evaluateAll(
    (lists, [labels, names]) => {
      for (const list of lists) {
        // The category that the bar keeps for when nothing else has room.
        const fallback = [...list.querySelectorAll(':scope > .fallback')];
        list.replaceChildren(
          ...labels.map((label) => {
            const column = document.createElement('div');
            const term = column.appendChild(document.createElement('dt'));
            const value = column.appendChild(document.createElement('dd'));
            term.textContent = label;
            value.appendChild(document.createElement('span')).textContent = names;
            return column;
          }),
          ...fallback,
        );
      }
    },
    [roles, name] as const,
  );

/**
 * The columns in sight within `selector`, and those of them that something cuts: the box of
 * their list, the band it is in or the screen.
 */
const columns = (page: Page, selector: string) =>
  page.locator(selector).evaluate((list) => {
    const bounds = [list, list.closest('.caption, .bar')].flatMap((box) =>
      box ? [box.getBoundingClientRect()] : [],
    );
    const shown = [...list.children].filter((column) =>
      column.checkVisibility({ visibilityProperty: true }),
    );
    const cut = shown.filter((column) => {
      const box = column.getBoundingClientRect();
      return bounds.some(
        (bound) => box.right > bound.right + 0.5 || box.bottom > bound.bottom + 0.5,
      );
    });
    return {
      labels: shown.map((column) => column.querySelector('dt')?.textContent ?? ''),
      rows: new Set(shown.map((column) => Math.round(column.getBoundingClientRect().top))).size,
      across: new Set(shown.map((column) => Math.round(column.getBoundingClientRect().left))).size,
      cut: cut.length,
    };
  });

const BAR = '[data-credits="lila"] dl';
const CAPTION = '[data-scene="lila"] .caption dl';

const NAMES = [
  ['short names', 'Ada Invented'],
  ['long names', 'Maximiliana Invented de la Fuente y Villanueva'],
] as const;

/** Whether `labels` are some of `all`, in its order. */
const inOrder = (labels: readonly string[], all: readonly string[]) =>
  labels.every((label, at) => all.indexOf(label) > (at ? all.indexOf(labels[at - 1] ?? '') : -1));

/** The columns in sight once none is cut. */
async function settledColumns(page: Page, selector: string) {
  await expect.poll(async () => (await columns(page, selector)).cut).toBe(0);
  return columns(page, selector);
}

/**
 * Has the script look at the columns again, which it does when their room changes: a pixel less,
 * and left so, as a change undone before the next frame is none at all.
 */
const resize = (page: Page, width: number, height: number) =>
  page.setViewportSize({ width: width - 1, height });

/** The fewest columns the bar shows of 1, 3 and 6 roles, with short names and with long ones. */
for (const [width, height, short, long] of [
  [1440, 900, [1, 3, 4], [1, 1, 1]],
  [1280, 680, [1, 3, 3], [1, 1, 1]],
  [844, 390, [1, 1, 1], [1, 1, 1]],
] as const) {
  for (const [index, count] of [1, 3, 6].entries()) {
    for (const [kind, name] of NAMES) {
      const fewest = (kind === 'short names' ? short : long)[index] ?? 0;
      test(`at ${width}x${height}, the bar shows ${count} roles with ${kind} whole or not at all`, async ({
        page,
      }) => {
        await page.setViewportSize({ width, height });
        await page.goto('/');
        await credit(page, ROLES.slice(0, count), name);
        await resize(page, width, height);

        const { labels, rows } = await settledColumns(page, BAR);
        // Some of them in their order, or else the category, in one row.
        expect(inOrder(labels, ROLES) || labels.join() === 'Categoría').toBe(true);
        expect(labels.length).toBeGreaterThanOrEqual(fewest);
        expect(rows).toBeLessThanOrEqual(1);
      });
    }
  }
}

const MODELS = ['One', 'Two', 'Three', 'Four', 'Five']
  .map((number) => `Invented Model ${number}`)
  .join(', ');

/** The first column of the bar holds five models, too many for any of these screens. */
const crowd = (page: Page) =>
  page
    .locator(`${BAR} dd`)
    .first()
    .evaluate((names, text) => (names.textContent = text), MODELS);

for (const [width, height] of [
  [1024, 768],
  [1280, 680],
] as const) {
  test(`at ${width}x${height}, a column too wide is left out and those after it stay`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await crowd(page);
    await resize(page, width, height);

    const { labels } = await settledColumns(page, BAR);

    expect(labels[0]).toBe('Agencia');
  });

  test(`at ${width}x${height}, the category stands in where no column has room`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await credit(page, ['Modelo'], MODELS);
    await resize(page, width, height);

    await expect.poll(async () => (await columns(page, BAR)).labels).toEqual(['Categoría']);
    expect((await columns(page, BAR)).cut).toBe(0);
  });
}

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('a first column too wide is shortened, and the bar is not empty', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto('/');
    await crowd(page);

    const first = page.locator(`${BAR} > div`).first();
    const [list, column] = await Promise.all([
      page.locator(BAR).boundingBox(),
      first.boundingBox(),
    ]);

    // Those after it are clipped, as ever without the script.
    await expect(first.locator('dt')).toHaveText('Modelo');
    await expect(first).toBeVisible();
    expect((column?.x ?? 0) + (column?.width ?? Infinity)).toBeLessThanOrEqual(
      (list?.x ?? 0) + (list?.width ?? 0) + 0.5,
    );
    await expect(first.locator('dd')).toHaveCSS('text-overflow', 'ellipsis');
  });
});

test('the bar is as high as two lines ask, and no higher', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');

  const bar = await page.locator('.bar').boundingBox();

  expect(bar?.height).toBeGreaterThanOrEqual(71);
  expect(bar?.height).toBeLessThanOrEqual(73);
});

for (const [width, height] of [
  [1440, 900],
  [1280, 680],
] as const) {
  test(`at ${width}x${height}, the title stands on the line of the names`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready);

    const apart = await page.locator('[data-credits="lila"]').evaluate((block) => {
      const baseline = (element: Element) => {
        // An empty inline block sits on the baseline of the line.
        const probe = element.appendChild(document.createElement('span'));
        probe.style.display = 'inline-block';
        const { bottom } = probe.getBoundingClientRect();
        probe.remove();
        return bottom;
      };
      const title = block.querySelector('.bar-title');
      const name = block.querySelector('dd span');
      if (!title || !name) throw new Error('No title or name');
      return baseline(title) - baseline(name);
    });

    expect(Math.abs(apart)).toBeLessThanOrEqual(1.5);
  });
}

for (const [width, height, shown, rows] of [
  [390, 844, 4, 2],
  [820, 1180, 4, 2],
  [360, 640, 4, 2],
  [320, 568, 2, 1],
] as const) {
  for (const [kind, name] of NAMES) {
    test(`at ${width}x${height}, under the title two columns of ${kind}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto('/');
      await credit(page, ROLES, name);
      await resize(page, width, height);

      const found = await settledColumns(page, CAPTION);
      expect(found.across).toBeLessThanOrEqual(2);
      expect(found.rows).toBeLessThanOrEqual(rows);
      expect(found.labels).toEqual(ROLES.slice(0, found.labels.length));
      // Long names take more lines, and a short stage may then have room for one row of them.
      if (kind === 'short names') expect(found.labels).toHaveLength(shown);
      else expect(found.labels.length).toBeGreaterThanOrEqual(2);
      await expect(page.locator(BAR)).toBeHidden();
    });
  }
}

/** With text this large the fewest columns in sight: a short phone has no room for any. */
for (const [width, height, fewest] of [
  [390, 844, 2],
  [1280, 680, 1],
  [820, 1180, 2],
  [320, 568, 0],
] as const) {
  test(`at ${width}x${height} with text twice the size, no column is cut`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await credit(page, ROLES, 'Ada Invented');
    await page.evaluate(() => (document.documentElement.style.fontSize = '32px'));
    await resize(page, width, height);

    const list = width > height ? BAR : CAPTION;
    const { labels } = await settledColumns(page, list);

    expect(labels.length).toBeGreaterThanOrEqual(fewest);
  });
}

test('every paper of the home page lets its roles be read', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  for (const slug of ['lila', 'menta-y-manteca', 'gloss', 'sastreria', 'gris', 'costa', 'ciudad']) {
    if (slug !== 'lila') await roll(page, slug).click();
    await settled(page);
    await expect(scene(page, slug)).toBeVisible();
    const { violations } = await new AxeBuilder({ page })
      .include('.bar')
      .withRules(['color-contrast'])
      .analyze();

    expect(
      violations.flatMap(({ nodes }) => nodes.map((node) => node.html)),
      slug,
    ).toEqual([]);
  }
});

test('a tile of the portfolio is named by its title and category', async ({ page }) => {
  await page.goto('/work');

  await expect(page.locator('.tile').first()).toHaveAccessibleName(/^Lila(, viento)? ?Beauty$/);
});

test('a series page has every column, whole', async ({ page }) => {
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
    [320, 568],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.goto('/series/lila');

    const { labels, cut } = await columns(page, 'dl.credits');
    expect(labels).toEqual(['Modelo', 'Agencia', 'Maquillaje', 'Pelo', 'Retoque']);
    expect(cut).toBe(0);
  }
});
