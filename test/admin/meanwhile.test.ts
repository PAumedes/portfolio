/**
 * Two tabs, or a slow request: what was saved between the read of a series and the write of a
 * change to it must stay.
 */
import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { createAdmin } from '../../src/admin/app';
import { photoRepository } from '../../src/data/photos';
import { seriesRepository, type SeriesRepository } from '../../src/data/series';
import { NEUTRAL } from '../../src/domain/own-look';
import { flatPaper } from '../../src/domain/paper';
import type { Series } from '../../src/domain/series';
import { adminServices, ORIGIN, SIGNED } from '../support/admin';
import { colour, photo, series } from '../support/builders';
import { freshDatabase } from '../support/database';
import { valueOf } from '../support/result';

const all = () => seriesRepository(env.DB);
let id: number;

beforeEach(async () => {
  await freshDatabase();
  id = valueOf(await all().create(series('Glitter', NEUTRAL)));
  valueOf(await photoRepository(env.DB).add(id, photo('glitter')));
});

const stored = async () => {
  const found = await all().findById(id);
  if (!found) throw new Error('No series');
  return found;
};

/** Sends a form to an admin in which `meanwhile` is saved just after the series has been read. */
async function send(
  path: string,
  fields: Record<string, string>,
  meanwhile: (repository: SeriesRepository) => Promise<unknown>,
) {
  const repository = all();
  let reads = 0;
  const findById: SeriesRepository['findById'] = async (wanted) => {
    const found = await repository.findById(wanted);
    if (reads++ === 0) await meanwhile(repository);
    return found;
  };
  const admin = createAdmin(adminServices({ series: { ...repository, findById } }));
  return admin.request(`${ORIGIN}/admin/series/${id}/${path}`, {
    method: 'POST',
    headers: { ...SIGNED, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(fields).toString(),
  });
}

const saved = (changes: Partial<Series>) => (repository: SeriesRepository) =>
  repository.update(id, changes);

const colours = { direction: 'vertical', colour0: '#02080a', ink: '#a9dfe8' };
const publication = saved({ published: true, homePosition: 0 });
const byHand = saved({ paper: flatPaper(colour('#fde9fb')), published: true });

describe.each(['auto', 'colours'])('saving %s', (what) => {
  it('refuses a look chosen since the series was read, and says which is stored', async () => {
    const response = await send(`look/${what}`, colours, byHand);

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: 'The look of this series was chosen meanwhile, so it stays.',
      look: {
        paper: { direction: 'vertical', stops: [{ colour: '#fde9fb', position: 0 }] },
        ink: '#14110f',
        layout: 'single',
        feather: 8,
      },
    });
    expect((await stored()).paper.stops[0]?.colour).toBe('#fde9fb');
  });

  it('leaves a series published meanwhile on the site and on the home page', async () => {
    const response = await send(`look/${what}`, colours, publication);

    expect(response.status).toBe(200);
    expect(await stored()).toMatchObject({ published: true, homePosition: 0, ink: '#a9dfe8' });
  });
});

describe('a section saved', () => {
  it.each([
    ['details', { title_es: 'Lila', title_en: 'Lilac', category: 'test' }],
    ['look', { ...colours, layout: 'framed', feather: '3' }],
  ])('writes its own %s alone', async (section, fields) => {
    const response = await send(section, fields, publication);

    expect(response.status).toBe(303);
    expect(await stored()).toMatchObject({ published: true, homePosition: 0 });
  });

  it.each(['publish', 'unpublish'])('by %s leaves the look and the title', async (action) => {
    const response = await send(
      action,
      { home: 'on' },
      saved({ title: { es: 'Otra', en: 'Other' }, layout: 'framed' }),
    );

    expect(response.status).toBe(303);
    expect(await stored()).toMatchObject({ title: { en: 'Other' }, layout: 'framed' });
  });

  it('by publish keeps the place given meanwhile on the home page', async () => {
    const other = valueOf(await all().create(series('First', { published: true })));

    const response = await send('publish', { home: 'on' }, (repository) =>
      repository.setRack([id, other]),
    );

    expect(response.status).toBe(303);
    expect((await stored()).homePosition).toBe(0);
  });
});
