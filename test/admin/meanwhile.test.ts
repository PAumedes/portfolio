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
import { fieldsOfEditor, typedInto, type Typed } from '../support/editor-form';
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
  fields: Record<string, string> | URLSearchParams,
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
  return admin.request(`${ORIGIN}/admin/series/${id}${path && `/${path}`}`, {
    method: 'POST',
    headers: { ...SIGNED, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(fields).toString(),
  });
}

const saved = (changes: Partial<Series>) => (repository: SeriesRepository) =>
  repository.updateIf(id, {}, changes);

const colours = { direction: 'vertical', colour0: '#02080a', ink: '#a9dfe8' };
const publication = saved({ published: true, homePosition: 0 });
const byHand = saved({ paper: flatPaper(colour('#fde9fb')), published: true });

describe('saving the look a series takes by itself', () => {
  it('refuses a look chosen since the series was read, and says which is stored', async () => {
    const response = await send('look/auto', colours, byHand);

    expect(response.status).toBe(409);
    const mark: unknown = expect.any(String);
    expect(await response.json()).toEqual({
      mark,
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
    const response = await send('look/auto', colours, publication);

    expect(response.status).toBe(200);
    expect(await stored()).toMatchObject({ published: true, homePosition: 0, ink: '#a9dfe8' });
  });
});

/** The editor's form as the page loaded it, with something typed. */
const form = async (typed: Typed) => {
  const admin = createAdmin(adminServices());
  const page = await admin.request(`${ORIGIN}/admin/series/${id}`, { headers: SIGNED });
  return typedInto(fieldsOfEditor(await page.text()), typed);
};

describe('the editor saved', () => {
  it('leaves a series published meanwhile on the site', async () => {
    const typed = await form({ title_es: 'Lila', action: 'save' });

    const response = await send('', typed, saved({ published: true }));

    expect(response.status).toBe(303);
    expect(await stored()).toMatchObject({ published: true, title: { es: 'Lila' } });
  });

  it.each(['save', 'publish', 'unpublish'])(
    'by %s writes nothing over a title and a layout chosen meanwhile',
    async (action) => {
      const typed = await form({ ink: '#000000', action });

      const response = await send(
        '',
        typed,
        saved({ title: { es: 'Otra', en: 'Other' }, layout: 'framed' }),
      );

      expect(response.status).toBe(409);
      expect(await stored()).toMatchObject({
        published: false,
        ink: '#14110f',
        title: { en: 'Other' },
        layout: 'framed',
      });
    },
  );

  it('by publish keeps the place given meanwhile on the home page', async () => {
    await all().appendToRack(id);
    const other = valueOf(await all().create(series('First', { published: true })));
    const typed = await form({ action: 'publish' });

    const response = await send('', typed, (repository) => repository.setRack([id, other]));

    expect(response.status).toBe(303);
    expect(await stored()).toMatchObject({ published: true, homePosition: 0 });
  });
});
