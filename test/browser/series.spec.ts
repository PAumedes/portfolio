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
    for (const part of ['.series-title .site-header', 'h1', '.credits dd:last-child']) {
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
