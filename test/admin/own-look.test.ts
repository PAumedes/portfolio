import { changeSeries } from '../support/change-series';
import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { photoRepository } from '../../src/data/photos';
import { seriesRepository } from '../../src/data/series';
import { flatPaper } from '../../src/domain/paper';
import { NEUTRAL } from '../../src/domain/own-look';
import type { SeriesInput } from '../../src/domain/series';
import { page, submit } from '../support/admin-client';
import { colour, photo, series } from '../support/builders';
import { freshDatabase } from '../support/database';
import { valueOf } from '../support/result';

const all = () => seriesRepository(env.DB);
const addSeries = async (
  overrides: Partial<SeriesInput> = {},
  photos: { width: number; height: number }[] = [],
) => {
  const made = series('Glitter', { ...NEUTRAL, ...overrides });
  const id = valueOf(await all().create(made));
  for (const [at, shape] of photos.entries()) {
    valueOf(await photoRepository(env.DB).add(id, photo(`glitter-${at}`, shape)));
  }
  return id;
};
const lookOf = async (id: number) => {
  const found = await all().findById(id);
  if (!found) throw new Error(`No series ${id}`);
  const { paper, ink, layout, feather } = found;
  return { paper: paper.stops.map((stop) => stop.colour), ink, layout, feather };
};
const tall = { width: 2000, height: 3000 };
const wide = { width: 3000, height: 2000 };
const suggestion = { direction: 'vertical', colour0: '#02080a', ink: '#a9dfe8' };
const send = (id: number, fields: Record<string, string> = {}) =>
  submit(`/admin/series/${id}/look/auto`, { ...suggestion, ...fields });

beforeEach(async () => {
  await freshDatabase();
});

describe('the look a series takes by itself', () => {
  it.each([
    ['pair', [tall, tall], {}],
    ['cover', [wide, tall], {}],
    ['single', [tall], {}],
    ['framed', [tall, tall], { busy: '1' }],
  ])('is saved, laid out as %s', async (layout, photos, busy) => {
    const id = await addSeries({}, photos);

    const response = await send(id, busy);

    const mark: unknown = expect.any(String);
    expect([response.status, await response.json()]).toEqual([200, { layout, mark }]);
    expect(await lookOf(id)).toEqual({ paper: ['#02080a'], ink: '#a9dfe8', layout, feather: 8 });
  });

  it.each([
    ['its paper', { paper: flatPaper(colour('#fde9fb')) }],
    ['its ink', { ink: colour('#000000') }],
    ['its layout', { layout: 'framed' as const }],
    ['its feather', { feather: 0 }],
  ])('never replaces one saved by hand, as %s shows', async (_what, chosen) => {
    const id = await addSeries(chosen, [tall]);
    const before = await lookOf(id);

    const response = await send(id);

    expect(response.status).toBe(409);
    expect(await lookOf(id)).toEqual(before);
  });

  it('takes nothing without a photo', async () => {
    const id = await addSeries();

    expect((await send(id)).status).toBe(409);
  });
});

describe('the mark of a form that is shown the look', () => {
  /** What the editor's form is loaded with. */
  const markOfPage = async (id: number) =>
    /name="mark" value="([^"]*)"/.exec(await page(`/admin/series/${id}`))?.[1] ?? '';
  const addOne = async (id: number) =>
    valueOf(await photoRepository(env.DB).add(id, photo('glitter-new', tall)));
  const taken = async (response: Response) => (await response.json<{ mark: string }>()).mark;
  const saveTitle = (id: number, mark: string) =>
    submit(`/admin/series/${id}`, { mark, action: 'save', title_es: 'Otro', title_en: 'Other' });

  it.each([
    ['taken from the photo', {}],
    ['one chosen meanwhile', { ink: colour('#000000') }],
  ])('holds the look once it is %s', async (_what, chosen) => {
    const id = await addSeries();
    const loaded = await markOfPage(id);
    await addOne(id);
    await changeSeries(id, chosen);
    const mark = await taken(await send(id, { mark: loaded }));

    await changeSeries(id, { paper: flatPaper(colour('#123456')) });

    expect((await saveTitle(id, mark)).status).toBe(409);
  });

  it('lets a save go on while nothing else changed', async () => {
    const id = await addSeries();
    const loaded = await markOfPage(id);
    await addOne(id);

    const mark = await taken(await send(id, { mark: loaded }));

    expect((await saveTitle(id, mark)).status).toBe(303);
  });

  it('still tells of what changed elsewhere before the look was shown', async () => {
    const id = await addSeries();
    const loaded = await markOfPage(id);
    await addOne(id);
    await changeSeries(id, { category: 'test' });

    const mark = await taken(await send(id, { mark: loaded }));

    expect((await saveTitle(id, mark)).status).toBe(409);
  });
});

describe('saving it from the script', () => {
  it('refuses colours that are none, and says which', async () => {
    const id = await addSeries({}, [tall]);

    const response = await send(id, { ink: 'ice' });

    expect([response.status, await response.json()]).toEqual([
      422,
      { error: 'A colour is written like #a3125f.' },
    ]);
  });

  it('says that the series is gone', async () => {
    expect((await send(99)).status).toBe(404);
  });
});
