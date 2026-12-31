/**
 * The photo phones open a series with, chosen on the Photos tab where the first photo is a
 * horizontal one.
 */
import type { Page } from '@playwright/test';

import { drag, ids } from './admin-drags';
import { newSeries, picture, toNewPage, upload } from './admin-pages';
import { ADMIN } from './admin-server';
import { expect, PHONE, test } from './fixtures';

test.use({ baseURL: ADMIN, viewport: { width: 1440, height: 900 } });

type Shot = readonly [width: number, height: number, backdrop: string];
const HORIZONTAL: Shot = [900, 600, '#d0e4f0'];
const UPRIGHT_ONE: Shot = [600, 900, '#f4d9e8'];
const UPRIGHT_TWO: Shot = [600, 900, '#02080a'];

/** A draft that opens with a horizontal photo, then two vertical ones. */
async function opensWide(
  page: Page,
  name: string,
  shots: readonly Shot[] = [HORIZONTAL, UPRIGHT_ONE, UPRIGHT_TWO],
) {
  const id = await newSeries(page, name);
  for (const shot of shots) await upload(page, id, await picture(...shot));
  await page.reload();
  return id;
}

const choice = (page: Page) => page.locator('[data-phone-choice]');
const device = (page: Page, name: 'Computer' | 'Phone') =>
  choice(page).getByRole('button', { name, exact: true });
const item = (page: Page, at: number) => page.locator('#sheet > li').nth(at);
const forPhones = (page: Page, at: number) =>
  item(page, at).getByRole('button', { name: 'Show this photo on phones' });
const marks = (page: Page) =>
  page.locator('#sheet > li').evaluateAll((items) =>
    items.map((one) =>
      [...one.querySelectorAll('.marks .mark')]
        .map((mark) => mark.textContent.trim())
        .filter(Boolean)
        .join(' '),
    ),
  );
const save = (page: Page) => page.getByRole('button', { name: 'Save', exact: true });
const status = (page: Page) => page.locator('.topbar .state');
const saveAndLoad = (page: Page) => toNewPage(page, () => save(page).click());
const stage = (page: Page) => page.locator('[data-preview-stage]');
const shown = (page: Page) =>
  page
    .frameLocator('[data-preview] iframe:not(.coming)')
    .locator('.scene.current picture.for-upright img');
const pressed = (page: Page, name: string) =>
  page.locator('[data-preview-switches]').getByRole('button', { name, exact: true });
const sourceOf = async (page: Page, at: number) => {
  const address = await item(page, at).locator('img').getAttribute('src');
  return address?.split('/').at(-2) ?? '';
};

test('a tap chooses what phones open with, which Save keeps', async ({ page }) => {
  await opensWide(page, 'Chosen for phones');

  await expect(choice(page)).toContainText('Tap to choose what opens the series on');
  await expect(device(page, 'Computer')).toHaveAttribute('aria-pressed', 'true');
  expect(await marks(page)).toEqual(['Opens', 'Phone', '']);
  await expect(forPhones(page, 2)).toBeHidden();

  await device(page, 'Phone').click();
  await expect(stage(page)).toHaveAttribute('data-screen', 'phone');
  await expect(pressed(page, 'Home page')).toHaveAttribute('aria-pressed', 'true');
  await expect(item(page, 2).getByRole('checkbox')).toBeHidden();
  await forPhones(page, 2).click();
  expect(await marks(page)).toEqual(['Opens', '', 'Phone']);
  await expect(forPhones(page, 2)).toHaveAttribute('aria-pressed', 'true');
  await expect(status(page)).toContainText('Not saved yet');
  await expect(shown(page)).toHaveAttribute('src', new RegExp(await sourceOf(page, 2)));

  // The chosen one, tapped again, goes back to the first vertical one, which is what is stored.
  await forPhones(page, 2).click();
  expect(await marks(page)).toEqual(['Opens', 'Phone', '']);
  await expect(status(page)).toHaveText('Saved');

  await forPhones(page, 2).press('Enter');
  await saveAndLoad(page);
  await expect(page).toHaveURL(/saved=series/);
  expect(await marks(page)).toEqual(['Opens', '', 'Phone']);
  await expect(status(page)).toContainText('Saved');
});

test('Computer turns taps and the preview back, and the preview switches no taps', async ({
  page,
}) => {
  await opensWide(page, 'Back to the computer');

  await device(page, 'Phone').click();
  await pressed(page, 'Laptop').click();
  await forPhones(page, 2).click();
  expect(await marks(page)).toEqual(['Opens', '', 'Phone']);

  await device(page, 'Computer').click();
  await expect(stage(page)).toHaveAttribute('data-screen', 'laptop');
  await pressed(page, 'Phone').click();
  await expect(forPhones(page, 2)).toBeHidden();
  await item(page, 1).locator('.thumb').click();
  // A vertical opening leaves nothing to choose, and keeps what was chosen.
  await expect(choice(page)).toBeHidden();
  expect(await marks(page)).toEqual(['', 'Opens', '']);
  await item(page, 0).locator('.thumb').click();
  await expect(choice(page)).toBeVisible();
  await expect(device(page, 'Computer')).toHaveAttribute('aria-pressed', 'true');
  expect(await marks(page)).toEqual(['Opens', '', 'Phone']);
});

test.describe('the switch after the page is loaded again', () => {
  const phoneAsBefore = async (page: Page) => {
    await expect(device(page, 'Phone')).toHaveAttribute('aria-pressed', 'true');
    await expect(stage(page)).toHaveAttribute('data-screen', 'phone');
    await expect(pressed(page, 'Phone')).toHaveAttribute('aria-pressed', 'true');
  };

  test('is as it was, with the preview, after Save and after Undo', async ({ page }) => {
    await opensWide(page, 'Remembered');
    await device(page, 'Phone').click();
    await forPhones(page, 2).click();

    await saveAndLoad(page);
    await expect(page).toHaveURL(/saved=series/);
    await phoneAsBefore(page);
    // So the next tap chooses for phones, and the opening stays.
    await forPhones(page, 0).click();
    expect(await marks(page)).toEqual(['Opens Phone', '', '']);

    page.once('dialog', (dialog) => void dialog.accept());
    await toNewPage(page, () => page.locator('[data-undo]').click());
    await expect(page).toHaveURL(/undone=/);
    await phoneAsBefore(page);
    expect(await marks(page)).toEqual(['Opens', '', 'Phone']);
  });

  test('brings the preview to it, whatever the preview showed', async ({ page }) => {
    await opensWide(page, 'Agreed');
    await device(page, 'Phone').click();
    await pressed(page, 'Laptop').click();

    await page.reload();

    await phoneAsBefore(page);
  });

  test('is Computer where the opening is vertical by then, the preview as it was', async ({
    page,
    context,
  }) => {
    await opensWide(page, 'Vertical since');
    await device(page, 'Phone').click();
    // Another tab, which remembers nothing of this one, gives it a vertical opening.
    const other = await context.newPage();
    await other.goto(page.url());
    await item(other, 1).locator('.thumb').click();
    await saveAndLoad(other);
    await expect(other).toHaveURL(/saved=series/);
    await other.close();

    await page.reload();

    await expect(choice(page)).toBeHidden();
    await expect(stage(page)).toHaveAttribute('data-screen', 'phone');
    await item(page, 0).locator('.thumb').click();
    await expect(device(page, 'Computer')).toHaveAttribute('aria-pressed', 'true');
    // Nor does it come back with a horizontal opening at the next load.
    await page.locator('[data-preview-switches]').getByRole('button', { name: 'Laptop' }).click();
    await saveAndLoad(page);
    await expect(page).toHaveURL(/saved=series/);
    await expect(device(page, 'Computer')).toHaveAttribute('aria-pressed', 'true');
    await expect(stage(page)).toHaveAttribute('data-screen', 'laptop');
  });
});

test.describe('the words over the sheet', () => {
  const added = 'Added photos are saved at once.';
  const tap = 'Tap a photo to open the series with it.';
  const why = 'A horizontal photo doesn’t fit an upright phone';
  const crop = 'Phones crop this one.';
  const words = (page: Page) => page.locator('#photos');

  test('say each thing once while the switch shows', async ({ page }) => {
    await opensWide(page, 'Few words');
    const panel = words(page);

    await expect(panel.getByText(`${added} Drag to change the order.`)).toBeVisible();
    await expect(panel.getByText(tap)).toBeHidden();
    await expect(panel.getByText(why)).toBeVisible();
    await expect(panel.getByText(crop)).toBeHidden();

    await device(page, 'Phone').click();
    await forPhones(page, 0).click();
    await expect(panel.getByText(why)).toBeHidden();
    await expect(panel.getByText(crop)).toBeVisible();

    await device(page, 'Computer').click();
    await item(page, 1).locator('.thumb').click();
    await expect(panel.getByText(tap)).toBeVisible();
    await expect(panel.locator('[data-with-switch]')).toBeHidden();
    await expect(panel.getByText(added)).toBeVisible();
  });
});

test('dragging a photo while taps choose for phones moves it and chooses nothing', async ({
  page,
}) => {
  await opensWide(page, 'Dragged');
  await device(page, 'Phone').click();
  const before = await ids(page);

  await drag(page, 2, 1);

  expect(await ids(page)).toEqual([before[0], before[2], before[1]]);
  // Still the first vertical one, which is now the other: by itself, not by a choice.
  expect(await marks(page)).toEqual(['Opens', 'Phone', '']);
  await expect(forPhones(page, 1)).toHaveAttribute('aria-pressed', 'false');
});

test('a horizontal one for phones leads to the point that stays visible', async ({ page }) => {
  await opensWide(page, 'Cropped');
  const crop = choice(page).getByRole('link', { name: 'Choose which part stays visible.' });
  await expect(crop).toBeHidden();

  await device(page, 'Phone').click();
  await forPhones(page, 0).click();

  expect(await marks(page)).toEqual(['Opens Phone', '', '']);
  await expect(crop).toBeVisible();
  const id = await item(page, 0).getAttribute('data-item');
  await expect(crop).toHaveAttribute('href', `/admin/photos/${id}`);
});

test('a photo added keeps the choice, and counts as nothing unsaved', async ({ page }) => {
  await opensWide(page, 'Added after', [HORIZONTAL]);
  await expect(choice(page)).toBeVisible();

  await page.locator('[data-upload] input[type=file]').setInputFiles({
    name: 'invented.jpg',
    mimeType: 'image/jpeg',
    buffer: await picture(...UPRIGHT_ONE),
  });
  await expect(page.locator('#sheet > li')).toHaveCount(2);
  await expect.poll(() => marks(page)).toEqual(['Opens', 'Phone']);
  await expect(status(page)).not.toContainText('Not saved');

  await device(page, 'Phone').click();
  await forPhones(page, 0).click();
  await page.locator('[data-upload] input[type=file]').setInputFiles({
    name: 'invented-2.jpg',
    mimeType: 'image/jpeg',
    buffer: await picture(...UPRIGHT_TWO),
  });
  await expect(page.locator('#sheet > li')).toHaveCount(3);
  await expect.poll(() => marks(page)).toEqual(['Opens Phone', '', '']);
  await expect(forPhones(page, 2)).toBeVisible();
  await expect(status(page)).toContainText('Not saved yet');
});

/** Where the caption, the stage and the photo are on the home page of an upright screen. */
const uprightBoxes = (page: Page) =>
  page.locator('.scene.current').evaluate((node) => {
    const box = (selector: string) => {
      const found = node.querySelector(selector)?.getBoundingClientRect();
      return {
        top: found?.top ?? 0,
        bottom: found?.bottom ?? 0,
        left: found?.left ?? 0,
        right: found?.right ?? 0,
      };
    };
    return { caption: box('.caption'), photos: box('.photos'), image: box('.photos img') };
  });

/** Chooses the first photo, a horizontal one, for phones and saves. */
async function chooseFirst(page: Page) {
  await device(page, 'Phone').click();
  await forPhones(page, 0).click();
  await saveAndLoad(page);
  await expect(page).toHaveURL(/saved=series/);
}

test('a horizontal photo chosen for phones fills the screen, under the title', async ({ page }) => {
  await opensWide(page, 'Chosen fills', [HORIZONTAL]);
  await chooseFirst(page);
  await page.setViewportSize(PHONE);

  await page.goto('/admin/preview/home/chosen-fills');
  const boxes = await uprightBoxes(page);

  expect(boxes.image).toEqual(boxes.photos);
  expect(boxes.image.right - boxes.image.left).toBe(PHONE.width);
  expect(boxes.caption.bottom).toBeLessThanOrEqual(boxes.image.top);
});

test('a horizontal one that nobody chose is the strip it was', async ({ page }) => {
  await opensWide(page, 'Nobody chose', [HORIZONTAL]);
  await page.setViewportSize(PHONE);

  await page.goto('/admin/preview/home/nobody-chose');
  const { image } = await uprightBoxes(page);

  expect(image.right - image.left).toBe(PHONE.width);
  // At least 78% of it in sight: as tall as that lets it be.
  expect(image.bottom - image.top).toBeCloseTo(PHONE.width / 0.78 / 1.5, 0);
});

test('a gradient paper covers the whole stage behind a chosen horizontal photo', async ({
  page,
}) => {
  await opensWide(page, 'Chosen on a gradient', [HORIZONTAL]);
  await page.getByRole('tab', { name: 'Look' }).click();
  await page.getByText('Choose my own colours').click();
  await page.getByText('Add a colour').click();
  await page.locator('[name="use1"]').check();
  await page.getByLabel('Colour 2', { exact: true }).fill('#204060');
  await page.getByRole('tab', { name: 'Photos' }).click();
  await chooseFirst(page);
  await page.setViewportSize(PHONE);

  await page.goto('/admin/preview/home/chosen-on-a-gradient');
  const picture = page.locator('.scene.current.graded-upright picture.for-upright');

  await expect(picture).toHaveCSS('background-size', '100% 100%');
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 360, height: 640 } });

  for (const text of ['100%', '200%']) {
    test(`the two words fit at ${text} text`, async ({ page }) => {
      await opensWide(page, `Narrow ${text}`);
      await page.evaluate((size) => {
        document.documentElement.style.fontSize = size;
      }, text);

      for (const name of ['Computer', 'Phone'] as const) {
        const box = await device(page, name).boundingBox();
        expect(box && box.x >= 0 && box.x + box.width <= 360).toBe(true);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
    });
  }
});

test.describe('without the script', () => {
  test.use({ javaScriptEnabled: false });

  test('a box per photo chooses, and one leaves it to the first vertical one', async ({ page }) => {
    await opensWide(page, 'Unscripted choice');
    const box = (at: number) => item(page, at).getByRole('radio', { name: 'On phones' });
    const first = page.getByRole('radio', { name: 'The first vertical one' });
    await expect(first).toBeChecked();
    await expect(device(page, 'Phone')).toBeHidden();

    await box(2).check();
    await saveAndLoad(page);
    await expect(box(2)).toBeChecked();
    expect(await marks(page)).toEqual(['Opens', '', 'Phone']);

    await first.check();
    await saveAndLoad(page);
    await expect(first).toBeChecked();
  });
});
