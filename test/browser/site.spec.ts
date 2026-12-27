import AxeBuilder from '@axe-core/playwright';
import sharp from 'sharp';
import { expect, PAGES, PHONE, SIZES, test } from './fixtures';

for (const path of PAGES) {
  test.describe(path, () => {
    test('passes the accessibility check, on a desktop and on a phone', async ({ page }) => {
      for (const size of [{ width: 1440, height: 900 }, PHONE]) {
        await page.setViewportSize(size);
        await page.goto(path);
        const { violations } = await new AxeBuilder({ page }).analyze();

        expect(violations.map(({ id, nodes }) => `${id}: ${nodes[0]?.target.join(' ')}`)).toEqual(
          [],
        );
      }
    });

    test('never scrolls sideways', async ({ page }) => {
      for (const size of SIZES) {
        await page.setViewportSize(size);
        await page.goto(path);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );

        expect(overflow, `${size.width}x${size.height}`).toBeLessThanOrEqual(0);
      }
    });

    test('shows where the keyboard is', async ({ page }) => {
      await page.goto(path);
      for (let press = 0; press < 12; press++) {
        await page.keyboard.press('Tab');
        const outline = await page.evaluate(() => {
          const focused = document.activeElement;
          if (!focused || focused === document.body) return null;
          const { outlineStyle, outlineWidth } = getComputedStyle(focused);
          return { tag: focused.outerHTML.slice(0, 80), outlineStyle, outlineWidth };
        });
        if (!outline) continue;
        expect(outline.outlineStyle, outline.tag).toBe('solid');
        expect(parseFloat(outline.outlineWidth), outline.tag).toBeGreaterThanOrEqual(2);
      }
    });

    test('links to itself in the other language, and back', async ({ page }) => {
      // On a phone the link is in the menu.
      const follow = async (name: string) => {
        // The new page may not be there yet when its address is: only then is there a menu to see.
        await page.waitForLoadState('load');
        const menu = page.getByRole('button', { name: /^Men[uú]$/ });
        if (await menu.isVisible()) await menu.click();
        await page.getByRole('link', { name }).click();
      };
      await page.goto(path);
      const english = path.startsWith('/en/');
      const other = english ? path.slice(3) : `/en${path}`;

      await follow(english ? 'Español' : 'English');
      await expect(page).toHaveURL(other);
      await follow(english ? 'English' : 'Español');

      await expect(page).toHaveURL(path);
    });
  });
}

test.describe('on a phone', () => {
  test.use({ viewport: PHONE, hasTouch: true, isMobile: true });

  for (const path of ['/', '/work', '/series/lila', '/about']) {
    test(`the menu of ${path} opens the rest of the site`, async ({ page }) => {
      await page.goto(path);
      await expect(page.getByRole('link', { name: 'Sobre mí' })).toBeHidden();

      await page.getByRole('button', { name: 'Menú' }).tap();

      await expect(page.getByRole('link', { name: 'Sobre mí' })).toBeVisible();
      await expect(page.getByRole('link', { name: 'English' })).toBeVisible();
    });
  }

  test('the menu works without JavaScript', async ({ browser }) => {
    const context = await browser.newContext({ viewport: PHONE, javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto('http://127.0.0.1:8788/about');

    await page.getByRole('button', { name: 'Menú' }).click();

    await expect(page.getByRole('link', { name: 'English' })).toBeVisible();
    await context.close();
  });
});

test('a missing page says so, styled like the rest', async ({ page, problems }) => {
  const response = await page.goto('/series/borrador');

  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { name: 'Página no encontrada' })).toBeVisible();
  await expect(page.locator('body')).toHaveCSS('font-family', /Host Grotesk/);
  // Chromium logs the 404 of the document itself.
  problems.splice(0, problems.length, ...problems.filter((one) => !one.includes('404')));
});

test('the font is served from here and used', async ({ page }) => {
  await page.goto('/about');
  await page.evaluate(() => document.fonts.ready);

  expect(await page.evaluate(() => document.fonts.check('16px "Host Grotesk"'))).toBe(true);
});

test('static files carry security headers and are cached for good', async ({ page, request }) => {
  await page.goto('/');
  const css = await page.locator('link[rel="stylesheet"]').getAttribute('href');

  const headers = (await request.get(css ?? '')).headers();

  expect(headers['cache-control']).toBe('public, max-age=31536000, immutable');
  expect(headers['x-content-type-options']).toBe('nosniff');
  expect(headers['content-security-policy']).toContain("default-src 'none'");
});

test('the icons and the manifest are served, made from the favicon', async ({ page, request }) => {
  await page.goto('/about');
  const linked = async (rel: string) =>
    (await page.locator(`link[rel="${rel}"]`).getAttribute('href')) ?? '';

  const touch = await request.get(await linked('apple-touch-icon'));
  expect(touch.headers()['content-type']).toBe('image/png');
  expect(await sharp(await touch.body()).metadata()).toMatchObject({ width: 180, height: 180 });

  const manifest = (await (await request.get(await linked('manifest'))).json()) as {
    name: string;
    icons: { src: string; sizes: string }[];
  };
  expect(manifest.name).toBe('Patricio Aumedes');
  for (const { src, sizes } of manifest.icons) {
    const { width, height } = await sharp(await (await request.get(src)).body()).metadata();
    expect(`${width}x${height}`).toBe(sizes);
  }
});

test('with empty settings the about page is one line under a heading for readers', async ({
  page,
}) => {
  await page.goto('/about');

  await expect(page.locator('main')).toHaveText(
    'Sobre míFotografía de belleza, tests de modelos y editoriales en Buenos Aires.',
  );
  await expect(page.getByRole('link', { name: 'Contacto' })).toHaveCount(0);
});

test.describe('with nothing published', () => {
  test.use({ baseURL: 'http://127.0.0.1:8789' });

  for (const path of ['/', '/work', '/about', '/en/']) {
    test(`${path} has the name and no holes`, async ({ page }) => {
      for (const size of SIZES) {
        await page.setViewportSize(size);
        await page.goto(path);

        await expect(page.getByText(/Patricio\s*Aumedes/).first()).toBeVisible();
        await expect(page.locator('img')).toHaveCount(0);
      }
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.map(({ id }) => id)).toEqual([]);
    });
  }
});
