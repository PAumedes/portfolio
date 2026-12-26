import { DESKTOP_ONLY, expect, PHONE, roll, scene, settled, test, opacity } from './fixtures';

const ALL = ['lila', 'menta-y-manteca', 'gloss', 'sastreria', 'gris', 'costa', 'ciudad'] as const;

/** Exactly one series is on show, and everything agrees which. */
async function expectOnShow(page: import('@playwright/test').Page, slug: string) {
  await settled(page);
  await expect(page.locator('[data-roll][aria-current="true"]')).toHaveCount(1);
  await expect(roll(page, slug)).toHaveAttribute('aria-current', 'true');
  for (const other of ALL) {
    const shown = other === slug;
    await expect(scene(page, other)).toHaveJSProperty('inert', !shown);
    if (shown) await expect(scene(page, other)).toBeVisible();
  }
  await expect(page.locator(`[data-credits="${slug}"]`)).toBeVisible();
  await expect(page.locator('[data-credits]:not([hidden])')).toHaveCount(1);
  await expect(page.locator('[data-this-series]')).toHaveAttribute('href', `/series/${slug}`);
  // The paper on top, where the middle of the stage is, is the chosen one.
  const onTop = await page.evaluate(() =>
    document
      .elementFromPoint(window.innerWidth / 2, window.innerHeight / 2)
      ?.closest('[data-scene]')
      ?.getAttribute('data-scene'),
  );
  expect(onTop).toBe(slug);
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('starts on the first series', DESKTOP_ONLY, async ({ page }) => {
  await expectOnShow(page, 'lila');
});

test('a click drops the paper, without leaving the page', DESKTOP_ONLY, async ({ page }) => {
  await roll(page, 'gloss').click();

  expect(
    await scene(page, 'gloss').evaluate((node) =>
      node.getAnimations().map((animation) => (animation as CSSAnimation).animationName),
    ),
  ).toContain('drop');
  await expectOnShow(page, 'gloss');
  await expect(page).toHaveURL('/');
  await expect(page.getByRole('status')).toHaveText('Gloss');
});

test('the bar takes the ink of the series', async ({ page }) => {
  const bar = page.locator('.bar');
  await roll(page, 'ciudad').click();

  await expect(bar).toHaveCSS('color', 'rgb(251, 230, 189)');
});

test('clicks in a hurry end on the last one', DESKTOP_ONLY, async ({ page }) => {
  for (const slug of ['gloss', 'costa', 'gloss', 'lila', 'ciudad', 'gris']) {
    await roll(page, slug).click({ delay: 0 });
  }

  await expectOnShow(page, 'gris');
});

test('the segment of the series on show follows its link', async ({ page }) => {
  await roll(page, 'gloss').click();
  await roll(page, 'gloss').click();

  await expect(page).toHaveURL('/series/gloss');
});

test(
  'a modified or middle click is left to the browser',
  DESKTOP_ONLY,
  async ({ page, context }) => {
    for (const options of [
      { modifiers: ['ControlOrMeta' as const] },
      { button: 'middle' as const },
    ]) {
      const opened = context.waitForEvent('page');
      await roll(page, 'gloss').click(options);

      await expect(await opened).toHaveURL('/series/gloss');
      await expectOnShow(page, 'lila');
    }
  },
);

for (const key of ['metaKey', 'ctrlKey', 'shiftKey', 'altKey', 'button'] as const) {
  test(`a click with ${key} is not taken by the rack`, DESKTOP_ONLY, async ({ page }) => {
    const taken = await roll(page, 'gloss').evaluate((link, name) => {
      let prevented = false;
      // Heard after the rack, to see what it did and then keep the page from leaving.
      window.addEventListener('click', (event) => {
        prevented = event.defaultPrevented;
        event.preventDefault();
      });
      const init = name === 'button' ? { button: 1 } : { [name]: true };
      link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ...init }));
      return prevented;
    }, key);

    expect(taken).toBe(false);
    await expectOnShow(page, 'lila');
  });
}

test('the page behind takes the colours of the series on show', async ({ page }) => {
  const body = page.locator('body');
  await expect(body).toHaveCSS('background-color', 'rgb(253, 233, 251)');

  await roll(page, 'ciudad').click();

  await expect(body).toHaveCSS('background-color', 'rgb(107, 36, 18)');
});

test('the keyboard chooses papers and then follows them', DESKTOP_ONLY, async ({ page }) => {
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(roll(page, 'menta-y-manteca')).toBeFocused();

  await page.keyboard.press('Enter');
  await expectOnShow(page, 'menta-y-manteca');

  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/series/menta-y-manteca');
});

test('nothing in a hidden scene can be reached', async ({ page }) => {
  await roll(page, 'sastreria').click();
  await settled(page);

  for (let press = 0; press < 30; press++) {
    await page.keyboard.press('Tab');
    const hidden = await page.evaluate(() => {
      const owner = document.activeElement?.closest('[data-scene]');
      return owner ? owner.getAttribute('data-scene') : null;
    });
    expect([null, 'sastreria']).toContain(hidden);
  }
});

test('with reduced motion the paper is just there', DESKTOP_ONLY, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await roll(page, 'gloss').click();

  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  await expectOnShow(page, 'gloss');
});

test('a photo that is late fades in once it has arrived', async ({ page }) => {
  let arrive = () => {};
  const held = new Promise<void>((resolve) => (arrive = resolve));
  await page.route('**/photos/**', async (route) => {
    await held;
    await route.continue();
  });
  await page.reload({ waitUntil: 'domcontentloaded' });

  await roll(page, 'ciudad').click();
  const photo = scene(page, 'ciudad').locator('img').first();
  await expect(scene(page, 'ciudad')).toBeVisible();
  await expect.poll(() => opacity(photo)).toBe(0);

  arrive();
  await expect.poll(() => opacity(photo)).toBe(1);
});

test.describe('on a phone', () => {
  test.use({ viewport: PHONE, hasTouch: true, isMobile: true });

  test('a tap drops the paper, and only the first photo shows', async ({ page }) => {
    await roll(page, 'menta-y-manteca').tap();
    await settled(page);

    await expect(scene(page, 'menta-y-manteca').locator('img:visible')).toHaveCount(1);
    await expect(scene(page, 'menta-y-manteca').getByRole('heading')).toBeVisible();
  });

  test('the segments are named though unlabelled', async ({ page }) => {
    await expect(page.getByRole('link', { name: 'Sastrería' }).first()).toBeVisible();
    expect((await roll(page, 'sastreria').boundingBox())?.height).toBe(44);
  });
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('shows the first series, and the segments are links', async ({ page }) => {
    await expect(scene(page, 'lila')).toBeVisible();
    await expect(scene(page, 'gloss')).toBeHidden();

    await roll(page, 'gloss').click();

    await expect(page).toHaveURL('/series/gloss');
  });
});

test('every link of the bar takes the ink of the series', DESKTOP_ONLY, async ({ page }) => {
  await roll(page, 'ciudad').click();

  await expect(page.locator('.bar').getByRole('link', { name: 'Sobre mí' })).toHaveCSS(
    'color',
    'rgb(251, 230, 189)',
  );
});

test.describe('in a window shorter than the stage needs', () => {
  test.use({ viewport: { width: 844, height: 390 } });

  // Mobile WebKit has no mouse wheel.
  test('the bar can still be scrolled to', DESKTOP_ONLY, async ({ page }) => {
    await page.mouse.move(400, 200);
    await page.mouse.wheel(0, 2000);

    await expect(page.locator('.bar').getByRole('link', { name: 'Sobre mí' })).toBeInViewport();
  });
});
