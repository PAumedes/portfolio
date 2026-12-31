/**
 * What the script of the editor does: its parts one at a time, how saving stands, the photos
 * tapped and moved, the look drawn with his photos, the credits, and the preview of what is not
 * saved.
 */
import type { Locator, Page } from '@playwright/test';

import { centre, drag, ids } from './admin-drags';
import { newSeries, openPart, picture, seriesWithPhoto, toNewPage, upload } from './admin-pages';
import { ADMIN } from './admin-server';
import { expect, PHONE, test } from './fixtures';

test.use({ baseURL: ADMIN, viewport: { width: 1440, height: 900 } });

const tab = (page: Page, name: string) => page.getByRole('tab', { name, exact: false });
const status = (page: Page) => page.locator('.topbar .state');
const save = (page: Page) => page.getByRole('button', { name: 'Save', exact: true });
const undo = (page: Page) => page.locator('[data-undo]');
const saveAndLoad = (page: Page) => toNewPage(page, () => save(page).click());
const publishAndLoad = (page: Page) =>
  toNewPage(page, () => page.getByRole('button', { name: 'Publish' }).first().click());
const title = (page: Page) => page.locator('#details').getByLabel('Title', { exact: true });
const inside = (page: Page) => page.frameLocator('[data-preview] iframe:not(.coming)');
const panels = (page: Page) => page.locator('[data-panel]:visible');
const ticked = (page: Page) =>
  page
    .locator('#sheet li')
    .evaluateAll((items) =>
      items.map((item) => item.querySelector('[data-opens-mark]')?.textContent.trim() ?? ''),
    );

/** A draft of upright photos, each of a backdrop of its own. */
async function seriesOf(page: Page, name: string, backdrops: string[]): Promise<string> {
  const id = await newSeries(page, name);
  for (const backdrop of backdrops) await upload(page, id, await picture(600, 900, backdrop));
  await page.reload();
  return id;
}
const THREE = ['#f4d9e8', '#02080a', '#d0e4f0'];

test.describe('the parts', () => {
  test('show one at a time, kept by the address across Save and Undo', async ({ page }) => {
    await seriesWithPhoto(page, 'Parts');

    await expect(tab(page, 'Photos')).toHaveAttribute('aria-selected', 'true');
    await expect(panels(page)).toHaveCount(1);
    await tab(page, 'Details').click();
    await expect(page).toHaveURL(/#details$/);
    await expect(page.locator('#details')).toBeVisible();
    await expect(page.locator('#photos')).toBeHidden();
    await expect(tab(page, 'Details')).toBeInViewport();

    await title(page).fill('Parts kept');
    await save(page).click();
    await expect(page).toHaveURL(/\?saved=series#details$/);
    await expect(tab(page, 'Details')).toHaveAttribute('aria-selected', 'true');
    await expect(tab(page, 'Details')).toBeFocused();

    await title(page).fill('Parts undone');
    page.once('dialog', (dialog) => void dialog.accept());
    await undo(page).click();
    await expect(title(page)).toHaveValue('Parts kept');
    await expect(tab(page, 'Details')).toHaveAttribute('aria-selected', 'true');
    await expect(page).toHaveURL(/#details$/);
  });

  test('draw no ring round the tab after Save by the pointer, and draw it by keys', async ({
    page,
  }) => {
    await seriesWithPhoto(page, 'Ringed');
    await openPart(page, 'Details');
    const chosen = tab(page, 'Details');

    await title(page).fill('Ringed once');
    await save(page).click();
    await expect(chosen).toBeFocused();
    await expect(chosen).toHaveCSS('outline-style', 'none');
    // The ring comes back with the first key.
    await page.keyboard.press('Shift');
    await expect(chosen).toHaveCSS('outline-style', 'solid');

    await title(page).fill('Ringed twice');
    await save(page).focus();
    await page.keyboard.press('Enter');
    await expect(chosen).toBeFocused();
    await expect(chosen).toHaveCSS('outline-style', 'solid');
  });

  test('underline nothing under the pointer, the line below saying which is chosen', async ({
    page,
  }) => {
    await seriesWithPhoto(page, 'Hovered');
    const controls = page.locator('[data-tabs] a, [data-preview-switches] button');
    await expect(controls).toHaveCount(8);

    for (const control of await controls.all()) {
      await control.hover();
      await expect(control).toHaveCSS('text-decoration-line', 'none');
    }
  });

  test('are chosen by the arrow keys too', async ({ page }) => {
    await seriesWithPhoto(page, 'Arrows');
    await tab(page, 'Photos').focus();

    await page.keyboard.press('ArrowRight');
    await expect(tab(page, 'Look')).toBeFocused();
    await expect(page.locator('#look')).toBeVisible();
    await page.keyboard.press('End');
    await expect(page.locator('#details')).toBeVisible();
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('#photos')).toBeVisible();
  });

  test('open the one with the problem after a refusal', async ({ page, problems }) => {
    await seriesWithPhoto(page, 'Refused part');
    await openPart(page, 'Details');
    await page.getByText('Address of the page').click();
    await page.locator('#details').getByLabel('Address').fill('Not an address');
    await openPart(page, 'Look');

    await save(page).click();

    await expect(page.getByRole('alert')).toContainText('Nothing was saved');
    await expect(page.locator('#details')).toBeVisible();
    await expect(tab(page, 'Details')).toHaveAttribute('aria-selected', 'true');
    await expect(tab(page, 'Details')).toContainText('check this');
    await expect(page).toHaveURL(/#details$/);
    problems.splice(0);
  });

  test('show a number that is out of range, on a save from another part', async ({
    page,
    problems,
  }) => {
    await seriesWithPhoto(page, 'Out of range');
    await openPart(page, 'Look');
    await page.getByText('Choose my own colours').click();
    await page.getByLabel('Feather').fill('50');
    await page.getByText('Choose my own colours').click();
    await openPart(page, 'Details');

    await save(page).click();

    await expect(page.getByRole('alert')).toContainText('Look');
    await expect(tab(page, 'Look')).toHaveAttribute('data-refused', '');
    await expect(page.getByLabel('Feather')).toHaveValue('50');
    // The browser reports the 422 itself.
    problems.splice(0);
  });

  test('are reached from the list of what is missing', async ({ page }) => {
    await seriesWithPhoto(page, 'Led there');
    await page.getByText(/things to look at/).click();

    await page.locator('[data-missing] a', { hasText: 'No credits' }).click();

    await expect(page.locator('#credits')).toBeVisible();
    await expect(tab(page, 'Credits')).toHaveAttribute('aria-selected', 'true');
  });

  test.describe('without JavaScript', () => {
    test.use({ javaScriptEnabled: false });

    test('stand one under another', async ({ page }) => {
      await newSeries(page, 'Stacked');

      await expect(panels(page)).toHaveCount(4);
      await expect(page.getByRole('heading', { level: 2, name: 'Look' })).toBeVisible();
    });
  });
});

test.describe('how saving stands', () => {
  test('is said as it changes, and Save and Undo wait for something', async ({ page }) => {
    await seriesWithPhoto(page, 'Standing');
    await openPart(page, 'Details');
    await expect(status(page)).toHaveText('Saved');
    await expect(save(page)).toBeDisabled();
    await expect(undo(page)).toHaveAttribute('aria-disabled', 'true');

    await title(page).fill('Changed');
    await expect(status(page)).toHaveText('Not saved yet.');
    await expect(save(page)).toBeEnabled();
    await expect(undo(page)).not.toHaveAttribute('aria-disabled', 'true');

    await title(page).fill('Standing');
    await expect(status(page)).toHaveText('Saved');
    await expect(save(page)).toBeDisabled();
  });

  test('counts a paper chosen and given up as saved', async ({ page }) => {
    await seriesWithPhoto(page, 'And back');
    await openPart(page, 'Look');
    await page.getByText('Choose my own colours').click();
    const look = page.locator('#look');
    await look.getByText('Add a colour').click();

    await look.getByLabel('Use colour 2').check();
    await look.getByLabel('Colour 2', { exact: true }).fill('#000000');
    await expect(status(page)).toHaveText('Not saved yet.');
    await look.getByLabel('Use colour 2').uncheck();

    await expect(status(page)).toHaveText('Saved');
  });

  test('says of a published series that the site has not changed', async ({ page }) => {
    await seriesWithPhoto(page, 'On the site');
    await publishAndLoad(page);
    await expect(status(page)).toHaveText('Saved');
    await openPart(page, 'Details');

    await title(page).fill('Changed');

    await expect(status(page)).toHaveText('Not saved yet. The site has not changed.');
  });

  test('warns that taking a series off the site saves too only while something is unsaved', async ({
    page,
  }) => {
    await seriesWithPhoto(page, 'Taken off');
    await publishAndLoad(page);
    await openPart(page, 'Details');
    const warning = page.getByText('This saves what is on the page too.');
    await expect(page.getByText('Taking it off deletes nothing.')).toBeVisible();
    await expect(warning).toBeHidden();

    await title(page).fill('Another');

    await expect(warning).toBeVisible();
  });

  test('is short on a phone', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await seriesWithPhoto(page, 'Short');
    await openPart(page, 'Details');
    await expect(undo(page)).toBeHidden();

    await title(page).fill('Changed');

    await expect(status(page)).toHaveText('Not saved');
    await expect(undo(page)).toBeVisible();
  });

  test('keeps what is typed when Undo is not meant, and asks once', async ({ page }) => {
    await seriesWithPhoto(page, 'Undone');
    await openPart(page, 'Details');
    await title(page).fill('Typed');
    const asked: string[] = [];
    page.once('dialog', (dialog) => {
      asked.push(dialog.type());
      void dialog.dismiss();
    });

    await undo(page).click();
    expect(asked).toEqual(['confirm']);
    await expect(title(page)).toHaveValue('Typed');

    page.on('dialog', (dialog) => {
      asked.push(dialog.type());
      void dialog.accept();
    });
    await undo(page).click();
    await expect(title(page)).toHaveValue('Undone');
    await expect(status(page)).toHaveText('Saved');
    expect(asked).toEqual(['confirm', 'confirm']);
    await expect(page.locator('[data-editor-form]')).toHaveAttribute('autocomplete', 'off');
  });
});

test.describe('the photos', () => {
  test('open the series with those tapped, marked at once', async ({ page }) => {
    await seriesOf(page, 'Tapped', THREE);
    const handles = page.locator('#sheet [data-handle]');
    expect(await ticked(page)).toEqual(['Opens', '', '']);
    await expect(status(page)).toHaveText('Saved');

    await handles.nth(2).click();
    expect(await ticked(page)).toEqual(['', '', 'Opens']);
    await expect(page.locator('#sheet input[name="opens"]:checked')).toHaveCount(1);
    await expect(status(page)).toHaveText('Not saved yet.');
    // The last cannot be let go of.
    await handles.nth(2).click();
    expect(await ticked(page)).toEqual(['', '', 'Opens']);

    await openPart(page, 'Look');
    await page.getByRole('radio', { name: /^Two side by side/ }).check();
    await openPart(page, 'Photos');
    await handles.nth(0).click();
    expect(await ticked(page)).toEqual(['Second', '', 'Opens']);

    await saveAndLoad(page);
    await expect(status(page)).toHaveText('Saved');
    expect(await ticked(page)).toEqual(['Second', '', 'Opens']);
  });

  test('follow the layout and the order while none was tapped, storing nothing', async ({
    page,
  }) => {
    await seriesOf(page, 'By themselves', THREE);
    await openPart(page, 'Look');
    await page.getByRole('radio', { name: /^Two side by side/ }).check();
    await openPart(page, 'Photos');
    expect(await ticked(page)).toEqual(['Opens', 'Second', '']);

    await drag(page, 2, 0);
    expect(await ticked(page)).toEqual(['Opens', 'Second', '']);

    await save(page).click();
    await expect(status(page)).toHaveText('Saved');
    await expect(page.locator('#sheet li').first()).toHaveAttribute('data-home', '');
  });

  test('are one alone once the layout has room for one, both again on going back', async ({
    page,
  }) => {
    await seriesOf(page, 'Room', THREE);
    const layout = async (value: string) => {
      await openPart(page, 'Look');
      await page.locator(`#look [value="${value}"]`).check();
      await openPart(page, 'Photos');
    };
    await layout('pair');
    await page.locator('#sheet [data-handle]').nth(2).click();
    const two = await ticked(page);
    expect(two.filter(Boolean)).toHaveLength(2);

    await layout('cover');
    expect((await ticked(page)).filter(Boolean)).toEqual(['Opens']);
    await layout('pair');
    expect(await ticked(page)).toEqual(two);

    await layout('cover');
    await saveAndLoad(page);
    await expect(status(page)).toHaveText('Saved');
    await layout('pair');
    expect((await ticked(page)).filter(Boolean)).toEqual(['Opens']);
  });

  test('are moved by keyboard without a request, to be saved', async ({ page }) => {
    await seriesOf(page, 'Keys and script', THREE);
    const before = await ids(page);
    const sent: string[] = [];
    page.on('request', (request) => {
      if (request.method() === 'POST' && !request.url().includes('/preview/')) {
        sent.push(request.url());
      }
    });
    const second = page.locator('#sheet li').nth(1);
    await page.locator('#sheet input[name="opens"]').nth(1).focus();
    await page.keyboard.press('Tab');
    await expect(second.getByRole('button', { name: 'Move earlier' })).toBeFocused();
    await page.keyboard.press('Enter');

    expect(await ids(page)).toEqual([before[1], before[0], before[2]]);
    await expect(
      page.locator('#sheet li').first().getByRole('button', { name: 'Move earlier' }),
    ).toBeFocused();
    await expect(status(page)).toHaveText('Not saved yet.');
    expect(sent).toEqual([]);
    // Back where it was, nothing is left to save.
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    expect(await ids(page)).toEqual(before);
    await expect(status(page)).toHaveText('Saved');
  });

  test('are equal in height and cropped, the mark on the photo and Edit clear of it', async ({
    page,
  }) => {
    const id = await newSeries(page, 'Shapes');
    await upload(page, id, await picture(600, 900, '#dddddd'));
    await upload(page, id, await picture(900, 600, '#dddddd'));
    await page.reload();
    const thumbs = page.locator('#sheet .thumb');

    await expect(page.locator('#sheet img').first()).toHaveCSS('object-fit', 'cover');
    const [first, second] = [await thumbs.first().boundingBox(), await thumbs.nth(1).boundingBox()];
    expect(second?.height).toBe(first?.height);
    const mark = await page.locator('#sheet [data-opens-mark]').first().boundingBox();
    expect(mark?.y).toBeGreaterThan(first?.y ?? 0);
    expect((mark?.y ?? 0) + (mark?.height ?? 0)).toBeLessThanOrEqual(
      (first?.y ?? 0) + (first?.height ?? 0) + 1,
    );
    const edit = await page.locator('#sheet a.edit').first().boundingBox();
    expect(edit?.y).toBeGreaterThanOrEqual((first?.y ?? 0) + (first?.height ?? 0));
    expect(edit?.height).toBeGreaterThanOrEqual(44);
  });

  test('keep every unsaved choice when more are added', async ({ page }) => {
    await seriesOf(page, 'More added', THREE);
    await page.locator('#sheet [data-handle]').nth(2).click();
    await drag(page, 1, 0);
    const before = await ids(page);
    await openPart(page, 'Look');
    await page.getByRole('radio', { name: /^Framed/ }).check();
    await openPart(page, 'Credits');
    await page.getByRole('combobox', { name: 'Name of person 1' }).fill('Ada Kept');
    await page.getByRole('group', { name: 'Roles of person 1' }).getByLabel('Hair').check();
    await openPart(page, 'Photos');

    await page.getByLabel(/^Add photos/).setInputFiles({
      name: 'new.jpg',
      mimeType: 'image/jpeg',
      buffer: await picture(600, 900, '#ffffff'),
    });
    await expect(page.locator('#sheet li')).toHaveCount(4);

    expect((await ids(page)).slice(0, 3)).toEqual(before);
    expect(await ticked(page)).toEqual(['', '', 'Opens', '']);
    await expect(page.locator('[value="framed"]')).toBeChecked();
    await expect(page.locator('#credits [name="name"]').first()).toHaveValue('Ada Kept');
    await expect(status(page)).toHaveText('Not saved yet.');
  });
});

test.describe('the look, drawn with his photos', () => {
  const picturesOf = (page: Page, layout: string) =>
    page.locator(`[data-layout-picture="${layout}"] img`);
  const sourceOf = (item: Locator) => item.getAttribute('src');

  test('follows the photos, the paper and the order', async ({ page }) => {
    await seriesOf(page, 'Drawn', THREE);
    const sheet = page.locator('#sheet img');
    const sources = await sheet.evaluateAll((all) => all.map((one) => one.getAttribute('src')));
    await openPart(page, 'Look');
    await expect(picturesOf(page, 'cover')).toHaveCount(1);
    await expect(picturesOf(page, 'pair')).toHaveCount(2);
    expect(await sourceOf(picturesOf(page, 'single'))).toBe(sources[0]);
    const ground = page.locator('[data-layout-picture="single"] .stage');

    await page.getByText('Choose my own colours').click();
    await page.getByLabel('Colour 1', { exact: true }).fill('#204060');
    await expect(ground).toHaveCSS('background-color', 'rgb(32, 64, 96)');

    await openPart(page, 'Photos');
    await page.locator('#sheet [data-handle]').nth(1).click();
    await openPart(page, 'Look');
    expect(await sourceOf(picturesOf(page, 'single'))).toBe(sources[1]);
  });

  test('offers pairs from the opening photos, the current one marked', async ({ page }) => {
    await seriesWithPhoto(page, 'Paired', await picture(600, 900, '#02080a'));
    await openPart(page, 'Look');
    const pairs = page.locator('[data-pairs] button');
    await expect(pairs.nth(1)).toBeVisible();
    // Still white: what it has comes first, and is marked.
    await expect(pairs.first()).toHaveAttribute('aria-pressed', 'true');
    await expect(pairs.first()).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    expect(await pairs.count()).toBeLessThanOrEqual(5);

    await pairs.nth(1).click();

    await expect(pairs.nth(1)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-pairs] [aria-pressed="true"]')).toHaveCount(1);
    await expect(page.locator('#look [name="colour0"]')).not.toHaveValue('#ffffff');
    await expect(status(page)).toHaveText('Not saved yet.');
    await expect(page.locator('#look [data-contrast]')).toBeHidden();
    // What it had stays on offer, to go back to.
    await pairs.first().click();
    await expect(status(page)).toHaveText('Saved');
  });

  test('takes colours from the other photos of the series too', async ({ page }) => {
    const id = await seriesWithPhoto(page, 'Coloured', await picture(600, 900, '#02080a'));
    await upload(page, id, await picture(600, 900, '#c8961e'));
    await page.reload();
    await openPart(page, 'Look');

    const inks = () =>
      page
        .locator('[data-pairs] button')
        .evaluateAll((all) =>
          all.map((one) => getComputedStyle(one).color.match(/\d+/g)?.map(Number) ?? []),
        );
    // Gold: much red, a good part green, little blue.
    await expect
      .poll(async () =>
        (await inks()).some(
          ([r = 0, g = 0, b = 0]) => r > 180 && g > 130 && b < r - 50 && g > b + 30,
        ),
      )
      .toBe(true);
  });

  test('keeps the warning of the contrast in sight with its own colours folded', async ({
    page,
  }) => {
    await seriesWithPhoto(page, 'Faint');
    await openPart(page, 'Look');
    await page.getByText('Choose my own colours').click();
    await page.getByLabel(/^Ink \(/).fill('#eeeeee');
    await page.getByText('Choose my own colours').click();

    await expect(page.locator('#look [data-contrast]')).toBeVisible();
    await expect(page.locator('#look [data-contrast]')).toContainText('Hard to read');
  });

  test('takes pairs from the photos a new series gets', async ({ page }) => {
    await newSeries(page, 'Pairs arrive');
    await page.getByLabel(/^Add photos/).setInputFiles({
      name: 'a.jpg',
      mimeType: 'image/jpeg',
      buffer: await picture(600, 900, '#02080a'),
    });
    await openPart(page, 'Look');

    await expect(page.locator('[data-pairs] button').nth(1)).toBeVisible();
    await expect(page.locator('[data-layout-picture="single"] img')).toHaveCount(1);
    await expect(status(page)).toHaveText('Saved');
  });
});

test.describe('the credits', () => {
  test('are added, moved and taken out without a request', async ({ page }) => {
    await seriesWithPhoto(page, 'Credited');
    await openPart(page, 'Credits');
    const credits = page.locator('#credits');
    const names = () =>
      credits
        .locator('[name="name"]')
        .evaluateAll((all) => all.map((one) => (one as HTMLInputElement).value));
    const fill = async (person: number, name: string, role: string) => {
      await credits.getByRole('combobox', { name: `Name of person ${person}` }).fill(name);
      await credits
        .getByRole('group', { name: `Roles of person ${person}` })
        .getByLabel(role)
        .check();
    };
    const sent: string[] = [];
    page.on('request', (request) => {
      if (request.method() === 'POST' && !request.url().includes('/preview/')) {
        sent.push(request.url());
      }
    });

    await fill(1, 'Ada First', 'Model');
    await credits.getByRole('button', { name: 'Add a person' }).click();
    await fill(2, 'Bo Second', 'Hair');
    await credits.getByRole('button', { name: 'Move up: person 2' }).click();
    expect(await names()).toEqual(['Bo Second', 'Ada First']);
    await expect(
      credits.getByRole('group', { name: 'Roles of person 1' }).getByLabel('Hair'),
    ).toBeChecked();
    await credits.getByRole('button', { name: 'Move down: person 1' }).click();
    expect(await names()).toEqual(['Ada First', 'Bo Second']);
    await credits.getByRole('button', { name: 'Remove: person 1' }).click();
    expect(await names()).toEqual(['Bo Second']);
    await credits.getByRole('button', { name: 'Remove: person 1' }).click();
    expect(await names()).toEqual([]);
    await expect(credits.getByRole('button', { name: 'Add a person' })).toBeFocused();
    await credits.getByRole('button', { name: 'Add a person' }).click();
    await fill(1, 'Cy Third', 'Makeup');
    expect(sent).toEqual([]);

    await saveAndLoad(page);
    await expect(status(page)).toHaveText('Saved');
    expect(await names()).toEqual(['Cy Third', '']);
  });

  test('offer no way up from the first, nor down where nobody is below', async ({ page }) => {
    await seriesWithPhoto(page, 'Ends of the list');
    await openPart(page, 'Credits');
    const credits = page.locator('#credits');
    const button = (name: string) => credits.getByRole('button', { name });
    const name = (person: number) =>
      credits.getByRole('combobox', { name: `Name of person ${person}` });

    await name(1).fill('Ada First');
    await expect(button('Move up: person 1')).toBeHidden();
    await expect(button('Move down: person 1')).toBeHidden();
    await button('Add a person').click();
    await name(2).fill('Bo Second');

    await expect(button('Move down: person 1')).toBeVisible();
    await expect(button('Move up: person 2')).toBeVisible();
    await expect(button('Move down: person 2')).toBeHidden();
  });
});

test.describe('the preview of what is not saved', () => {
  const scene = (page: Page) => inside(page).locator('.scene.current h2');
  const press = (page: Page, name: string) =>
    page.locator('[data-preview-switches]').getByRole('button', { name, exact: true }).click();

  test('shows each choice without saving, and fills no history', async ({ page }) => {
    await seriesWithPhoto(page, 'Shown');
    await openPart(page, 'Details');
    const length = await page.evaluate(() => history.length);

    await title(page).fill('Typed only');
    await expect(scene(page)).toHaveText('Typed only');
    await title(page).fill('Typed again');
    await expect(scene(page)).toHaveText('Typed again');
    await expect(page.locator('[data-preview] iframe')).toHaveCount(1);

    expect(await page.evaluate(() => history.length)).toBe(length);
    const stored = await (await page.request.get(page.url())).text();
    expect(stored).not.toContain('Typed again');
  });

  test('draws the paper and the photos chosen', async ({ page }) => {
    await seriesOf(page, 'Painted', THREE);
    await openPart(page, 'Look');
    await page.getByText('Choose my own colours').click();

    await page.getByLabel('Colour 1', { exact: true }).fill('#204060');
    await page.getByLabel(/^Ink \(/).fill('#eeeeee');
    const shown = inside(page).locator('.scene.current');
    await expect(shown).toHaveCSS('background-color', 'rgb(32, 64, 96)');
    await expect(shown.locator('h2')).toHaveCSS('color', 'rgb(238, 238, 238)');

    await openPart(page, 'Photos');
    const source = await page.locator('#sheet img').nth(2).getAttribute('src');
    const file = source?.split('/').at(-2) ?? 'none';
    await page.locator('#sheet [data-handle]').nth(2).click();
    await expect(inside(page).locator('.scene.current .photos img').first()).toHaveAttribute(
      'srcset',
      new RegExp(file),
    );
  });

  test('masks a single photo by its feather', async ({ page }) => {
    await seriesWithPhoto(page, 'Feathered');
    await openPart(page, 'Look');
    await page.getByText('Choose my own colours').click();

    await page.getByLabel('Feather').fill('21');

    const photo = inside(page).locator('.scene.current .photos img').first();
    await expect(photo).toHaveCSS('mask-image', /21%/);
  });

  test('has the series page too, scrolled by keyboard, where nothing is followed', async ({
    page,
  }) => {
    await seriesOf(page, 'Long page', THREE);
    await press(page, 'Series page');
    await expect(inside(page).locator('h1')).toHaveText('Long page');
    const top = () =>
      page
        .locator('[data-preview] iframe:not(.coming)')
        .evaluate((node: HTMLIFrameElement) => Math.round(node.contentWindow?.scrollY ?? -1));
    const screen = page.locator('[data-preview] .screen');

    await screen.focus();
    await page.keyboard.press('PageDown');
    await expect.poll(top).toBeGreaterThan(200);
    const at = await top();

    await openPart(page, 'Details');
    await title(page).fill('Still there');
    await expect(inside(page).locator('h1')).toHaveText('Still there');
    expect(await top()).toBe(at);
    await screen.focus();
    await page.keyboard.press('Home');
    await expect.poll(top).toBe(0);

    // Tried again if a newer preview takes the frame's place meanwhile, as below.
    let box = { x: 0, y: 0 };
    await expect(async () => {
      const found = await inside(page).locator('header a').first().boundingBox();
      expect(found).not.toBeNull();
      box = found ?? box;
    }).toPass();
    await page.mouse.click(box.x + 2, box.y + 2);
    await page.waitForTimeout(500);
    await expect(inside(page).locator('h1')).toHaveText('Still there');
  });

  test('keeps the page and screen chosen across Save', async ({ page }) => {
    await seriesWithPhoto(page, 'Remembered');
    await press(page, 'Series page');
    await press(page, 'Phone');
    await expect(inside(page).locator('h1')).toHaveText('Remembered');
    await openPart(page, 'Details');
    await title(page).fill('Remembered still');

    await saveAndLoad(page);

    await expect(page.getByRole('button', { name: 'Series page', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.getByRole('button', { name: 'Phone', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(inside(page).locator('h1')).toHaveText('Remembered still');
    await expect(async () => {
      const width = await inside(page)
        .locator('html')
        .evaluate(() => innerWidth);
      expect(width).toBe(390);
    }).toPass();
    await expect(page.locator('.previews a:visible')).toHaveCount(2);
  });

  test('says when it fails, keeps the last good one, and tries again', async ({
    page,
    problems,
  }) => {
    await seriesWithPhoto(page, 'Failing');
    await openPart(page, 'Details');
    await title(page).fill('Good one');
    await expect(scene(page)).toHaveText('Good one');

    await page.route('**/draft/**', (route) => route.fulfill({ status: 500, body: 'Error' }), {
      times: 1,
    });
    await title(page).fill('Failed one');
    await expect(page.locator('[data-preview-said]')).toContainText('could not be updated');
    await expect(scene(page)).toHaveText('Good one');

    await title(page).fill('Better one');
    await expect(scene(page)).toHaveText('Better one');
    await expect(page.locator('[data-preview-said]')).toBeEmpty();
    // The browser reports the 500 itself.
    problems.splice(0);
  });

  test('is never replaced by an older one that comes late', async ({ page }) => {
    await seriesWithPhoto(page, 'Late');
    await openPart(page, 'Details');
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    let first = true;
    const asked: string[] = [];
    await page.route('**/draft/**', async (route) => {
      asked.push(route.request().url());
      if (first) {
        first = false;
        await held;
      }
      await route.continue().catch(() => undefined);
    });

    await title(page).fill('The older');
    await expect.poll(() => asked.length).toBe(1);
    await title(page).fill('The newer');
    await expect(scene(page)).toHaveText('The newer');
    release();
    await page.waitForTimeout(500);

    await expect(scene(page)).toHaveText('The newer');
    await expect(page.locator('[data-preview] iframe')).toHaveCount(1);
  });

  for (const size of [
    { width: 1440, height: 900 },
    { width: 1280, height: 680 },
    { width: 1024, height: 768 },
    { width: 820, height: 1180 },
    PHONE,
    { width: 360, height: 640 },
  ]) {
    test(`is whole and in sight at ${size.width}x${size.height}, with what the bar is for`, async ({
      page,
    }) => {
      await page.setViewportSize(size);
      await seriesWithPhoto(page, `Fits ${size.width} ${size.height}`);

      await expect(async () => {
        const screen = await page.locator('[data-preview] .screen').boundingBox();
        expect(screen?.y).toBeGreaterThanOrEqual(0);
        expect((screen?.y ?? 0) + (screen?.height ?? 0)).toBeLessThanOrEqual(size.height);
        expect(screen?.width).toBeGreaterThan(60);
      }).toPass();
      // A draft with nothing to save: a narrow bar holds Publish in the place of Save.
      const action =
        size.width < 1024
          ? page.locator('.topbar').getByRole('button', { name: 'Publish' })
          : save(page);
      await expect(action).toBeInViewport({ ratio: 1 });
      for (const name of ['Photos', 'Look', 'Credits', 'Details']) {
        await expect(tab(page, name)).toBeInViewport({ ratio: 1 });
      }
      await openPart(page, 'Details');
      await page.locator('#details').getByRole('link', { name: 'Delete this series' }).focus();
      await expect(page.locator('[data-preview] .screen')).toBeInViewport({ ratio: 0.9 });
      await expect(action).toBeInViewport({ ratio: 1 });
    });
  }
});

test.describe('on a touch screen', () => {
  test.use({ viewport: PHONE, hasTouch: true, isMobile: true });

  test('a tap marks a photo and Edit opens its page', async ({ page }) => {
    await seriesOf(page, 'Touched', THREE);
    const second = await centre(page.locator('#sheet [data-handle]').nth(1));

    await page.touchscreen.tap(second.x, second.y);
    expect(await ticked(page)).toEqual(['', 'Opens', '']);
    await expect(page).toHaveURL(/\/admin\/series\/\d+$/);

    page.once('dialog', (dialog) => void dialog.accept());
    const edit = await centre(page.locator('#sheet a.edit').first());
    await page.touchscreen.tap(edit.x, edit.y);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Photo 1 of 3');
  });
});

test.describe('cropped photos and little things', () => {
  test('keep the focus point of each photo in sight', async ({ page }) => {
    await seriesOf(page, 'Focused', ['#f4d9e8']);
    await page.locator('#sheet a.edit').click();
    await page.getByLabel('Across').fill('10');
    await page.getByRole('button', { name: 'Save photo' }).click();
    await expect(page.getByRole('status')).toHaveText('Saved');
    await page.getByRole('link', { name: 'All photos of Focused' }).click();

    await expect(page.locator('#sheet img')).toHaveCSS('object-position', '10% 50%');
    await openPart(page, 'Look');
    await expect(page.locator('[data-layout-picture="cover"] img')).toHaveCSS(
      'object-position',
      '10% 50%',
    );
  });

  test('draw one on paper with a vertical photo, as a landscape would fill it', async ({
    page,
  }) => {
    const id = await newSeries(page, 'Across first');
    await upload(page, id, await picture(900, 600, '#dddddd'));
    await upload(page, id, await picture(600, 900, '#dddddd'));
    await page.reload();
    await openPart(page, 'Look');

    await expect(page.locator('[data-layout-picture="single"] img')).toHaveAttribute(
      'src',
      (await page.locator('#sheet img').nth(1).getAttribute('src')) ?? '',
    );
  });

  test('say Undo changes, in two words', async ({ page }) => {
    await seriesWithPhoto(page, 'Words');

    await expect(undo(page)).toHaveText('Undo changes', { useInnerText: true });
  });

  test('hold two layouts across on the narrowest phone', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await seriesWithPhoto(page, 'Two across');
    await openPart(page, 'Look');
    const at = async (name: string) =>
      (await page.locator(`[data-layout-picture="${name}"]`).boundingBox())?.y;

    expect(await at('pair')).toBe(await at('cover'));
  });
});

test.describe('the bar with text twice as large', () => {
  for (const [width, height] of [
    [360, 640],
    [390, 844],
    [1024, 768],
    [1440, 900],
  ] as const) {
    for (const published of [true, false]) {
      const what = published ? 'published' : 'draft';

      test(`keeps each word whole and in sight: ${what} at ${width}`, async ({ page }) => {
        await seriesWithPhoto(page, `Large ${what} ${width}`);
        if (published) {
          await publishAndLoad(page);
          await expect(status(page)).toHaveText('Saved');
        }
        await page.setViewportSize({ width, height });
        await openPart(page, 'Details');
        await page.evaluate(() => {
          document.documentElement.style.fontSize = '32px';
        });
        await title(page).fill('Changed');
        // The script redraws the bar a moment after the typing.
        await expect(page.locator('[data-bar]')).toHaveAttribute('data-changed', '');
        await page.evaluate(() => {
          window.scrollTo(0, 0);
        });

        const controls = page.locator(
          '.topbar .back, .topbar [data-undo], .topbar [data-save], .topbar [data-publish], ' +
            '.topbar .standing, .topbar .state',
        );
        for (const control of await controls.all()) {
          if (!(await control.isVisible())) continue;
          const seen = await control.evaluate((element) => {
            const range = document.createRange();
            const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
            const lines: number[] = [];
            for (let text = walker.nextNode(); text; text = walker.nextNode()) {
              // What is there for a screen reader alone is a pixel wide.
              if ((text.parentElement?.getBoundingClientRect().width ?? 0) <= 1) continue;
              range.selectNodeContents(text);
              for (const box of range.getClientRects()) {
                const middle = (box.top + box.bottom) / 2;
                if (lines.every((line) => Math.abs(line - middle) > box.height / 2)) {
                  lines.push(middle);
                }
              }
            }
            const { top, left, right } = element.getBoundingClientRect();
            const clipped = element.scrollWidth > element.clientWidth + 1;
            return {
              name: element.textContent.trim(),
              lines: lines.length,
              top,
              left,
              right,
              clipped,
            };
          });
          expect(seen.lines, seen.name).toBeLessThanOrEqual(1);
          expect(seen.clipped, seen.name).toBe(false);
          expect(seen.top, seen.name).toBeGreaterThanOrEqual(0);
          expect(seen.left, seen.name).toBeGreaterThanOrEqual(0);
          expect(seen.right, seen.name).toBeLessThanOrEqual(width);
        }
        // What is below the bar is not under it.
        const bar = await page.locator('.topbar').boundingBox();
        const after = await page.locator('.panel').boundingBox();
        const preview = await page.locator('.preview, .home-preview').first().boundingBox();
        for (const box of [after, preview]) {
          if (box && box.height > 0) {
            expect(box.y).toBeGreaterThanOrEqual((bar?.y ?? 0) + (bar?.height ?? 0) - 1);
          }
        }
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
          ),
        ).toBeLessThanOrEqual(0);
      });
    }
  }
});

test.describe('the opening while it has not been chosen', () => {
  const file = async (name: string, backdrop: string, width = 600, height = 900) => ({
    name,
    mimeType: 'image/jpeg',
    buffer: await picture(width, height, backdrop),
  });
  /** Two verticals and a landscape, chosen in one go. */
  const three = async () => [
    await file('head.jpg', '#02080a'),
    await file('eyes.jpg', '#02080a'),
    await file('neck.jpg', '#02080a', 900, 600),
  ];
  const add = (page: Page, files: Awaited<ReturnType<typeof three>>) =>
    page.getByLabel(/^Add photos/).setInputFiles(files);
  const marks = async (page: Page) => (await ticked(page)).join();
  /** As stored: the place of each photo in the opening, none for one that was not chosen. */
  const stored = async (page: Page) => {
    const body = await (await page.request.get(page.url())).text();
    return [...body.matchAll(/data-home="(\d*)"/g)].map(([, place]) => place).join();
  };
  const inPreview = (page: Page) => inside(page).locator('.scene.current picture.for-wide');

  test('is what the layout taken picks: two marks, two photos, nothing stored', async ({
    page,
  }) => {
    const id = await newSeries(page, 'First three');
    // The first file arrives last of all: they still join in the order chosen.
    let held = false;
    await page.route(`**/admin/series/${id}/photos`, async (route) => {
      if (!held) {
        held = true;
        await new Promise((resume) => setTimeout(resume, 1500));
      }
      await route.continue();
    });

    await add(page, await three());

    await expect(page.locator('#sheet li')).toHaveCount(3);
    await expect.poll(() => marks(page)).toBe('Opens,Second,');
    await expect(inPreview(page)).toHaveCount(2);
    await openPart(page, 'Look');
    await expect(page.locator('#look [value="pair"]')).toBeChecked();
    await expect(page.locator('[data-layout-picture="pair"] img')).toHaveCount(2);
    await expect(status(page)).toHaveText('Saved');

    await publishAndLoad(page);
    await expect(status(page)).toHaveText('Saved');
    await openPart(page, 'Photos');
    expect(await marks(page)).toBe('Opens,Second,');
    expect(await stored(page)).toBe(',,');
    await page.goto('/');
    await expect(page.locator('.scene[data-scene="first-three"] picture.for-wide')).toHaveCount(2);
  });

  test('follows the layout tapped after the upload', async ({ page }) => {
    await newSeries(page, 'Tapped after');
    await add(page, await three());
    await expect.poll(() => marks(page)).toBe('Opens,Second,');

    await openPart(page, 'Look');
    await page.locator('#look [value="single"]').check();
    expect(await marks(page)).toBe('Opens,,');
    await expect(inPreview(page)).toHaveCount(1);
    await page.locator('#look [value="pair"]').check();
    expect(await marks(page)).toBe('Opens,Second,');
    // Back where it was, there is nothing to save.
    await expect(status(page)).toHaveText('Saved');
    expect(await stored(page)).toBe(',,');
  });

  test('is kept once chosen, whatever is added', async ({ page }) => {
    await newSeries(page, 'Chosen and added');
    const [first, second, third] = [
      await file('a.jpg', '#02080a'),
      await file('b.jpg', '#02080a'),
      await file('c.jpg', '#02080a', 900, 600),
    ];
    await add(page, [first, second]);
    await expect.poll(() => marks(page)).toBe('Opens,Second');
    // Let go of the first: the second opens alone.
    await page.locator('#sheet [data-handle]').first().click();
    await expect.poll(() => marks(page)).toBe(',Opens');

    await add(page, [third]);

    await expect(page.locator('#sheet li')).toHaveCount(3);
    await expect.poll(() => marks(page)).toBe(',Opens,');
    await saveAndLoad(page);
    await expect(status(page)).toHaveText('Saved');
    expect(await stored(page)).toBe(',0,');
  });

  test('takes a second photo added to a published pair that has one', async ({ page }) => {
    const id = await newSeries(page, 'Published with one');
    await upload(page, id, await picture(600, 900, '#02080a'));
    await page.reload();
    await openPart(page, 'Look');
    await page.locator('#look [value="pair"]').check();
    await publishAndLoad(page);
    await expect(status(page)).toHaveText('Saved');
    await openPart(page, 'Photos');

    await add(page, [await file('second.jpg', '#02080a')]);

    await expect.poll(() => marks(page)).toBe('Opens,Second');
    await expect(inPreview(page)).toHaveCount(2);
    await expect(status(page)).toHaveText('Saved');
    await openPart(page, 'Details');
    await title(page).fill('Renamed');
    await saveAndLoad(page);
    await expect(status(page)).toHaveText('Saved');
    expect(await stored(page)).toBe(',');
  });
});

test.describe('Publish on a phone', () => {
  test.use({ viewport: PHONE });
  const publish = (page: Page) => page.getByRole('button', { name: 'Publish', exact: true });

  test('stands in the bar while there is nothing to save, and only there', async ({ page }) => {
    await seriesWithPhoto(page, 'Found');
    await openPart(page, 'Details');
    await expect(publish(page)).toHaveCount(1);
    await expect(page.locator('.topbar').getByRole('button', { name: 'Publish' })).toBeVisible();
    await expect(save(page)).toBeHidden();
    await expect(undo(page)).toBeHidden();

    await title(page).fill('Changed');

    await expect(publish(page)).toHaveCount(0);
    await expect(save(page)).toBeVisible();
    await expect(undo(page)).toBeVisible();
    await saveAndLoad(page);
    await toNewPage(page, () => publish(page).click());
    await expect(status(page)).toHaveText('Saved');
    // Published: Save, quiet, is back in its place.
    await expect(publish(page)).toHaveCount(0);
    await expect(save(page)).toBeVisible();
    await expect(save(page)).toBeDisabled();
  });

  test('says why a series without photos is not published', async ({ page, problems }) => {
    await newSeries(page, 'Nothing to publish');

    await publish(page).click();

    await expect(page.getByRole('alert')).toContainText('Nothing was saved');
    await openPart(page, 'Photos');
    await expect(page.locator('#photos')).toContainText('at least one photo');
    // The browser reports the 422 itself.
    problems.splice(0);
  });
});
