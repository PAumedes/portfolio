import { env, exports } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { peopleRepository } from '../../src/data/people';
import { photoRepository } from '../../src/data/photos';
import { seriesRepository } from '../../src/data/series';
import type { SeriesInput } from '../../src/domain/series';
import { person, photo, series } from '../support/builders';
import { freshDatabase } from '../support/database';
import { valueOf } from '../support/result';

const ORIGIN = 'https://patricioaumedes.ar';
const get = (path: string) => exports.default.fetch(`https://example.com${path}`);

async function addSeries(name: string, updated: string, input: Partial<SeriesInput>, who: string) {
  const all = seriesRepository(env.DB);
  const id = valueOf(await all.create(series(name, { published: true, ...input })));
  valueOf(await photoRepository(env.DB).add(id, photo(name)));
  const them = valueOf(await peopleRepository(env.DB).create(person(who)));
  valueOf(await all.setCredits(id, [{ personId: them, role: 'model' }]));
  await env.DB.prepare('UPDATE series SET updated_at = ? WHERE id = ?')
    .bind(`${updated} 23:59:59`, id)
    .run();
}

/** Each entry of the sitemap: its address, date and the other languages of it. */
async function entries() {
  const response = await get('/sitemap.xml');
  expect(response.status).toBe(200);
  expect(response.headers.get('Content-Type')).toContain('application/xml');
  const body = await response.text();
  return [...body.matchAll(/<url>([\s\S]*?)<\/url>/g)].map(([, one = '']) => ({
    address: /<loc>(.*?)<\/loc>/.exec(one)?.[1]?.replace(ORIGIN, ''),
    date: /<lastmod>(.*?)<\/lastmod>/.exec(one)?.[1] ?? null,
    alternates: [...one.matchAll(/hreflang="(.*?)" href="(.*?)"/g)].map(
      ([, language, href = '']) => `${language} ${href.replace(ORIGIN, '')}`,
    ),
  }));
}

beforeEach(async () => {
  await freshDatabase();
});

describe('the sitemap', () => {
  it('lists every public page in both languages, with when it changed', async () => {
    await addSeries('Lilac', '2026-03-01', { homePosition: 0 }, 'Ada Invented');
    await addSeries('Grey', '2026-05-02', {}, 'Bea Invented');
    await addSeries('Draft', '2026-07-03', { published: false }, 'Cleo Invented');

    const found = await entries();

    expect(found.map(({ address, date }) => [address, date])).toEqual(
      [
        ['/', '2026-03-01'],
        ['/work', '2026-05-02'],
        ['/about', null],
        ['/series/lilac', '2026-03-01'],
        ['/series/grey', '2026-05-02'],
        ['/people/ada-invented', '2026-03-01'],
        ['/people/bea-invented', '2026-05-02'],
      ].flatMap(([path = '', date]) => [
        [path, date],
        [`/en${path}`, date],
      ]),
    );
  });

  it('dates a list by its latest change, wherever that series stands in it', async () => {
    await addSeries('Newer', '2026-06-01', { homePosition: 0 }, 'Ada Invented');
    await addSeries('Older', '2026-02-01', { homePosition: 1 }, 'Bea Invented');

    const dates = new Map((await entries()).map(({ address, date }) => [address, date]));

    expect(dates.get('/')).toBe('2026-06-01');
    expect(dates.get('/work')).toBe('2026-06-01');
  });

  it('says of each which page is in which language', async () => {
    const found = await entries();

    const about = ['es /about', 'en /en/about', 'x-default /about'];
    expect(found.find(({ address }) => address === '/about')?.alternates).toEqual(about);
    expect(found.find(({ address }) => address === '/en/about')?.alternates).toEqual(about);
  });

  it('has the pages that are always there when nothing is published', async () => {
    expect((await entries()).map(({ address }) => address)).toEqual([
      '/',
      '/en/',
      '/work',
      '/en/work',
      '/about',
      '/en/about',
    ]);
  });
});

describe('robots.txt', () => {
  it('lets all in, but not the admin, and says where the sitemap is', async () => {
    const response = await get('/robots.txt');

    expect(response.headers.get('Content-Type')).toContain('text/plain');
    expect(await response.text()).toBe(
      `User-agent: *\nDisallow: /admin\n\nSitemap: ${ORIGIN}/sitemap.xml\n`,
    );
  });
});
