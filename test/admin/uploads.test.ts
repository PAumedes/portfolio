import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { createAdmin } from '../../src/admin/app';
import { photoRepository } from '../../src/data/photos';
import { seriesRepository } from '../../src/data/series';
import { adminServices, ORIGIN, SIGNED } from '../support/admin';
import { series } from '../support/builders';
import { freshDatabase } from '../support/database';
import { picture } from '../support/picture';
import { valueOf } from '../support/result';

const admin = createAdmin(adminServices());
let id: number;

beforeEach(async () => {
  await freshDatabase();
  id = valueOf(await seriesRepository(env.DB).create(series('Lilac')));
});

/** As a browser sends it: a body says its length. */
const post = (path: string, body?: string | Uint8Array, type = 'image/jpeg') =>
  admin.request(`${ORIGIN}${path}`, {
    method: 'POST',
    headers: {
      ...SIGNED,
      ...(body !== undefined && { 'Content-Type': type, 'Content-Length': String(body.length) }),
    },
    ...(body !== undefined && { body }),
  });

interface Uploaded {
  key: string;
  width: number;
  height: number;
  widths: number[];
  warnings: string[];
}

/** 900 pixels wide, so its sizes are 480, 800 and 900. */
async function upload(): Promise<Uploaded> {
  const response = await post(`/admin/series/${id}/photos`, await picture(900, 1200));
  expect(response.status).toBe(201);
  return response.json();
}

const size = (key: string, width: number) => post(`/admin/photos/${key}/sizes/${width}`);
const attach = (key: string, series = id) => post(`/admin/series/${series}/photos/${key}`);
const discard = (key: string) => post(`/admin/photos/${key}/discard`);
const photos = async () => (await seriesRepository(env.DB).findById(id))?.photos ?? [];
const files = async () => (await env.PHOTOS.list()).objects.map(({ key }) => key);
const error = async (response: Response) => (await response.json<{ error: string }>()).error;

describe('the steps of an upload', () => {
  it('receive the file, make each size, then add the photo', async () => {
    const uploaded = await upload();

    expect(uploaded).toMatchObject({ width: 900, height: 1200, widths: [480, 800, 900] });
    expect(uploaded.warnings).toEqual([]);
    for (const width of uploaded.widths) expect((await size(uploaded.key, width)).status).toBe(200);
    expect(await photos()).toEqual([]);

    const added = await attach(uploaded.key);

    expect(added.status).toBe(201);
    const [photo] = await photos();
    expect(await added.json()).toEqual({ id: photo?.id });
    expect(photo).toMatchObject({
      storageKey: uploaded.key,
      width: 900,
      height: 1200,
      alt: { es: '', en: '' },
    });
  });

  it('take no width or height from the browser', async () => {
    const { key, widths } = await upload();
    for (const width of widths) await size(key, width);

    await post(`/admin/series/${id}/photos/${key}`, '{"width":1,"height":1}', 'application/json');

    expect(await photos()).toMatchObject([{ width: 900, height: 1200 }]);
  });

  it('do not add a photo before every size exists', async () => {
    const { key } = await upload();
    await size(key, 480);

    const response = await attach(key);

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ missing: [800, 900] });
    expect(await photos()).toEqual([]);
  });

  it('can each be tried again', async () => {
    const { key, widths } = await upload();
    for (const width of [...widths, ...widths]) expect((await size(key, width)).status).toBe(200);
    const first = await (await attach(key)).json();

    const again = await attach(key);

    expect(again.status).toBe(200);
    expect(await again.json()).toEqual(first);
    expect(await photos()).toHaveLength(1);
  });

  it('do not give a photo to a second series', async () => {
    const other = valueOf(await seriesRepository(env.DB).create(series('Other')));
    const { key, widths } = await upload();
    for (const width of widths) await size(key, width);
    await attach(key);

    expect((await attach(key, other)).status).toBe(409);
  });

  it('can be given up, which removes the files', async () => {
    const { key } = await upload();
    await size(key, 480);

    expect((await discard(key)).status).toBe(200);
    expect(await files()).toEqual([]);
  });

  it('cannot discard a photo that a series has', async () => {
    const { key, widths } = await upload();
    for (const width of widths) await size(key, width);
    await attach(key);

    expect((await discard(key)).status).toBe(409);
    expect(await files()).toHaveLength(4);
  });
});

describe('what an upload refuses', () => {
  it('a series that does not exist, before storing anything', async () => {
    const response = await post('/admin/series/99/photos', await picture(900, 1200));

    expect(response.status).toBe(404);
    expect(await files()).toEqual([]);
    expect((await attach('nothing', 99)).status).toBe(404);
  });

  it('a file that is not a JPEG, saying why', async () => {
    const response = await post(`/admin/series/${id}/photos`, 'GIF89a');

    expect(response.status).toBe(422);
    expect(await error(response)).toContain('JPEG');
  });

  it('a body that is not said to be a JPEG', async () => {
    const response = await post(`/admin/series/${id}/photos`, await picture(9, 9), 'text/plain');

    expect(response.status).toBe(415);
    expect(await files()).toEqual([]);
  });

  it('a file above 20 MB', async () => {
    const response = await post(`/admin/series/${id}/photos`, new Uint8Array(20_000_001));

    expect(response.status).toBe(413);
    expect(await error(response)).toContain('20 MB');
  });

  it('a body that does not say its length', async () => {
    const response = await admin.request(`${ORIGIN}/admin/series/${id}/photos`, {
      method: 'POST',
      headers: { ...SIGNED, 'Content-Type': 'image/jpeg' },
      body: await picture(9, 9),
    });

    expect(response.status).toBe(411);
    expect(await files()).toEqual([]);
  });

  it.each([
    ['a width the photo does not have', 600],
    ['the width of another photo', 1200],
  ])('%s', async (_name, width) => {
    const { key } = await upload();

    expect((await size(key, width)).status).toBe(422);
  });

  it('a size or a photo of a key with no file, which is not there', async () => {
    expect((await size('nothing', 480)).status).toBe(404);
    expect((await attach('nothing')).status).toBe(404);
    expect(await photoRepository(env.DB).findByKey('nothing')).toBeNull();
  });
});
