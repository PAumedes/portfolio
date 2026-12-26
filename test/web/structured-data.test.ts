import { env, exports } from 'cloudflare:workers';
import { renderToString } from 'hono/jsx/dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import { settingsRepository } from '../../src/data/settings';
import { DataBlock } from '../../src/web/structured-data';
import { freshDatabase } from '../support/database';

const page = async (path: string) =>
  (await exports.default.fetch(`https://example.com${path}`)).text();
const blocks = (body: string) =>
  [...body.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(
    ([, json = '']) => JSON.parse(json) as unknown,
  );

const PHOTOGRAPHER = {
  '@context': 'https://schema.org',
  '@type': 'Person',
  name: 'Patricio Aumedes',
  url: 'https://patricioaumedes.ar/',
};

beforeEach(async () => {
  await freshDatabase();
});

describe('what search engines are told about the photographer', () => {
  it.each([
    ['/', 'Fotógrafo'],
    ['/en/', 'Photographer'],
    ['/about', 'Fotógrafo'],
    ['/en/about', 'Photographer'],
  ])('is on %s, with nothing that was not said', async (path, jobTitle) => {
    expect(blocks(await page(path))).toEqual([{ ...PHOTOGRAPHER, jobTitle }]);
  });

  it('names Instagram once it is set', async () => {
    await settingsRepository(env.DB).write({ instagram: '@invented.handle' });

    expect(blocks(await page('/en/about'))).toEqual([
      expect.objectContaining({ sameAs: ['https://www.instagram.com/invented.handle/'] }),
    ]);
  });

  it('cannot be ended early by what it says', () => {
    const data = { name: '</script><script>alert(1)</script><!--' };

    const written = renderToString(DataBlock({ data }));

    expect(written.match(/<\/?script|<!--/g)).toEqual(['<script', '</script']);
    expect(blocks(written)).toEqual([data]);
  });

  it('is not on other pages', async () => {
    expect(blocks(await page('/work'))).toEqual([]);
  });
});
