/** How the home stage composes each series: titles on paper, one photo on upright screens. */
import type { Page } from '@playwright/test';
import { expect, isUpright, roll, scene, SIZES, test } from './fixtures';

const SERIES = [
  'lila',
  'menta-y-manteca',
  'gloss',
  'sastreria',
  'gris',
  'costa',
  'ciudad',
] as const;

/** Photos reach the sides in these, so there is no paper for a title beside them. */
const TITLE_IN_BAR: readonly string[] = ['lila', 'menta-y-manteca', 'gloss'];

const SINGLE: readonly string[] = ['sastreria', 'gris', 'costa'];

test.use({ contextOptions: { reducedMotion: 'reduce' } });

async function show(page: Page, slug: string) {
  if (slug !== SERIES[0]) await roll(page, slug).click();
  await expect(scene(page, slug)).toBeVisible();
  await scene(page, slug)
    .locator('img')
    .evaluateAll((images: HTMLImageElement[]) =>
      Promise.all(images.filter((image) => image.checkVisibility()).map((image) => image.decode())),
    );
}

/** The lines of text on show in a scene that cross one of its photos. */
const crossings = (page: Page, slug: string, allow: string) =>
  scene(page, slug).evaluate((node, allowed) => {
    const photos = [...node.querySelectorAll('img')]
      .filter((image) => image.checkVisibility())
      .map((image) => image.getBoundingClientRect());
    const found: string[] = [];
    const texts = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    for (let text = texts.nextNode(); text; text = texts.nextNode()) {
      const owner = text.parentElement?.closest('h2, p');
      if (!owner?.checkVisibility() || (allowed && owner.matches(allowed))) continue;
      // Text kept for screen readers alone is clipped away.
      if (getComputedStyle(owner).clipPath !== 'none') continue;
      const range = document.createRange();
      range.selectNodeContents(text);
      for (const line of range.getClientRects()) {
        const over = photos.some(
          (photo) =>
            line.left < photo.right - 1 &&
            line.right > photo.left + 1 &&
            line.top < photo.bottom - 1 &&
            line.bottom > photo.top + 1,
        );
        if (over || line.right > window.innerWidth) found.push(text.textContent ?? '');
      }
    }
    return found;
  }, allow);

/** Each photo on show: its box, and how much of its height is in sight. */
const photosOf = (page: Page, slug: string) =>
  scene(page, slug)
    .locator('img')
    .evaluateAll((images: HTMLImageElement[]) =>
      images
        .filter((image) => image.checkVisibility())
        .map((image) => {
          const box = image.getBoundingClientRect();
          const ratio = Number(image.getAttribute('width')) / Number(image.getAttribute('height'));
          return {
            left: box.left,
            right: box.right,
            width: box.width,
            height: box.height,
            ratio,
            shown: box.height / (box.width / ratio),
            mask: getComputedStyle(image).maskImage,
          };
        }),
    );

for (const size of SIZES) {
  const upright = isUpright(size);

  test.describe(`the stage at ${size.width}x${size.height}`, () => {
    test.use({ viewport: size });

    test.beforeEach(async ({ page }) => {
      await page.goto('/');
    });

    test('never lays a title over a photo', async ({ page }) => {
      for (const slug of SERIES) {
        await show(page, slug);
        // The one exception: the name over the cover that opens a wide screen.
        const allowed = !upright && slug === 'lila' ? '.masthead' : '';

        expect(await crossings(page, slug, allowed), slug).toEqual([]);
        await expect(scene(page, slug).getByRole('heading', { level: 2 })).toHaveCount(1);
      }
    });

    if (upright) {
      test('shows one vertical photo, keeping most of it, feathered at most at the sides', async ({
        page,
      }) => {
        for (const slug of SERIES) {
          await show(page, slug);
          const photos = await photosOf(page, slug);
          const [photo] = photos;

          expect(photos, slug).toHaveLength(1);
          expect(photo?.ratio, slug).toBeLessThan(1);
          expect(photo?.shown, slug).toBeGreaterThanOrEqual(0.779);
          // It fills the width, unless that would crop more.
          if ((photo?.shown ?? 0) > 0.781) expect(photo?.width).toBeCloseTo(size.width, 0);
          if (SINGLE.includes(slug)) expect(photo?.mask, slug).toMatch(/^linear-gradient\(90deg/);
          else expect(photo?.mask, slug).toBe('none');
        }
      });
    } else {
      test('leads the bar with the title where a photo leaves no paper', async ({ page }) => {
        for (const slug of SERIES) {
          await show(page, slug);
          const title = page.locator(`[data-credits="${slug}"] .bar-title`);

          if (TITLE_IN_BAR.includes(slug)) {
            await expect(title).toBeVisible();
            await expect(title).toHaveCSS('font-size', '24px');
            await expect(title).toHaveCSS('font-weight', '500');
          } else {
            await expect(title).toHaveCount(0);
          }
        }
      });

      test('feathers the sides of a single photo only', async ({ page }) => {
        for (const slug of SERIES) {
          await show(page, slug);
          const single = SINGLE.includes(slug);
          for (const { mask } of await photosOf(page, slug)) {
            expect(mask === 'none', slug).toBe(!single);
          }
        }
      });

      test('stands framed photos whole at one height, leaving paper', async ({ page }) => {
        await show(page, 'ciudad');
        const [left, right] = await photosOf(page, 'ciudad');

        expect(left?.height).toBeCloseTo(right?.height ?? 0, 0);
        expect(left?.shown).toBeCloseTo(1, 2);
        expect(right?.shown).toBeCloseTo(1, 2);
        expect(right?.right).toBeCloseTo(size.width, 0);
        expect(left?.left).toBeGreaterThanOrEqual(size.width * 0.24 - 1);
      });
    }
  });
}

test.describe('on an upright screen', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('only the file of the photo shown is fetched', async ({ page }) => {
    const fetched: string[] = [];
    // The storage key in an address, whatever the width.
    const keyOf = (address: string) => new URL(address).pathname.split('/')[2];
    page.on('request', (request) => fetched.push(keyOf(request.url()) ?? ''));
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    const key = async (screens: string) =>
      keyOf(
        await scene(page, 'lila')
          .locator(`picture.${screens} img`)
          .evaluate((node: HTMLImageElement) => node.src),
      );

    expect(fetched).toContain(await key('for-upright'));
    expect(fetched).not.toContain(await key('for-wide'));
  });
});

test.describe('on a tablet held upright', () => {
  test.use({ viewport: { width: 820, height: 1180 }, contextOptions: { reducedMotion: 'reduce' } });

  test('a gradient paper is cropped as its photo is, so the two meet', async ({ page }) => {
    await page.goto('/');
    await show(page, 'costa');
    const { drawn, painted } = await scene(page, 'costa')
      .locator('img')
      .evaluate((image: HTMLImageElement) => {
        const { width, height } = image.getBoundingClientRect();
        const paper = image.closest('picture');
        const size = paper ? getComputedStyle(paper).backgroundSize : '';
        return {
          // The height of the whole photo, of which the screen crops some.
          drawn: Math.max(
            height,
            (width * Number(image.getAttribute('height'))) / Number(image.getAttribute('width')),
          ),
          painted: Number.parseFloat(size.split(' ')[1] ?? ''),
        };
      });

    expect(painted).toBeCloseTo(drawn, 0);
  });
});
