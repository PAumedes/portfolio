import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { seriesRepository } from '../../src/data/series';
import { page, submit, textOf } from '../support/admin-client';
import { series } from '../support/builders';
import { freshDatabase } from '../support/database';
import { valueOf } from '../support/result';

const add = async (name: string, overrides = {}) =>
  valueOf(await seriesRepository(env.DB).create(series(name, overrides)));
const rack = async () =>
  (await seriesRepository(env.DB).listAll())
    .filter(({ homePosition }) => homePosition !== null)
    .toSorted((a, b) => (a.homePosition ?? 0) - (b.homePosition ?? 0))
    .map(({ title }) => title.en);

beforeEach(async () => {
  await freshDatabase();
  await add('A', { homePosition: 0, published: true });
  await add('B', { homePosition: 1 });
  await add('C', { published: true });
});

describe('the home page', () => {
  it('lists the rack in order, says which are drafts, and offers the others', async () => {
    const body = await page('/admin/home');
    const text = textOf(body);

    expect(text.indexOf('A')).toBeLessThan(text.indexOf('B Draft'));
    expect(text).toContain('shows once published');
    expect(body.match(/class="draft"/g)).toHaveLength(1);
    for (const name of ['Move A up', 'Move A down', 'Remove A', 'Move B up']) {
      expect(body).toContain(`aria-label="${name}"`);
    }
    expect(body).toContain('<option value="3">C</option>');
    expect(body).not.toContain('<option value="1">');
    expect(text).not.toContain('thin');
  });

  it.each([
    ['moves a series up', 'move', { id: '2', by: '-1' }, ['B', 'A']],
    ['takes one out', 'remove', { id: '1' }, ['B']],
    ['adds one at the end', 'add', { id: '3' }, ['A', 'B', 'C']],
    ['adds none twice', 'add', { id: '1' }, ['A', 'B']],
    ['takes a whole order', 'order', { ids: ['3', '1'] }, ['C', 'A']],
  ])('%s', async (_name, action, fields, expected) => {
    const response = await submit(`/admin/home/${action}`, fields);

    expect([response.status, response.headers.get('Location')]).toEqual([
      303,
      '/admin/home?saved=rack',
    ]);
    expect(await rack()).toEqual(expected);
  });

  it.each([
    ['add', { id: '9' }],
    ['add', {}],
    ['order', { ids: ['1', '1'] }],
  ])('refuses to %s %o', async (action, fields: Record<string, string | string[]>) => {
    expect((await submit(`/admin/home/${action}`, fields)).status).toBe(422);
    expect(await rack()).toEqual(['A', 'B']);
  });

  it('answers a script that asks for JSON with JSON', async () => {
    const order = async (ids: string[]) => {
      const accept = { Accept: 'application/json' };
      const response = await submit('/admin/home/order', { ids }, accept);
      return [response.status, await response.json()];
    };

    expect(await order(['2', '1'])).toEqual([200, { ok: true }]);
    expect(await rack()).toEqual(['B', 'A']);
    expect(await order(['1', '1'])).toEqual([
      422,
      { error: expect.stringContaining('list has changed') as string },
    ]);
  });

  it('warns above nine series, which make thin segments', async () => {
    for (let number = 3; number <= 10; number++) {
      await add(`S${number}`, { homePosition: number });
    }

    expect(textOf(await page('/admin/home'))).toContain('thin');
  });
});
