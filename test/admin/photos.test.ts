import { changeSeries } from '../support/change-series';
import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createAdmin } from '../../src/admin/app';
import { photoRepository } from '../../src/data/photos';
import { seriesRepository } from '../../src/data/series';
import { flatPaper } from '../../src/domain/paper';
import { chosenIn, get, page, submit, textOf, valuesOf } from '../support/admin-client';
import { adminServices, ORIGIN, SIGNED } from '../support/admin';
import { colour, photo, series } from '../support/builders';
import { freshDatabase } from '../support/database';
import { save as saveEditor } from '../support/editor-form';
import { valueOf } from '../support/result';

const HOSTILE = '"><script>alert(1)</script>';
let id: number;
let first: number;
let second: number;

const add = async (key: string, overrides = {}) =>
  valueOf(await photoRepository(env.DB).add(id, photo(key, overrides)));
const photos = async () => (await seriesRepository(env.DB).findById(id))?.photos ?? [];
const keys = async () => (await photos()).map(({ storageKey }) => storageKey);
const editor = () => page(`/admin/series/${id}`);
const photoPage = (photoId: number) => page(`/admin/photos/${photoId}`);
/** The items of the contact sheet: where each leads, and what is written under its photo. */
const sheet = (body: string) =>
  [...body.matchAll(/<li data-item="\d+"[^>]*>([\s\S]*?)<\/li>/g)].map(([, inside = '']) => [
    /<a class="edit" href="([^"]+)"/.exec(inside)?.[1],
    textOf(/<span class="about">([\s\S]*?)<span class="moves">/.exec(inside)?.[1] ?? '').trim(),
    /data-opens-mark[^>]*>([^<]*)</.exec(inside)?.[1] ?? '',
  ]);
const linksOf = (body: string) =>
  Object.fromEntries(
    [...body.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([^<]*)<\/a>/g)].map(([, address, text]) => [
      (text ?? '').trim(),
      address,
    ]),
  );

beforeEach(async () => {
  await freshDatabase();
  id = valueOf(await seriesRepository(env.DB).create(series('Lilac', { published: true })));
  first = await add('one', { homePosition: 0 });
  second = await add('two');
});

const fields = {
  opening: '',
  alt_es: 'Retrato',
  alt_en: 'Portrait',
  focus_x: '20',
  focus_y: '30',
  title_es: '',
  title_en: '',
  direction: 'vertical',
  colour0: '#ffffff',
  position0: '',
  ink: '#14110f',
};

const save = (photoId: number, changes: Record<string, string> = {}) =>
  submit(`/admin/photos/${photoId}`, { ...fields, ...changes });
const stored = async (photoId: number) => (await photos()).find((one) => one.id === photoId);

describe('the contact sheet of the editor', () => {
  it('shows each photo small and in page order, leading to its page', async () => {
    const body = await editor();

    expect(sheet(body).map(([address]) => address)).toEqual([
      `/admin/photos/${first}`,
      `/admin/photos/${second}`,
    ]);
    expect(body.indexOf('/admin/files/two/480.webp')).toBeGreaterThan(
      body.indexOf('/admin/files/one/480.webp'),
    );
    expect(body).toContain(`data-upload="/admin/series/${id}/photos"`);
    // Its order is saved with the rest of the editor, so it names no address of its own.
    expect(body).toContain('data-reorder=""');
    // The fields of a photo are on its own page.
    expect(valuesOf(body, 'focus_x')).toEqual([]);
  });

  it('numbers them, and marks those that open the series or lack a description', async () => {
    await changeSeries(id, { layout: 'pair' });
    await add('three', { homePosition: 1, alt: { es: 'Retrato', en: '' } });

    expect(sheet(await editor()).map(([, ...said]) => said)).toEqual([
      ['Photo 1', 'Opens'],
      ['Photo 2', ''],
      ['Photo 3 No description', 'Second'],
    ]);
  });
});

describe('the page of a photo', () => {
  it('has its fields, large, from the files of the admin', async () => {
    const body = await photoPage(first);

    expect(textOf(body)).toContain('Photo 1 of 2');
    expect(body).toContain('/admin/files/one/');
    expect(body).toContain('data-smallest="/admin/files/one/480.webp"');
    expect(valuesOf(body, 'focus_x')).toEqual(['50']);
    expect(chosenIn(body, 'opening')).toEqual(['0']);
    expect(linksOf(body)['All photos of Lilac']).toBe(`/admin/series/${id}#photos`);
  });

  it('leads to the photos before and after it', async () => {
    const third = await add('three');
    const beside = async (photoId: number) => {
      const links = linksOf(await photoPage(photoId));
      return [links['Previous photo'], links['Next photo']];
    };

    expect(await beside(first)).toEqual([undefined, `/admin/photos/${second}`]);
    expect(await beside(second)).toEqual([`/admin/photos/${first}`, `/admin/photos/${third}`]);
    expect(await beside(third)).toEqual([`/admin/photos/${second}`, undefined]);
  });

  it('says what was saved', async () => {
    expect(textOf(await page(`/admin/photos/${first}?saved=photo`))).toContain('Saved');
    expect(textOf(await photoPage(first))).not.toContain('Saved');
  });

  it('is not there for a photo that does not exist', async () => {
    expect((await get('/admin/photos/99')).status).toBe(404);
  });
});

describe('saving a photo', () => {
  it('keeps what was typed', async () => {
    const response = await save(second, { alt_es: ' Retrato ', developed: 'on' });

    expect(response.status).toBe(303);
    expect(response.headers.get('Location')).toBe(`/admin/photos/${second}?saved=photo`);
    expect(await stored(second)).toMatchObject({
      alt: { es: 'Retrato', en: 'Portrait' },
      focus: { x: 20, y: 30 },
      startsDeveloped: true,
      title: null,
      paper: null,
      ink: null,
    });
  });

  it.each([
    ['alt_es', 500],
    ['alt_en', 500],
    ['title_es', 120],
    ['title_en', 120],
  ])('takes, as %s, %i characters and no more', async (field, most) => {
    const send = (length: number) =>
      save(second, { title_es: 'Cerca', title_en: 'Close', [field]: 'a'.repeat(length) });

    const refused = await send(most + 1);
    expect(textOf(await refused.text())).toContain(
      `At most ${most} characters. This has ${most + 1}.`,
    );
    expect((await send(most)).status).toBe(303);
  });

  it('takes a title and colours of its own, and gives them up', async () => {
    await save(first, {
      title_es: 'Cerca',
      title_en: 'Close',
      own_colours: 'on',
      colour0: '#000000',
      ink: '#eeeeee',
    });

    expect(await stored(first)).toMatchObject({
      title: { es: 'Cerca', en: 'Close' },
      paper: flatPaper(colour('#000000')),
      ink: '#eeeeee',
    });

    await save(first);

    expect(await stored(first)).toMatchObject({ title: null, paper: null, ink: null });
  });

  it('opens the series with it first, taking the place of another', async () => {
    await save(second, { opening: '0' });

    expect((await stored(second))?.homePosition).toBe(0);
    expect((await stored(first))?.homePosition).toBeNull();

    await save(first, { opening: '1' });
    await save(first, { opening: '0' });

    expect((await stored(second))?.homePosition).toBe(1);
  });

  it.each([
    [{ title_es: 'Cerca' }, 'both languages'],
    [{ focus_x: '101' }, 'from 0 to 100'],
    [{ opening: 'first' }, 'Choose one'],
    [{ own_colours: 'on', ink: 'red' }, 'like #a3125f'],
    [{ own_colours: 'on', colour0: 'url(x)' }, 'like #a3125f'],
  ])('is refused for %o, keeping what was typed', async (change, message) => {
    const response = await save(second, change);
    const body = await response.text();

    expect(response.status).toBe(422);
    expect(textOf(body)).toContain(message);
    expect(textOf(body)).toContain('Photo 2 of 2');
    expect(valuesOf(body, 'alt_es')).toEqual(['Retrato']);
    expect((await stored(second))?.alt.es).toBe('Retrato inventado');
  });

  it('escapes what was typed', async () => {
    await save(second, { alt_es: HOSTILE, title_es: HOSTILE, title_en: HOSTILE });

    expect(await photoPage(second)).not.toContain('<script>alert');
    expect(await editor()).not.toContain('<script>alert');
  });

  it('is not there for a photo that does not exist', async () => {
    for (const path of ['', '/move', '/delete']) {
      expect((await submit(`/admin/photos/99${path}`, fields)).status).toBe(404);
    }
  });
});

describe('the order of photos', () => {
  it('moves one earlier or later', async () => {
    const response = await submit(`/admin/photos/${second}/move`, { by: '-1' });

    expect(response.headers.get('Location')).toBe(`/admin/photos/${second}?saved=photo`);
    expect(await keys()).toEqual(['two', 'one']);

    await submit(`/admin/photos/${second}/move`, { by: '1' });
    expect(await keys()).toEqual(['one', 'two']);
  });

  it('takes the order of the sheet with the rest of the editor', async () => {
    expect((await saveEditor(id, { photo: [String(second), String(first)] })).status).toBe(303);

    expect(await keys()).toEqual(['two', 'one']);
  });

  it.each(['text/html', 'application/json'])(
    'is not taken from a page opened before, which is told so (%s)',
    async (accept) => {
      const admin = createAdmin(adminServices());
      const response = await admin.request(`${ORIGIN}/admin/series/${id}/order`, {
        method: 'POST',
        headers: {
          ...SIGNED,
          Accept: accept,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: `ids=${second}&ids=${first}`,
      });

      expect(response.status).toBe(409);
      expect(await response.json()).toHaveProperty('error');
      expect(await keys()).toEqual(['one', 'two']);
    },
  );
});

describe('deleting a photo', () => {
  beforeEach(async () => {
    await env.PHOTOS.put('masters/one.jpg', 'bytes');
    await env.PHOTOS.put('sizes/one/480.webp', 'bytes');
  });

  it('removes the photo and its files, and says so', async () => {
    const response = await submit(`/admin/photos/${first}/delete`);

    expect(response.headers.get('Location')).toBe(`/admin/series/${id}?saved=photos#photos`);
    expect(await keys()).toEqual(['two']);
    expect((await env.PHOTOS.list()).objects).toEqual([]);
  });

  it('removes the photo even when its files cannot be removed', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const services = adminServices();
    const admin = createAdmin({
      ...services,
      store: { ...services.store, delete: () => Promise.reject(new Error('R2 is down')) },
    });

    const response = await admin.request(`${ORIGIN}/admin/photos/${first}/delete`, {
      method: 'POST',
      headers: { ...SIGNED, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: '',
    });

    expect(response.status).toBe(303);
    expect(await keys()).toEqual(['two']);
    error.mockRestore();
  });

  it('says when the series stops being published for want of photos', async () => {
    await submit(`/admin/photos/${second}/delete`);
    const response = await submit(`/admin/photos/${first}/delete`);

    expect(response.headers.get('Location')).toBe(`/admin/series/${id}?saved=emptied#photos`);
    expect(textOf(await page(`/admin/series/${id}?saved=emptied`))).toContain('now a draft');
  });
});
