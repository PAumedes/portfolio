import type { Page } from '@playwright/test';
import { DESKTOP_ONLY, expect, test } from './fixtures';

test.describe('a series that opens with a vertical, on a desktop', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test.beforeEach(async ({ page }) => {
    await page.goto('/series/sastreria');
  });

  test('gives the photo half the width, at its own height', async ({ page }) => {
    const box = await page.locator('.lead').boundingBox();

    expect(box?.width).toBeCloseTo(720, -1);
    expect(box?.height).toBeCloseTo((box?.width ?? 0) * 1.5, -1);
  });

  // Mobile WebKit has no mouse wheel.
  test('keeps the title block in sight while the photo scrolls', DESKTOP_ONLY, async ({ page }) => {
    await page.mouse.wheel(0, 170);
    await page.waitForFunction(() => window.scrollY >= 170);

    await expect(page.locator('.series-title .site-header')).toBeInViewport({ ratio: 1 });
    await expect(page.locator('h1')).toBeInViewport({ ratio: 1 });
    await expect(page.locator('.credits')).toBeInViewport({ ratio: 1 });
  });

  test('lays a paper that changes downwards over the whole section, as the photo does', async ({
    page,
  }) => {
    const head = page.locator('.series-head');
    const section = await head.boundingBox();
    const photo = await page.locator('.lead').boundingBox();

    await expect(head).toHaveCSS('background-attachment', 'scroll');
    expect(section?.height).toBeCloseTo(photo?.height ?? 0, 0);
  });
});

test.describe('in a window shorter than the title block', () => {
  test.use({ viewport: { width: 1000, height: 300 } });

  test('nothing of it is clipped', async ({ page }) => {
    await page.goto('/series/lila');
    await page.goto('/series/sastreria');
    for (const part of ['.series-title .site-header', 'h1', '.credits > div:last-child']) {
      const element = page.locator(part);
      await element.scrollIntoViewIfNeeded();

      await expect(element).toBeInViewport({ ratio: 0.98 });
    }
    const clipped = await page
      .locator('.series-title')
      .evaluate((block) => block.scrollHeight - block.clientHeight);
    expect(clipped).toBeLessThanOrEqual(0);
  });
});

test.describe('on a narrow phone', () => {
  test.use({ viewport: { width: 360, height: 640 } });

  test('"next series" stays on one line beside a long title', async ({ page }) => {
    await page.goto('/series/lila');
    const lines = await page.locator('.next-series > span:last-child').evaluate((label) => {
      const range = document.createRange();
      range.selectNodeContents(label);
      return range.getClientRects().length;
    });

    expect(lines).toBe(1);
  });
});

for (const [width, size] of [
  [1440, '28px'],
  [390, '20px'],
] as const) {
  test(`the line on an empty about page is ${size} and balanced, at ${width} wide`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/about');
    const line = page.locator('.tagline');

    await expect(line).toHaveCSS('font-size', size);
    await expect(line).toHaveCSS('text-wrap-style', 'balance');
  });
}

test.describe('a series that opens with a landscape', () => {
  /** Where the first photo begins, and how much of the first screen is photo. */
  const firstScreen = (page: Page) =>
    page.locator('main img').evaluateAll((images) => {
      const boxes = images.map((image) => image.getBoundingClientRect());
      const shown = boxes.map(({ top, bottom }) =>
        Math.max(0, Math.min(bottom, window.innerHeight) - Math.max(top, 0)),
      );
      // Photos of a pair share their rows, so each row counts once.
      const rows = new Map(boxes.map(({ top }, at) => [Math.round(top), shown[at] ?? 0]));
      const covered = [...rows.values()].reduce((sum, height) => sum + height, 0);
      return { top: boxes[0]?.top ?? Infinity, part: covered / window.innerHeight };
    });

  for (const [width, height] of [
    [1440, 900],
    [1280, 680],
    [820, 1180],
  ] as const) {
    test(`at ${width}x${height}, half of the first screen is photo`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto('/series/lila');

      expect((await firstScreen(page)).part).toBeGreaterThanOrEqual(0.5);
    });
  }

  for (const [width, height] of [
    [390, 844],
    [360, 640],
  ] as const) {
    test(`at ${width}x${height}, the photo starts within the first screen`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto('/series/lila');

      expect((await firstScreen(page)).top).toBeLessThan(height * 0.85);
    });
  }

  /** The size of the title in root ems, and whether it and the credits are within the page. */
  const titleAt = (page: Page, root: number) =>
    page.evaluate((size) => {
      document.documentElement.style.fontSize = `${String(size)}px`;
      const title = document.querySelector('h1');
      if (!title) throw new Error('No title');
      const page = document.documentElement;
      return {
        rems: parseFloat(getComputedStyle(title).fontSize) / size,
        overflow: page.scrollWidth - page.clientWidth,
      };
    }, root);

  // With the last three, what is left of a screen zoomed to twice its size.
  for (const [width, height] of [
    [1440, 900],
    [1280, 680],
    [820, 1180],
    [640, 400],
    [640, 340],
    [720, 450],
    [410, 590],
  ] as const) {
    test(`at ${width}x${height}, the title keeps its size with large text`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto('/series/lila');

      for (const root of [16, 24, 32]) {
        const { rems, overflow } = await titleAt(page, root);

        expect(rems, `${String(root)} px text`).toBeGreaterThanOrEqual(2.5);
        expect(overflow, `${String(root)} px text`).toBeLessThanOrEqual(0);
      }
    });
  }

  test('long credits leave the photo on the first screen of a small laptop', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 680 });
    await page.goto('/series/lila');
    await page.locator('.credits').evaluate((list) => {
      const roles = ['Model', 'Agency', 'Makeup', 'Hair', 'Styling', 'Retouch', 'Publication'];
      list.replaceChildren(
        ...roles.map((role) => {
          const column = document.createElement('div');
          const [term, names] = [document.createElement('dt'), document.createElement('dd')];
          term.textContent = role;
          names.textContent = `Invented ${role} One, Invented ${role} Two`;
          column.append(term, names);
          return column;
        }),
      );
    });

    const { top, part } = await firstScreen(page);

    expect(top).toBeLessThan(680 * 0.6);
    expect(part).toBeGreaterThanOrEqual(0.4);
  });
});
