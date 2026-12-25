import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { peopleRepository } from '../../src/data/people';
import { seriesRepository } from '../../src/data/series';
import { get, page, submit, textOf, valuesOf } from '../support/admin-client';
import { person, series } from '../support/builders';
import { freshDatabase } from '../support/database';
import { valueOf } from '../support/result';

const people = () => peopleRepository(env.DB);
let ada: number;
let bo: number;

beforeEach(async () => {
  await freshDatabase();
  ada = valueOf(await people().create(person('Ada Invented')));
  bo = valueOf(await people().create(person('Bo Invented', 'https://example.com/bo')));
  const id = valueOf(await seriesRepository(env.DB).create(series('Lilac')));
  valueOf(await seriesRepository(env.DB).setCredits(id, [{ personId: ada, role: 'model' }]));
});

const fields = { name: 'Bo Renamed', slug: 'bo-renamed', url: 'https://example.com/new' };
const save = (changes: Record<string, string> = {}) =>
  submit(`/admin/people/${bo}`, { ...fields, ...changes });

describe('people', () => {
  it('are listed with the number of series that credit them', async () => {
    const text = textOf(await page('/admin/people'));

    expect(text).toMatch(/Ada Invented 1 series/);
    expect(text).toMatch(/Bo Invented 0 series/);
  });

  it('can have their name, address and web link changed', async () => {
    const response = await save();

    expect(response.headers.get('Location')).toBe(`/admin/people/${bo}?saved=person`);
    expect(await people().findById(bo)).toMatchObject(fields);
  });

  it('are stored with single spaces in their names, which tell no two apart', async () => {
    await save({ name: ' Bo\u00a0\u00a0Renamed ' });
    expect((await people().findById(bo))?.name).toBe('Bo Renamed');

    const response = await save({ name: 'Ada\u00a0 Invented' });
    expect(textOf(await response.text())).toContain('not merged');
  });

  it('can lose the web link', async () => {
    await save({ url: ' ' });

    expect((await people().findById(bo))?.url).toBeNull();
  });

  it.each([
    [{ name: ' ' }, 'Write the name'],
    [{ name: 'ADA invented' }, 'not merged'],
    [{ slug: 'ada-invented' }, 'already has this address'],
    [{ slug: 'Bo!' }, 'small letters'],
    [{ url: 'javascript:alert(1)' }, 'http://'],
    [{ url: 'example.com' }, 'http://'],
    [{ name: 'a'.repeat(121) }, 'At most 120 characters. This has 121.'],
  ])('are refused for %o, keeping what was typed', async (change, message) => {
    const response = await save(change);
    const body = await response.text();

    expect(response.status).toBe(422);
    expect(textOf(body)).toContain(message);
    expect(valuesOf(body, 'name')).toEqual([{ ...fields, ...change }.name]);
    expect((await people().findById(bo))?.name).toBe('Bo Invented');
  });

  it('escapes names and links', async () => {
    const hostile = '"><script>alert(1)</script>';
    await save({ name: hostile, url: 'https://example.com/"><script>alert(1)</script>' });

    for (const path of ['/admin/people', `/admin/people/${bo}`]) {
      expect(await page(path)).not.toContain('<script>alert');
    }
  });

  it('can be deleted when nothing credits them', async () => {
    const response = await submit(`/admin/people/${bo}/delete`);

    expect(response.headers.get('Location')).toBe('/admin/people?saved=deleted');
    expect(await people().findById(bo)).toBeNull();
  });

  it('cannot be deleted while credited, and are not offered it', async () => {
    expect(await page(`/admin/people/${ada}`)).not.toContain(`/admin/people/${ada}/delete`);

    const response = await submit(`/admin/people/${ada}/delete`);

    expect(response.status).toBe(422);
    expect(await people().findById(ada)).not.toBeNull();
  });

  it('are not found when they do not exist', async () => {
    expect((await get('/admin/people/99')).status).toBe(404);
    expect((await submit('/admin/people/99', fields)).status).toBe(404);
    expect((await submit('/admin/people/99/delete')).status).toBe(404);
  });
});
