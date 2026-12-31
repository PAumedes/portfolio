/** What the script of the admin adds: it makes the plain forms pleasant. */
import AxeBuilder from '@axe-core/playwright';
import type { Locator, Page } from '@playwright/test';

import { ADMIN } from './admin-server';
import {
  framesLoaded,
  newSeries,
  openPart,
  picture,
  seriesWithPhoto,
  toNewPage,
  upload,
} from './admin-pages';
import sharp from 'sharp';
import { expect, PHONE, test } from './fixtures';

test.use({ baseURL: ADMIN });

/** The questions a page asked before letting itself be left, each answered with no. */
function leaving(page: Page): string[] {
  const asked: string[] = [];
  page.on('dialog', (dialog) => {
    asked.push(dialog.type());
    void dialog.dismiss();
  });
  return asked;
}

/** The way out of the editor: its link back to the series. */
const leave = (page: Page) =>
  page.locator('.topbar').getByRole('link', { name: 'Series', exact: true }).click();
const listed = (page: Page) => page.getByRole('heading', { level: 1, name: 'Series' });
const saveAll = async (page: Page) => {
  await toNewPage(page, () => page.getByRole('button', { name: 'Save', exact: true }).click());
  await expect(page.locator('.topbar').getByRole('status')).toHaveText('Saved');
};
const chooseOwn = async (page: Page) => {
  await openPart(page, 'Look');
  await page.getByText('Choose my own colours').click();
};
const openAddress = (page: Page) => page.getByText('Address of the page').click();

test.describe('unsaved changes', () => {
  test.use({ viewport: PHONE });

  test('are asked about before leaving, and not after saving them', async ({ page }) => {
    await newSeries(page, 'Unsaved', 'Editorial');
    const asked = leaving(page);
    const address = page.locator('#details').getByLabel('Magazine');
    await openPart(page, 'Details');

    await address.fill('Invented Magazine');
    await leave(page);
    await expect.poll(() => asked).toEqual(['beforeunload']);
    await expect(address).toHaveValue('Invented Magazine');

    await saveAll(page);
    await leave(page);
    await expect(listed(page)).toBeVisible();
    expect(asked).toHaveLength(1);
  });

  test('are asked about on the way to the page of a photo too', async ({ page }) => {
    await seriesWithPhoto(page, 'To a photo');
    const asked = leaving(page);
    await openPart(page, 'Details');
    await page.locator('#details').getByLabel('Title', { exact: true }).fill('Typed');
    await openPart(page, 'Photos');

    await page.locator('#sheet a.edit').click();

    await expect.poll(() => asked).toEqual(['beforeunload']);
  });

  test('include what a refused save sent back', async ({ page, problems }) => {
    await newSeries(page, 'Refused and kept');
    await openPart(page, 'Details');
    await openAddress(page);
    await page.locator('#details').getByLabel('Address').fill('Not an address');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.locator('#details')).toContainText('small letters');
    // The browser reports the 422 itself.
    problems.splice(0);
    const asked = leaving(page);

    await leave(page);

    await expect.poll(() => asked).toEqual(['beforeunload']);
  });
});

/** The channels of a colour field, to compare colours that JPEG has shifted a little. */
async function channels(field: Locator): Promise<number[]> {
  const hex = await field.inputValue();
  return [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
}

async function expectColour(field: Locator, hex: string): Promise<void> {
  const wanted = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
  for (const [at, channel] of (await channels(field)).entries()) {
    expect(Math.abs(channel - (wanted[at] ?? 0))).toBeLessThanOrEqual(6);
  }
}

test.describe('the look', () => {
  test('says as the colours change whether the ink can be read', async ({ page }) => {
    await seriesWithPhoto(page, 'Live');
    const look = page.locator('#look');
    await chooseOwn(page);

    await look.getByLabel(/^Ink \(/).fill('#eeeeee');
    await expect(look.locator('[data-contrast]')).toContainText('Hard to read');
    await expect(look.locator('[data-ratio]')).toContainText(' to 1');

    await look.getByLabel('Colour 1', { exact: true }).fill('#101010');
    await expect(look.locator('[data-contrast]')).toBeHidden();
  });

  test('suggests colours from a photo, and saves none until told', async ({ page }) => {
    await seriesWithPhoto(page, 'Suggested');
    const look = page.locator('#look');
    const paper = look.getByLabel('Colour 1', { exact: true });
    await chooseOwn(page);

    await look.getByRole('button', { name: 'Suggest colours' }).click();
    await look.getByRole('button', { name: 'Use this paper' }).click();
    await expectColour(paper, '#f4d9e8');
    const ink = look.getByRole('button', { name: /^Use ink/ }).first();
    const name = (await ink.getAttribute('aria-label')) ?? '';
    await ink.click();
    await expect(look.getByLabel(/^Ink \(/)).toHaveValue(name.replace('Use ink ', ''));
    await expect(look.locator('[data-contrast]')).toBeHidden();
    await expect(look).not.toContainText('too busy');
    const stored = await (await page.request.get(page.url())).text();
    expect(stored).toContain('value="#ffffff"');

    await saveAll(page);
    await chooseOwn(page);
    await expectColour(paper, '#f4d9e8');
  });

  test('takes every colour of a graded paper into use', async ({ page }) => {
    const graded = Buffer.from(
      '<svg width="600" height="900"><linearGradient id="g" x2="0" y2="1">' +
        '<stop offset="0" stop-color="#e0e8f0"/><stop offset="1" stop-color="#506880"/>' +
        '</linearGradient><rect width="600" height="900" fill="url(#g)"/></svg>',
    );
    await seriesWithPhoto(page, 'Graded', await sharp(graded).jpeg().toBuffer());
    const look = page.locator('#look');
    await chooseOwn(page);

    await look.getByRole('button', { name: 'Suggest colours' }).click();
    await look.getByRole('button', { name: 'Use this paper' }).click();

    await expect(look.getByLabel('Use colour 2')).toBeChecked();
    await expect(look.getByLabel('Colour 2', { exact: true })).toBeVisible();
    await saveAll(page);
    await chooseOwn(page);
    await expect(look.getByLabel('Use colour 2')).toBeChecked();
  });
});

test.describe('a row added and left empty', () => {
  test.use({ viewport: PHONE });

  test('is nothing to lose', async ({ page }) => {
    await newSeries(page, 'Empty row');
    const asked = leaving(page);
    const credits = page.locator('#credits');
    await openPart(page, 'Credits');

    await credits.getByRole('button', { name: 'Add a person' }).click();
    await credits.getByRole('group', { name: 'Roles of person 2' }).getByLabel('Hair').check();
    await leave(page);

    await expect(listed(page)).toBeVisible();
    expect(asked).toEqual([]);
  });

  test('is, once it has a name', async ({ page }) => {
    await newSeries(page, 'Named row');
    const asked = leaving(page);
    const credits = page.locator('#credits');
    await openPart(page, 'Credits');

    await credits.getByRole('button', { name: 'Add a person' }).click();
    await credits.getByRole('combobox', { name: 'Name of person 2' }).fill('Ada Typed');
    await leave(page);

    await expect.poll(() => asked).toEqual(['beforeunload']);
  });
});

const CHOSEN = 'The look of this series was chosen meanwhile, so it was not changed.';

/** The look saved by hand in another tab. */
async function chooseElsewhere(page: Page, id: string): Promise<void> {
  const tab = await page.context().newPage();
  await tab.goto(`/admin/series/${id}`);
  const look = tab.locator('#look');
  await openPart(tab, 'Look');
  await look.locator('[value="framed"]').check();
  await chooseOwn(tab);
  await look.getByLabel('Colour 1', { exact: true }).fill('#fde9fb');
  await look.getByLabel('Feather').evaluate((field: HTMLInputElement) => (field.value = '3'));
  await saveAll(tab);
  await tab.close();
}

test.describe('uploading', () => {
  test.use({ viewport: PHONE });

  const jpeg = async (name: string, width = 600, height = 900) => ({
    name,
    mimeType: 'image/jpeg',
    buffer: await picture(width, height, '#f4d9e8'),
  });
  const chooser = (page: Page) => page.getByLabel('Add photos');
  const queued = (page: Page, name: string) => page.locator('.queue li').filter({ hasText: name });
  const onSheet = (page: Page) => page.locator('#sheet li');
  const widths = (page: Page) =>
    page.locator('#sheet img').evaluateAll((all) => all.map((one) => one.getAttribute('width')));

  test('adds many files, shows them without a reload and keeps what was typed', async ({
    page,
  }) => {
    await newSeries(page, 'Uploaded', 'Editorial');
    const publication = page.locator('#details').getByLabel('Magazine');
    await openPart(page, 'Details');
    await publication.fill('Typed before');
    await openPart(page, 'Photos');
    // The first is held back, to show that they join in the order chosen.
    await page.route('**/sizes/*', async (route) => {
      if (route.request().url().includes('/sizes/480'))
        await new Promise((resolve) => setTimeout(resolve, 500));
      await route.continue();
    });

    await chooser(page).setInputFiles([
      await jpeg('first.jpg', 900, 1350),
      await jpeg('second.jpg', 300, 450),
      await jpeg('third.jpg', 450, 300),
    ]);

    await expect(page.getByText('3 photos added')).toBeVisible();
    await expect(page.locator('.queue li')).toHaveCount(0);
    await expect(onSheet(page)).toHaveCount(3);
    expect(await widths(page)).toEqual(['900', '300', '450']);
    await expect(publication).toHaveValue('Typed before');
    await expect(page.locator('[data-refresh="warnings"]')).not.toContainText(
      'There are no photos yet',
    );
    await chooseOwn(page);
    await expect(
      page.locator('#look').getByRole('button', { name: 'Suggest colours' }),
    ).toBeVisible();
    // Saved by the upload itself, not by leaving.
    const asked = leaving(page);
    await openPart(page, 'Details');
    await publication.fill('');
    await leave(page);
    await expect(listed(page)).toBeVisible();
    expect(asked).toEqual([]);
  });

  test('folds what was added into one line, and keeps what failed with its reason', async ({
    page,
    problems,
  }) => {
    await newSeries(page, 'Folded');
    await chooser(page).setInputFiles([
      await jpeg('good.jpg'),
      { name: 'drawing.png', mimeType: 'image/png', buffer: Buffer.from('png') },
      await jpeg('fine.jpg'),
    ]);

    await expect(page.locator('.upload')).toContainText('2 photos added');
    await expect(page.locator('.queue li')).toHaveCount(1);
    await expect(queued(page, 'drawing.png')).toContainText('Only JPEG');

    // A later one is counted by itself.
    await chooser(page).setInputFiles(await jpeg('later.jpg'));
    await expect(page.locator('.upload')).toContainText('1 photo added');
    await expect(page.locator('.queue li')).toHaveCount(1);
    const [line, sheet] = [
      await page.locator('.upload [role="status"]').boundingBox(),
      await page.locator('.upload .drop').boundingBox(),
    ];
    expect((line?.y ?? 0) - ((sheet?.y ?? 0) + (sheet?.height ?? 0))).toBeGreaterThanOrEqual(8);
    problems.splice(0);
  });

  test('says each step, and asks before leaving in the middle', async ({ page }) => {
    await newSeries(page, 'Steps');
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route('**/sizes/800', async (route) => {
      await held;
      await route.continue();
    });
    const asked = leaving(page);

    await chooser(page).setInputFiles(await jpeg('slow.jpg', 900, 1350));
    await expect(queued(page, 'slow.jpg')).toContainText('Making sizes 2 of 3');
    await leave(page);
    await expect.poll(() => asked).toEqual(['beforeunload']);

    release();
    await expect(page.locator('.upload')).toContainText('1 photo added');
  });

  test('says why a file failed, and tries it again from there', async ({ page, problems }) => {
    await newSeries(page, 'Again');
    await page.route(
      '**/sizes/480',
      (route) => route.fulfill({ status: 422, json: { error: 'Invented failure' } }),
      { times: 1 },
    );

    await chooser(page).setInputFiles(await jpeg('again.jpg'));
    await expect(queued(page, 'again.jpg')).toContainText('Invented failure');
    await page.getByRole('button', { name: 'Retry again.jpg' }).click();

    await expect(page.locator('.upload')).toContainText('1 photo added');
    await expect(onSheet(page)).toHaveCount(1);
    // The browser reports the 422 itself.
    problems.splice(0);
  });

  test('says when the server failed, and when there is no connection', async ({
    page,
    problems,
  }) => {
    await newSeries(page, 'Failures');
    await page.route('**/photos', (route) => route.fulfill({ status: 503, body: 'Error 1102' }), {
      times: 1,
    });
    await chooser(page).setInputFiles(await jpeg('server.jpg'));
    await expect(queued(page, 'server.jpg')).toContainText('The server failed');

    await page.route('**/photos', (route) => route.abort('internetdisconnected'), { times: 1 });
    await chooser(page).setInputFiles(await jpeg('offline.jpg'));
    await expect(queued(page, 'offline.jpg')).toContainText('No connection');
    problems.splice(0);
  });

  test('does not take away a photo that was added, though the answer got lost', async ({
    page,
    problems,
  }) => {
    await newSeries(page, 'Lost answer');
    // The photo is added, and the answer never arrives.
    await page.route('**/photos/*', async (route) => {
      await route.fetch();
      await route.abort('connectionreset');
    });
    await chooser(page).setInputFiles(await jpeg('lost.jpg'));
    await expect(queued(page, 'lost.jpg')).toContainText('No connection');

    await page.getByRole('button', { name: 'Remove lost.jpg' }).click();

    await expect(queued(page, 'lost.jpg')).toContainText('had been added after all');
    await expect(onSheet(page)).toHaveCount(1);
    problems.splice(0);
  });

  test('says to sign in again when Access stops answering', async ({ page, problems }) => {
    await newSeries(page, 'Signed out');
    await page.route('**/photos', (route) => route.fulfill({ status: 403, body: 'Forbidden' }));

    await chooser(page).setInputFiles(await jpeg('late.jpg'));

    await expect(queued(page, 'late.jpg')).toContainText('sign-in may have ended');
    problems.splice(0);
  });

  test('discards a file that is given up', async ({ page, problems }) => {
    await newSeries(page, 'Given up');
    await page.route('**/sizes/480', (route) =>
      route.fulfill({ status: 422, json: { error: 'Invented failure' } }),
    );
    await chooser(page).setInputFiles(await jpeg('given-up.jpg'));
    await expect(queued(page, 'given-up.jpg')).toContainText('Invented failure');

    const discarded = page.waitForResponse(/\/discard$/);
    await page.getByRole('button', { name: 'Remove given-up.jpg' }).click();

    expect((await discarded).status()).toBe(200);
    await expect(queued(page, 'given-up.jpg')).toHaveCount(0);
    problems.splice(0);
  });

  test('refuses before sending what is not a JPEG or too large, with what to do', async ({
    page,
  }) => {
    await newSeries(page, 'Refused files');
    const sent: string[] = [];
    page.on('request', (request) => {
      if (request.method() === 'POST') sent.push(request.url());
    });

    await chooser(page).setInputFiles([
      { name: 'drawing.png', mimeType: 'image/png', buffer: Buffer.from('png') },
      { name: 'phone.heic', mimeType: 'image/heic', buffer: Buffer.from('heic') },
      { name: 'huge.jpg', mimeType: 'image/jpeg', buffer: Buffer.alloc(20_000_001) },
    ]);

    await expect(queued(page, 'drawing.png')).toContainText('Only JPEG');
    await expect(queued(page, 'phone.heic')).toContainText('HEIC');
    await expect(queued(page, 'huge.jpg')).toContainText('above 20 MB');
    expect(sent).toEqual([]);
  });

  test('keeps the focus in the queue when a row is taken out of it', async ({ page }) => {
    await newSeries(page, 'Focus kept');
    await chooser(page).setInputFiles(
      ['one', 'two', 'three'].map((name) => ({
        name: `${name}.png`,
        mimeType: 'image/png',
        buffer: Buffer.from('png'),
      })),
    );
    const remove = (name: string) => page.getByRole('button', { name: `Remove ${name}.png` });

    await remove('two').click();
    await expect(remove('three')).toBeFocused();
    await remove('three').click();
    await expect(remove('one')).toBeFocused();
    await remove('one').click();
    await expect(chooser(page)).toBeFocused();
  });

  test('fits the narrowest phone with large text and long names, and passes axe', async ({
    page,
    problems,
  }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await seriesWithPhoto(page, 'Narrow');
    const long = `${'A_very_long_name_of_a_file_from_a_camera'.repeat(3)}.jpg`;
    await page.route('**/sizes/480', (route) =>
      route.fulfill({ status: 422, json: { error: 'Invented failure' } }),
    );
    await chooser(page).setInputFiles([
      await jpeg(long),
      { name: `${long}.png`, mimeType: 'image/png', buffer: Buffer.from('png') },
    ]);
    await expect(queued(page, 'Invented failure')).toBeVisible();
    const look = page.locator('#look');
    await chooseOwn(page);
    await look.getByRole('button', { name: 'Suggest colours' }).click();
    await expect(look.getByRole('button', { name: 'Use this paper' })).toBeVisible();

    await framesLoaded(page);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map(({ id, nodes }) => `${id}: ${nodes[0]?.target.join(' ')}`)).toEqual([]);

    await page.evaluate(() => {
      document.documentElement.style.fontSize = '200%';
    });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    problems.splice(0);
  });

  test('takes files dropped on it', async ({ page }) => {
    await newSeries(page, 'Dropped');
    const bytes = [...(await picture(300, 450, '#dddddd'))];
    const data = await page.evaluateHandle((content) => {
      const transfer = new DataTransfer();
      const file = new File([new Uint8Array(content)], 'dropped.jpg', { type: 'image/jpeg' });
      transfer.items.add(file);
      return transfer;
    }, bytes);

    await page.locator('.drop').dispatchEvent('drop', { dataTransfer: data });

    await expect(page.locator('.upload')).toContainText('1 photo added');
    await expect(onSheet(page)).toHaveCount(1);
  });
});

test.describe('the focus point', () => {
  const open = async (page: Page, title: string) => {
    await seriesWithPhoto(page, title);
    await page.locator('#sheet a.edit').first().click();
    await expect(page.locator('.picker img')).toBeVisible();
    // Shown before the script that takes the taps has run.
    await page.waitForLoadState();
  };
  const place = async (page: Page, across: number, down: number) => {
    const box = await page.locator('.picker img').boundingBox();
    if (!box) throw new Error('No photo');
    return { x: box.x + (box.width * across) / 100, y: box.y + (box.height * down) / 100 };
  };
  const expectFocus = async (page: Page, x: number, y: number) => {
    for (const [name, value] of [
      ['Across', x],
      ['Down', y],
    ] as const) {
      const field = Number(await page.getByLabel(name).inputValue());
      expect(Math.abs(field - value), name).toBeLessThanOrEqual(1);
    }
  };

  for (const [device, viewport] of [
    ['a phone', PHONE],
    ['a desktop', { width: 1440, height: 900 }],
  ] as const) {
    test(`is set by tapping and dragging on ${device}, and shown cropped`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await open(page, `Focus on ${device}`);

      const tapped = await place(page, 25, 75);
      await page.mouse.click(tapped.x, tapped.y);
      await expectFocus(page, 25, 75);
      for (const name of ['On a phone', 'As a tile']) {
        const preview = page.getByRole('figure', { name }).locator('img');
        await expect(preview).toHaveCSS('object-position', /^2[456]% 7[456]%$/);
      }

      const from = await place(page, 25, 75);
      const to = await place(page, 60, 40);
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      await page.mouse.move(to.x, to.y, { steps: 5 });
      await page.mouse.up();
      await expectFocus(page, 60, 40);

      await page.getByRole('button', { name: 'Save photo' }).click();
      await expect(page.getByRole('status').first()).toHaveText('Saved');
      await expectFocus(page, 60, 40);
    });
  }

  test('follows the range inputs, and lets a finger scroll over the photo', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await open(page, 'Focus by keys');

    await page.getByLabel('Across').focus();
    await page.keyboard.press('End');

    await expect(page.getByRole('figure', { name: 'As a tile' }).locator('img')).toHaveCSS(
      'object-position',
      '100% 50%',
    );
    // Only the mark itself keeps a finger from scrolling.
    await expect(page.locator('.picker img')).toHaveCSS('touch-action', 'auto');
    await expect(page.locator('.picker .mark-point')).toHaveCSS('touch-action', 'none');
    const mark = await page.locator('.picker .mark-point').boundingBox();
    expect(mark?.width).toBeGreaterThanOrEqual(44);
  });
});

test.describe('the magazine', () => {
  const field = (page: Page) => page.locator('#details').getByLabel('Magazine');
  const choose = async (page: Page, category: string) => {
    await openPart(page, 'Details');
    await page.locator('#details').getByRole('radio', { name: category }).check();
  };

  test('is asked for on an editorial alone, and keeps what it had', async ({ page }) => {
    await newSeries(page, 'Magazine asked');
    await expect(field(page)).toBeHidden();

    await choose(page, 'Editorial');
    await field(page).fill('Invented Magazine');
    await choose(page, 'Beauty');
    await expect(field(page)).toBeHidden();
    await saveAll(page);

    await expect(field(page)).toBeHidden();
    await choose(page, 'Editorial');
    await expect(field(page)).toHaveValue('Invented Magazine');
  });

  test.describe('without JavaScript', () => {
    test.use({ javaScriptEnabled: false });

    test('is always there, saying what it is for', async ({ page }) => {
      await newSeries(page, 'Magazine unscripted');

      await expect(field(page)).toBeVisible();
      await expect(field(page)).toHaveAccessibleDescription(/Only if a magazine published it/);
    });
  });
});

test.describe('credits', () => {
  test('take another person without being saved first', async ({ page }) => {
    await newSeries(page, 'People added');
    const credits = page.locator('#credits');
    await openPart(page, 'Credits');
    await credits.getByRole('combobox', { name: 'Name of person 1' }).fill('Ada Added');
    const address = page.url();
    await credits.getByRole('group', { name: 'Roles of person 1' }).getByLabel('Model').check();

    await credits.getByRole('button', { name: 'Add a person' }).click();
    const second = credits.getByRole('combobox', { name: 'Name of person 2' });
    await expect(second).toBeFocused();
    await second.fill('Bo Added');
    const roles = (person: number) =>
      credits.getByRole('group', { name: `Roles of person ${person}` });
    // A row added has nothing ticked, whatever the one it was copied from has.
    await expect(roles(2).getByRole('checkbox', { checked: true })).toHaveCount(0);
    await roles(2).getByLabel('Makeup').check();
    await roles(2).getByLabel('Hair').check();
    await credits.getByRole('button', { name: 'Add a person' }).click();
    await credits.getByRole('button', { name: 'Remove: person 3' }).click();
    await expect(credits.locator('[data-row]')).toHaveCount(2);
    expect(page.url()).toBe(address);

    await saveAll(page);
    await expect(credits.locator('[data-row]')).toHaveCount(3);
    await expect(credits.locator('[name="name"]').nth(0)).toHaveValue('Ada Added');
    await expect(credits.locator('[name="name"]').nth(1)).toHaveValue('Bo Added');
    for (const [role, ticked] of [
      ['Makeup', true],
      ['Hair', true],
      ['Model', false],
    ] as const) {
      await expect(
        credits.getByRole('group', { name: 'Roles of person 2' }).getByLabel(role),
      ).toBeChecked({ checked: ticked });
    }
  });
});

test.describe('creating a series', () => {
  test.use({ viewport: PHONE });

  test('takes one tap, and can be tried again after coming back', async ({ page }) => {
    await page.goto('/admin/series/new');
    await page.getByLabel('Title in Spanish').fill('Twice tapped');
    await page.getByLabel('Title in English').fill('Twice tapped');
    const create = page.getByRole('button', { name: 'Create the series' });
    // Kept on the page, to see it as it is while the form is on its way.
    const sent = await page.evaluateHandle(() => {
      const submits = { count: 0 };
      window.addEventListener('submit', (event) => {
        event.preventDefault();
        submits.count++;
      });
      return submits;
    });

    await create.click();
    await expect(create).toBeDisabled();
    await create.click({ force: true });
    expect(await sent.evaluate(({ count }) => count)).toBe(1);

    // As a browser shows it again from its memory, after the back button.
    await page.evaluate(() => {
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    });
    await expect(create).toBeEnabled();
  });

  test('still works, and leaves a button that does after going back', async ({ page }) => {
    await newSeries(page, 'Once');

    await page.goBack();

    await expect(page.getByRole('button', { name: 'Create the series' })).toBeEnabled();
  });
});

test.describe('a series that gets its first photos', () => {
  const TAKEN = 'Colours taken from your photo. Change them if you like.';
  const upright = async (name: string) => ({
    name,
    mimeType: 'image/jpeg',
    buffer: await picture(600, 900, '#02080a'),
  });
  const note = (page: Page) => page.locator('#look [data-own-look-said]');

  test('takes its look from them, and keeps it', async ({ page }) => {
    await newSeries(page, 'Own look');
    const asked = leaving(page);

    await page.getByLabel(/^Add photos/).setInputFiles([await upright('a'), await upright('b')]);

    await expect(note(page)).toHaveText(TAKEN);
    const look = page.locator('#look');
    await expect(look.locator('[value="pair"]')).toBeChecked();
    await expect(look.locator('[name="colour0"]')).toHaveValue(/^#0[0-9a-f]0[0-9a-f]0[0-9a-f]$/);
    await expect(look.locator('[name="ink"]')).not.toHaveValue('#14110f');
    // It is saved: nothing is lost by leaving, and it is there on coming back.
    await page.reload();
    expect(asked).toEqual([]);
    await expect(look.locator('[value="pair"]')).toBeChecked();
    await expect(look.locator('[name="colour0"]')).not.toHaveValue('#ffffff');
    await expect(note(page)).toBeEmpty();
  });

  test('leaves alone a look that is being chosen by hand', async ({ page }) => {
    await newSeries(page, 'Chosen by hand');
    await openPart(page, 'Look');
    await page.locator('#look [value="framed"]').check();

    await page.getByLabel(/^Add photos/).setInputFiles([await upright('a')]);

    await expect(page.locator('#upload, .upload')).toContainText('1 photo added');
    await expect(page.locator('#sheet li')).toHaveCount(1);
    await expect(note(page)).toBeEmpty();
    await expect(page.locator('#look [value="framed"]')).toBeChecked();
    await expect(page.locator('#look [name="colour0"]')).toHaveValue('#ffffff');
  });

  /** Holds the automatic look on its way until `release`. */
  async function holdLook(page: Page) {
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const asked: string[] = [];
    await page.route('**/look/auto', async (route) => {
      asked.push(route.request().url());
      await held;
      await route.continue();
    });
    return {
      asked,
      release: () => {
        release();
      },
    };
  }

  test('fills what was not touched while its look was on the way', async ({ page }) => {
    await newSeries(page, 'Chosen meanwhile');
    const look = page.locator('#look');
    const automatic = await holdLook(page);
    await page.getByLabel(/^Add photos/).setInputFiles([await upright('a'), await upright('b')]);
    await expect.poll(() => automatic.asked.length).toBe(1);

    await chooseOwn(page);
    await look.getByLabel(/^Ink \(/).fill('#ffd0e0');
    automatic.release();

    await expect(note(page)).toHaveText(TAKEN);
    await expect(look.locator('[name="ink"]')).toHaveValue('#ffd0e0');
    await expect(look.locator('[name="colour0"]')).not.toHaveValue('#ffffff');
    await expect(look.locator('[value="pair"]')).toBeChecked();
    await saveAll(page);
    await expect(look.locator('[name="colour0"]')).not.toHaveValue('#ffffff');
    await expect(look.locator('[name="ink"]')).toHaveValue('#ffd0e0');
  });

  test('takes it once, when the last upload of the first batch is in', async ({ page }) => {
    await newSeries(page, 'Once a batch');
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    // The second, wider than the first, waits for a size that the first does not have.
    await page.route('**/sizes/800', async (route) => {
      await held;
      await route.continue();
    });
    const asked: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('/look/')) asked.push(request.url());
    });

    await page
      .getByLabel(/^Add photos/)
      .setInputFiles([
        await upright('a'),
        { name: 'b', mimeType: 'image/jpeg', buffer: await picture(900, 1350, '#02080a') },
      ]);
    await expect(page.locator('#sheet li')).toHaveCount(1);
    expect(asked).toEqual([]);
    release();

    await expect(note(page)).toHaveText(TAKEN);
    await page.getByLabel(/^Add photos/).setInputFiles([await upright('c')]);
    await expect(page.locator('#sheet li')).toHaveCount(3);
    await expect(page.locator('.upload')).toContainText('1 photo added');
    expect(asked).toHaveLength(1);
  });

  test('shows the look chosen in another tab meanwhile, and keeps it', async ({
    page,
    problems,
  }) => {
    const id = await newSeries(page, 'Two tabs');
    const look = page.locator('#look');
    const automatic = await holdLook(page);
    await page.getByLabel(/^Add photos/).setInputFiles([await upright('a')]);
    await expect.poll(() => automatic.asked.length).toBe(1);

    await chooseElsewhere(page, id);
    automatic.release();

    await expect(note(page)).toHaveText(CHOSEN);
    await expect(look.locator('[name="colour0"]')).toHaveValue('#fde9fb');
    await expect(look.locator('[value="framed"]')).toBeChecked();
    await expect(look.locator('[name="feather"]')).toHaveValue('3');
    // The browser reports the 409 itself.
    problems.splice(0);
  });

  test('holds the look it was shown: one changed in another tab is not written over', async ({
    page,
    problems,
  }) => {
    const id = await newSeries(page, 'Held to');
    // A light photo, so that the ink it gives reads on the paper chosen after it: the series
    // stays in the list, which other tests check for contrast.
    const light = { ...(await upright('a')), buffer: await picture(600, 900, '#f4d9e8') };
    await page.getByLabel(/^Add photos/).setInputFiles([light]);
    await expect(note(page)).toHaveText(TAKEN);
    await chooseElsewhere(page, id);

    await openPart(page, 'Details');
    await page.locator('#details').getByLabel('Title', { exact: true }).fill('Another name');
    await page.getByRole('button', { name: 'Save', exact: true }).click();

    await expect(page.getByRole('alert')).toContainText('changed somewhere else');
    // The browser reports the 409 itself.
    problems.splice(0);
  });

  test('asks nothing of a series that had photos', async ({ page }) => {
    await seriesWithPhoto(page, 'Had photos');
    const asked: string[] = [];
    page.on('request', (request) => asked.push(request.url()));

    await page.getByLabel(/^Add photos/).setInputFiles([await upright('b')]);

    await expect(page.locator('#sheet li')).toHaveCount(2);
    await expect(page.locator('.upload')).toContainText('1 photo added');
    expect(asked.filter((url) => url.includes('/look/'))).toEqual([]);
  });

  test('keeps the photos when its look cannot be saved', async ({ page, problems }) => {
    await newSeries(page, 'Look failed');
    await page.route('**/look/auto', (route) => route.abort());

    await page.getByLabel(/^Add photos/).setInputFiles([await upright('a')]);

    await expect(note(page)).toContainText('nothing was changed');
    await expect(page.locator('#sheet li')).toHaveCount(1);
    await expect(page.locator('#look [name="colour0"]')).toHaveValue('#ffffff');
    await chooseOwn(page);
    await expect(
      page.locator('#look').getByRole('button', { name: 'Suggest colours' }),
    ).toBeVisible();
    // The browser reports the aborted request itself.
    problems.splice(0);
  });
});

test.describe('the home page inside the editor', () => {
  for (const [device, viewport, width, height] of [
    ['a laptop', { width: 1440, height: 900 }, 1440, 900],
    ['a small laptop', { width: 1280, height: 680 }, 1440, 900],
    ['a tablet', { width: 820, height: 1180 }, 390, 844],
    ['a phone', PHONE, 390, 844],
  ] as const) {
    test(`is shaped for ${device}, scaled to fit, and out of the way`, async ({ page }) => {
      await page.setViewportSize(viewport);
      // WebKit reports these as errors of the page; Chromium only tells who listens.
      await page.addInitScript(() => {
        window.addEventListener('error', (event) => {
          console.error(event.message);
        });
      });
      await seriesWithPhoto(page, `Framed for ${device}`);
      const frame = page.locator('[data-preview] iframe:not(.coming)');

      await frame.scrollIntoViewIfNeeded();
      const inside = page.frameLocator('[data-preview] iframe:not(.coming)');
      await expect(inside.locator('.scene.current')).toBeVisible();
      await expect(inside.locator('.scene.current h2')).toHaveText(`Framed for ${device}`);
      // Tried again if a newer preview takes the frame's place meanwhile.
      await expect(async () => {
        const size = await inside.locator('html').evaluate(() => [innerWidth, innerHeight]);
        expect(size).toEqual([width, height]);
      }).toPass();

      // All of it shows, within its column, and no wider than the page.
      const [shown, box, column] = await Promise.all([
        frame.boundingBox(),
        page.locator('[data-preview] .screen').boundingBox(),
        page.locator('[data-preview-stage]').boundingBox(),
      ]);
      expect(shown?.width).toBeCloseTo(box?.width ?? 0, -1);
      expect(shown?.height).toBeCloseTo(box?.height ?? 0, -1);
      expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(
        (column?.x ?? 0) + (column?.width ?? 0) + 1,
      );
      expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(
        (column?.y ?? 0) + (column?.height ?? 0) + 1,
      );
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        viewport.width,
      );

      // The keyboard goes past it: from what is before the frame straight to what is after.
      const last = viewport.width < 1024 ? 'Series page' : 'Phone';
      await page.locator('[data-preview-switches]').getByRole('button', { name: last }).focus();
      await page.keyboard.press('Tab');
      await expect(page.getByRole('link', { name: 'Change the order' })).toBeFocused();
    });
  }
});

test.describe('a series still on white', () => {
  const warning = (page: Page) => page.locator('.warnings a', { hasText: 'still white' });
  const pairs = (page: Page) => page.locator('[data-pairs] button');
  const paper = (page: Page) => page.locator('#look [name="colour0"]');
  const white = async (page: Page, title: string) => {
    const id = await seriesWithPhoto(page, title, await picture(600, 900, '#02080a'));
    await openPart(page, 'Look');
    return id;
  };

  test('takes the colours of its photo by a pair, and saves them with Save', async ({ page }) => {
    await white(page, 'Still white');
    await page.locator('#look [value="framed"]').check();

    await pairs(page).nth(1).click();

    await expect(paper(page)).not.toHaveValue('#ffffff');
    const stored = await (await page.request.get(page.url())).text();
    expect(stored).toContain('value="#ffffff"');
    // The layout chosen stays, and is saved with them.
    await saveAll(page);
    await expect(page.locator('#look [value="framed"]')).toBeChecked();
    await expect(paper(page)).not.toHaveValue('#ffffff');
    await expect(warning(page)).toHaveCount(0);
  });

  test('does not write over a look chosen in another tab', async ({ page, problems }) => {
    const id = await white(page, 'Chosen in a tab');
    await pairs(page).nth(1).click();
    await chooseElsewhere(page, id);

    await page.getByRole('button', { name: 'Save', exact: true }).click();

    await expect(page.getByRole('alert')).toContainText('changed somewhere else');
    // The browser reports the 409 itself.
    problems.splice(0);
  });

  test('keeps what it has alone on offer when its photo cannot be read', async ({
    page,
    problems,
  }) => {
    await page.route('**/admin/files/**', (route) => route.abort());
    await white(page, 'White and unread');

    await expect(pairs(page)).toHaveCount(1);
    await expect(pairs(page)).toHaveAttribute('aria-pressed', 'true');
    // The browser reports the aborted requests itself.
    problems.splice(0);
  });

  test.describe('without JavaScript', () => {
    test.use({ javaScriptEnabled: false });

    test('leads to Look, with no button that could not work', async ({ page }) => {
      const id = await newSeries(page, 'White without script');
      await upload(page, id, await picture(600, 900, '#f4d9e8'));
      await page.reload();

      await page.getByText(/things to look at/).click();
      await expect(warning(page)).toBeVisible();
      await expect(warning(page)).toHaveAttribute('href', '#look');
      await expect(page.locator('[data-pairs] button')).toHaveCount(0);
    });
  });
});
