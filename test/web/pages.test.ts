import { env, exports } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { peopleRepository } from '../../src/data/people';
import { photoRepository } from '../../src/data/photos';
import { seriesRepository } from '../../src/data/series';
import { settingsRepository } from '../../src/data/settings';
import { createPaper, flatPaper } from '../../src/domain/paper';
import type { Role } from '../../src/domain/credits';
import type { PhotoInput } from '../../src/domain/photo';
import type { SeriesInput } from '../../src/domain/series';
import { textOf } from '../support/admin-client';
import { colour, person, photo, series } from '../support/builders';
import { freshDatabase } from '../support/database';
import { valueOf } from '../support/result';

const ORIGIN = 'https://patricioaumedes.ar';
const TAGLINE_EN = 'Beauty, test shots and editorial photography in Buenos Aires.';
const TAGLINE_ES = 'Fotografía de beauty, test shots y editoriales en Buenos Aires.';

const get = (path: string) => exports.default.fetch(`https://example.com${path}`);
const page = async (path: string) => (await get(path)).text();

/** Every opening tag of a kind, as written. */
const tags = (body: string, name: string) => body.match(new RegExp(`<${name}\\b[^>]*>`, 'g')) ?? [];
const attribute = (tag: string, name: string) => new RegExp(` ${name}="([^"]*)"`).exec(tag)?.[1];
/** The columns of credits in a piece of a page: each role with its names. */
const columns = (body: string) =>
  [...body.matchAll(/<dt[^>]*>(.*?)<\/dt><dd>(.*?)<\/dd>/g)].map(([, role = '', names = '']) => [
    role,
    ...[...names.matchAll(/<span>(.*?)<\/span>/g)].map(([, name = '']) =>
      name.replace(/<[^>]*>/g, ''),
    ),
  ]);
/** The storage key of each photo, in the order of the page. */
const sources = (body: string) =>
  tags(body, 'img').map((tag) => attribute(tag, 'src')?.split('/')[2]);
const links = (body: string) => tags(body, 'a').map((tag) => attribute(tag, 'href'));
const inlineStyle = (body: string) => /<style[^>]*>([\s\S]*?)<\/style>/.exec(body)?.[1] ?? '';

async function addSeries(
  name: string,
  input: Partial<SeriesInput> = {},
  photos: Partial<PhotoInput>[] = [{}],
): Promise<number> {
  const all = seriesRepository(env.DB);
  const id = valueOf(await all.create(series(name, { published: true, ...input })));
  const slug = name.toLowerCase();
  for (const [index, overrides] of photos.entries()) {
    valueOf(
      await photoRepository(env.DB).add(
        id,
        photo(`${slug}-${index}`, {
          alt: { es: `${name} foto ${index}`, en: `${name} photo ${index}` },
          ...overrides,
        }),
      ),
    );
  }
  return id;
}

async function credit(seriesId: number, ...credits: [name: string, role: Role][]) {
  const entries = [];
  for (const [name, role] of credits) {
    const people = peopleRepository(env.DB);
    const made = person(name, 'https://example.com/portfolio');
    const found = await people.findBySlug(made.slug);
    entries.push({ personId: found?.id ?? valueOf(await people.create(made)), role });
  }
  valueOf(await seriesRepository(env.DB).setCredits(seriesId, entries));
}

beforeEach(async () => {
  await freshDatabase();
});

describe('every page', () => {
  beforeEach(async () => {
    await credit(await addSeries('Lilac', { homePosition: 0 }), ['Ada Invented', 'model']);
  });

  const paths = ['/', '/work', '/series/lilac', '/people/ada-invented', '/about'];

  it.each(paths)('%s is in Spanish, and in English under /en', async (path) => {
    const english = `/en${path}`;
    for (const [address, language, other] of [
      [path, 'es', english],
      [english, 'en', path],
    ] as const) {
      const response = await get(address);
      const body = await response.text();

      expect(response.status).toBe(200);
      expect(body).toContain(`<html lang="${language}">`);
      expect(body).toContain(`<link rel="canonical" href="${ORIGIN}${address}"/>`);
      expect(body).toContain(`<link rel="alternate" hreflang="es" href="${ORIGIN}${path}"/>`);
      expect(body).toContain(`<link rel="alternate" hreflang="en" href="${ORIGIN}${english}"/>`);
      expect(links(body)).toContain(other);
      expect(body).toMatch(/<title>[^<]+<\/title>/);
      expect(body).toMatch(/<meta name="description" content="[^"]+"\/>/);
      expect(body).toMatch(/<meta property="og:title" content="[^"]+"\/>/);
      expect(body).toMatch(/<meta property="og:description" content="[^"]+"\/>/);
      expect(body).toContain(`<meta property="og:url" content="${ORIGIN}${address}"/>`);
    }
  });

  it.each(paths)('%s styles only through a nonce, and is not shared by caches', async (path) => {
    const response = await get(path);
    const body = await response.text();
    const nonce = /'nonce-([^']+)'/.exec(
      response.headers.get('content-security-policy') ?? '',
    )?.[1];

    expect(nonce).toBeTruthy();
    for (const style of tags(body, 'style')) expect(attribute(style, 'nonce')).toBe(nonce);
    expect(body).not.toMatch(/ style="/);
    expect(body).not.toMatch(/ on[a-z]+="/);
    expect(response.headers.get('cache-control')).toBe('private, no-cache');
  });

  it.each(paths)('%s gives every photo a size, a text and how to load it', async (path) => {
    for (const image of tags(await page(path), 'img')) {
      expect(attribute(image, 'width')).toBe('2000');
      expect(attribute(image, 'height')).toBe('3000');
      expect(attribute(image, 'alt')).toContain('foto');
      expect(attribute(image, 'decoding')).toBe('async');
      expect(attribute(image, 'loading')).toMatch(/^(eager|lazy)$/);
    }
  });

  it.each(paths)('%s offers every width of every photo, and says how large it is', async (path) => {
    for (const image of tags(await page(path), 'img')) {
      const address = `/photos/lilac-0`;
      expect(attribute(image, 'src')).toBe(`${address}/1200.webp`);
      expect(attribute(image, 'srcset')).toBe(
        [480, 800, 1200, 2000].map((w) => `${address}/${w}.webp ${w}w`).join(', '),
      );
      expect(attribute(image, 'sizes')).toContain('vw');
    }
  });

  it('loads nothing from elsewhere, and preloads the font', async () => {
    const body = await page('/');
    // A block of data is not loaded, or run.
    const scripts = tags(body, 'script').filter((t) => !t.includes('application/ld+json'));
    const loaded = [...scripts, ...tags(body, 'img')].map((t) => attribute(t, 'src'));

    expect(loaded.every((url) => url?.startsWith('/'))).toBe(true);
    expect(body).toMatch(
      /<link rel="preload" href="\/assets\/[^"]+\.woff2" as="font" type="font\/woff2" crossorigin="anonymous"\/>/,
    );
    expect(body).toMatch(/<link rel="stylesheet" href="\/assets\/site-[^"]+\.css"\/>/);
  });

  it('offers an icon for a home screen and a manifest, which the policy lets in', async () => {
    const response = await get('/about');
    const body = await response.text();

    expect(body).toMatch(
      /<link rel="apple-touch-icon" href="\/assets\/apple-touch-icon-[^"]+\.png"\/>/,
    );
    expect(body).toMatch(/<link rel="manifest" href="\/assets\/site-[^"]+\.webmanifest"\/>/);
    expect(response.headers.get('content-security-policy')).toContain("manifest-src 'self'");
  });

  it('sends /en to /en/', async () => {
    const response = await exports.default.fetch('https://example.com/en', { redirect: 'manual' });

    expect(response.status).toBe(301);
    expect(response.headers.get('location')).toBe('/en/');
  });
});

describe('what every page says about itself and where it is', () => {
  it('names the Spanish address as the one for any other language', async () => {
    expect(await page('/en/about')).toContain(
      `<link rel="alternate" hreflang="x-default" href="${ORIGIN}/about"/>`,
    );
  });

  it.each([
    ['/work', '/work'],
    ['/en/about', '/en/about'],
  ])('%s marks its own link in the navigation', async (path, href) => {
    const current = tags(await page(path), 'a').filter((tag) => tag.includes('aria-current'));

    expect(current.map((tag) => [attribute(tag, 'href'), attribute(tag, 'aria-current')])).toEqual([
      [href, 'page'],
    ]);
  });
});

describe('the name of the site', () => {
  /** What is set large on a page would be the name as text of its own, outside its header. */
  const named = (body: string) =>
    textOf(body.slice(body.indexOf('<body'))).match(/Patricio\s+Aumedes/g) ?? [];

  it.each(['cover', 'single', 'pair', 'framed'] as const)(
    'is on a home page that opens with %s only as its heading, which is not in sight',
    async (layout) => {
      await addSeries('Lilac', { homePosition: 0, layout }, [{ width: 3000, height: 2000 }, {}]);

      const body = await page('/');

      expect(named(body)).toHaveLength(1);
      // No link either: one that is not in sight would take the keyboard to nowhere.
      expect(body).toContain('<h1 class="visually-hidden">Patricio Aumedes</h1>');
      expect(body).not.toContain('masthead');
    },
  );

  it('is all there is of a home page without a series, and small', async () => {
    const body = await page('/');

    expect(named(body)).toHaveLength(1);
    expect(body).toContain('<h1><a href="/">Patricio Aumedes</a></h1>');
  });

  it.each([
    ['/work', 'Portfolio'],
    ['/about', 'Sobre mí'],
    ['/en/about', 'About'],
  ])('leads home from the top of %s, whose heading is for screen readers', async (path, h1) => {
    await addSeries('Lilac');

    const body = await page(path);

    expect(named(body)).toHaveLength(1);
    expect(tags(body, 'a').some((tag) => attribute(tag, 'class') === 'site-name')).toBe(true);
    expect(body).toContain(`<h1 class="visually-hidden">${h1}</h1>`);
  });
});

describe('the words of the trade, which Spanish does not translate', () => {
  it.each([
    ['/', ['Portfolio', 'Ver serie']],
    ['/en/', ['Portfolio', 'View series']],
  ])('%s links to the portfolio and to the series', async (path, names) => {
    await addSeries('Lilac', { homePosition: 0 });

    const text = textOf(await page(path));

    for (const name of names) expect(text).toContain(name);
    expect(text).not.toMatch(/Todo el trabajo|All work|Esta serie|This series/);
  });

  it.each([
    ['/work', 'beauty', 'Beauty'],
    ['/work', 'test', 'Test shot'],
    ['/en/work', 'test', 'Test shot'],
    ['/work', 'editorial', 'Editorial'],
  ])('%s names the category %s as %s', async (path, category, name) => {
    await addSeries('Lilac', { category });

    expect(await page(path)).toContain(`<span class="tile-category">${name}</span>`);
  });

  it('asks for an Email', async () => {
    await settingsRepository(env.DB).write({ email: 'hola@example.com' });

    expect(await page('/about')).toContain('<dt>Email</dt>');
  });
});

describe('the photos of the portfolio', () => {
  it('are fetched at once only for the tiles seen before scrolling', async () => {
    await addSeries(
      'Lilac',
      {},
      Array.from({ length: 12 }, () => ({})),
    );

    const loading = tags(await page('/work'), 'img').map((tag) => attribute(tag, 'loading'));

    expect(loading).toEqual([...Array<string>(10).fill('eager'), 'lazy', 'lazy']);
  });
});

describe('text from the database', () => {
  it('is escaped everywhere', async () => {
    const nasty = '<script>alert(1)</script>"\'';
    const id = await addSeries(
      'Lilac',
      { title: { es: nasty, en: nasty }, publication: nasty, homePosition: 0 },
      [{ alt: { es: nasty, en: nasty }, title: { es: nasty, en: nasty } }],
    );
    await credit(id, [`Eve ${nasty}`, 'model']);
    await settingsRepository(env.DB).write({ about_es: nasty, email: nasty, instagram: nasty });

    for (const path of ['/', '/work', '/series/lilac', '/about']) {
      const body = await page(path);
      expect(body).not.toContain('<script>alert');
      expect(body).not.toContain('"\'');
    }
  });
});

describe('home', () => {
  const split = valueOf(
    createPaper('horizontal', [
      { colour: colour('#b0c8a6'), position: 50 },
      { colour: colour('#ead9b1'), position: 50 },
    ]),
  );

  beforeEach(async () => {
    await addSeries('Second', { homePosition: 1, layout: 'pair', paper: split }, [
      { homePosition: 1 },
      {},
      { homePosition: 0 },
    ]);
    await addSeries('First', { homePosition: 0, layout: 'cover' }, [{ focus: { x: 30, y: 20 } }]);
    await addSeries('Outside');
    await addSeries('Draft', { homePosition: 2, published: false });
  });

  it('has the columns of each series in the bar and under its title, the first ones shown', async () => {
    // Second in the rack, which was added first.
    await credit(1, ['Bea Invented', 'makeup'], ['Bea Invented', 'hair']);

    const body = await page('/en/');

    const bar = body.slice(body.indexOf('<header'), body.indexOf('</header>'));
    const under = body.slice(body.indexOf('<main'), body.indexOf('</main>'));
    const category = ['Category', 'Beauty'];
    const artist = ['Makeup and hair', 'Bea Invented'];
    // In the bar the category also waits, after the people, for where none of them has room.
    expect(columns(bar)).toEqual([category, artist, category]);
    expect(columns(under)).toEqual([category, artist]);
    expect(bar.match(/class="bare fallback"/g)).toHaveLength(1);
  });

  it('has a paper per series of the rack, in rack order, each a link', async () => {
    const rolls = tags(await page('/en/'), 'a').filter((tag) => tag.includes('class="roll '));

    expect(rolls.map((tag) => attribute(tag, 'href'))).toEqual([
      '/en/series/first',
      '/en/series/second',
    ]);
    expect(rolls.map((tag) => attribute(tag, 'aria-current'))).toEqual(['true', undefined]);
  });

  it('renders every scene with its opening photos, the first one visible and urgent', async () => {
    const body = await page('/');
    const scenes = tags(body, 'section');

    expect(scenes.map((tag) => attribute(tag, 'data-scene'))).toEqual(['first', 'second']);
    expect(scenes.map((tag) => tag.includes(' inert'))).toEqual([false, true]);
    expect(sources(body)).toEqual(['first-0', 'second-2', 'second-0']);
    const images = tags(body, 'img');
    expect(images.map((tag) => attribute(tag, 'loading'))).toEqual(['eager', 'lazy', 'lazy']);
    expect(attribute(images[0] ?? '', 'fetchpriority')).toBe('high');
  });

  it('takes colours and focus points from the generated style', async () => {
    const css = inlineStyle(await page('/'));

    expect(css).toContain('linear-gradient(90deg, #b0c8a6 50%, #ead9b1 50%)');
    expect(css).toContain('--focus:30% 20%');
  });

  it('shows a lone photo of a pair series as a single', async () => {
    await addSeries('Lone', { homePosition: 3, layout: 'pair' });

    const scene = tags(await page('/'), 'section').find((tag) => tag.includes('data-scene="lone"'));

    expect(scene).toContain('layout-single');
  });

  it('leaves out a series without photos', async () => {
    await addSeries('Empty', { homePosition: 4 }, []);

    expect(await page('/')).not.toContain('/series/empty');
  });
});

describe('the portfolio', () => {
  beforeEach(async () => {
    await addSeries('Lilac', {}, [
      { width: 3000, height: 2000, startsDeveloped: true },
      { title: { es: 'Lila, viento', en: 'Lilac, wind' }, ink: colour('#000000') },
    ]);
    await addSeries('Draft', { published: false });
  });

  it('has a tile for every published photo, linking to its series', async () => {
    const body = await page('/en/work');
    const tiles = tags(body, 'a').filter((tag) => tag.includes('class="tile '));

    expect(sources(body)).toEqual(['lilac-0', 'lilac-1']);
    expect(tiles.map((tag) => attribute(tag, 'href'))).toEqual([
      '/en/series/lilac',
      '/en/series/lilac',
    ]);
    expect(tiles.map((tag) => / wide\b/.test(tag))).toEqual([true, false]);
    expect(tiles.map((tag) => / developed\b/.test(tag))).toEqual([true, false]);
  });

  it('says on a tile the title and the category alone, which also name its link', async () => {
    await credit(1, ['Ada Invented', 'model']);

    const body = await page('/en/work');

    expect(textOf(body)).not.toContain('Ada Invented');
    // A link is named by what it holds, so the photo in it is left to the series page.
    expect(tags(body, 'img').map((tag) => attribute(tag, 'aria-hidden'))).toEqual(['true', 'true']);
  });

  it('names a tile after the photo, or else the series, in the colours of the photo', async () => {
    const body = await page('/en/work');

    expect(body).toContain('<b>Lilac</b>');
    expect(body).toContain('<b>Lilac, wind</b>');
    expect(inlineStyle(body)).toContain('color:#000000');
  });
});

describe('the opening of a series on an upright screen', () => {
  const home = async (photos: Partial<PhotoInput>[]) => {
    await addSeries('Lilac', { homePosition: 0, layout: 'cover' }, photos);
    return page('/');
  };
  const wide = { width: 3000, height: 2000 };

  /** Each photo of the scene with the screens its box is for. */
  const boxes = (body: string) =>
    [
      ...body.matchAll(
        /<picture class="([^"]+)">(?:<source [^>]*>)?<img [^>]*src="\/photos\/([^/"]+)[^"]*"[^>]*>/g,
      ),
    ].map(([, screens, src]) => [src, screens]);

  it('has a box of its own, so its text is its own', async () => {
    const body = await home([wide, {}]);

    expect(boxes(body)).toEqual([
      ['lilac-0', 'for-wide'],
      ['lilac-1', 'for-upright'],
    ]);
    const images = tags(body, 'img');
    expect(images.map((tag) => attribute(tag, 'alt'))).toEqual(['Lilac foto 0', 'Lilac foto 1']);
  });

  it('is the photo chosen for phones, where one is', async () => {
    const body = await home([wide, {}, { onPhone: true }]);

    expect(boxes(body)).toEqual([
      ['lilac-0', 'for-wide'],
      ['lilac-2', 'for-upright'],
    ]);
  });

  it('may be the horizontal one itself, which then fills the stage', async () => {
    const body = await home([{ ...wide, onPhone: true }, {}]);

    expect(boxes(body)).toEqual([['lilac-0', 'for-wide for-upright']]);
    expect(body).toMatch(/<section class="scene [^"]*\bfilled-upright\b/);
    // As wide as the screen, or as the stage is tall once cropped to it.
    expect(attribute(tags(body, 'img')[0] ?? '', 'sizes')).toContain(
      '(width &lt;= 600px) max(100vw, (max(100vh, 34rem) - 210px) * 1.5000)',
    );
  });

  it('is left as it was for a horizontal one that nobody chose, for want of a vertical', async () => {
    const body = await home([wide, wide]);

    expect(boxes(body)).toEqual([['lilac-0', 'for-wide for-upright']]);
    expect(body).not.toContain('filled-upright');
    // The sizes of the strip, at least 78% of the photo in sight.
    expect(attribute(tags(body, 'img')[0] ?? '', 'sizes')).toContain(
      '(width &lt;= 600px) max(min(100vw, (max(100vh, 34rem) - 210px) * 1.9231), ' +
        'min((max(100vh, 34rem) - 210px) * 1.5000, 128.2051vw))',
    );
  });

  it('fills nothing where the one shown is vertical', async () => {
    const body = await home([wide, {}]);

    expect(body).not.toContain('filled-upright');
  });

  it('pays no heed to the choice where the series opens vertical', async () => {
    const body = await home([{}, { onPhone: true }]);

    expect(boxes(body)).toEqual([['lilac-0', 'for-wide for-upright']]);
  });

  it('shares one box, fetched at once, where that photo is vertical', async () => {
    const body = await home([{}, {}]);

    expect(boxes(body)).toEqual([['lilac-0', 'for-wide for-upright']]);
    expect(attribute(tags(body, 'img')[0] ?? '', 'loading')).toBe('eager');
  });
});

describe('tiles of one paper', () => {
  it('are never two plain ones in a row', async () => {
    await addSeries('Lilac', {}, [{}, {}, {}]);

    const tiles = tags(await page('/work'), 'a').filter((tag) => tag.includes('class="tile '));

    expect(tiles.map((tag) => / developed\b/.test(tag))).toEqual([false, true, false]);
  });
});

describe('a series page', () => {
  it('shows the title, the credits in columns and the photos in order', async () => {
    const id = await addSeries('Lilac', { publication: 'Invented Magazine' }, [{}, {}, {}]);
    await credit(id, ['Ada Invented', 'model'], ['Bea Invented', 'makeup']);

    const body = await page('/en/series/lilac');

    expect(body).toMatch(/<h1[^>]*>Lilac<\/h1>/);
    expect(columns(body)).toEqual([
      ['Model', 'Ada Invented'],
      ['Makeup', 'Bea Invented'],
      ['Published in', 'Invented Magazine'],
    ]);
    expect(links(body)).toContain('/en/people/ada-invented');
    expect(sources(body)).toEqual(['lilac-0', 'lilac-1', 'lilac-2']);
  });

  it.each([
    ['/series/lilac', ['Maquillaje, pelo y estilismo', 'Bea Invented'], 'Modelo'],
    ['/en/series/lilac', ['Makeup, hair and styling', 'Bea Invented'], 'Model'],
  ])('%s tells once the roles that one person has', async (path, shared, model) => {
    const id = await addSeries('Lilac');
    await credit(
      id,
      ['Bea Invented', 'styling'],
      ['Ada Invented', 'model'],
      ['Cy Invented', 'model'],
      ['Bea Invented', 'makeup'],
      ['Bea Invented', 'hair'],
    );

    expect(columns(await page(path))).toEqual([[model, 'Ada Invented', 'Cy Invented'], shared]);
  });

  it('names where it was published in Spanish', async () => {
    await addSeries('Lilac', { publication: 'Invented Magazine' });

    expect(columns(await page('/series/lilac'))).toContainEqual([
      'Publicado en',
      'Invented Magazine',
    ]);
  });

  it.each([
    ['/series/lilac', 'Categoría'],
    ['/en/series/lilac', 'Category'],
  ])('%s has the category for a column only where nobody is credited', async (path, label) => {
    await addSeries('Lilac');

    const bare = await page(path);
    expect(columns(bare)).toEqual([[label, 'Beauty']]);
    // The word alone says what it is, to who sees it.
    expect(bare).toContain(`<dt class="visually-hidden">${label}</dt>`);

    await credit(1, ['Ada Invented', 'model']);
    expect(await page(path)).not.toContain(label);
  });

  it.each([
    [
      '/series/lilac',
      'Lilac. Modelo: Ada Invented, Cy Invented. Maquillaje y pelo: Bea Invented. Publicado en: Invented Magazine.',
    ],
    [
      '/en/series/lilac',
      'Lilac. Model: Ada Invented, Cy Invented. Makeup and hair: Bea Invented. Published in: Invented Magazine.',
    ],
    ['/en/series/alone', 'Alone. Beauty.'],
    ['/en/series/dotted', 'Dotted. Agency: Invented Co.'],
  ])('%s describes itself in sentences', async (path, sentence) => {
    const id = await addSeries('Lilac', { publication: 'Invented Magazine' });
    await credit(
      id,
      ['Ada Invented', 'model'],
      ['Cy Invented', 'model'],
      ['Bea Invented', 'makeup'],
      ['Bea Invented', 'hair'],
    );
    await addSeries('Alone');
    await credit(await addSeries('Dotted'), ['Invented Co.', 'agency']);

    expect(await page(path)).toContain(`<meta name="description" content="${sentence}"/>`);
  });

  it('keeps the contact list apart from the columns', async () => {
    await settingsRepository(env.DB).write({ email: 'hola@example.com' });

    expect(await page('/about')).not.toContain('class="credits"');
  });

  it('stands the title on the backdrop of the photo beside it', async () => {
    await addSeries('Mint', { paper: flatPaper(colour('#111111')) }, [
      { paper: flatPaper(colour('#b0c8a6')) },
    ]);

    const body = await page('/series/mint');
    const head = tags(body, 'div').find((tag) => tag.includes('series-head'));
    const look = /(t\d+)"/.exec(head ?? '')?.[1];

    expect(inlineStyle(body)).toContain(`.${look}{background:#b0c8a6`);
  });

  it('leads to the next series in its colours, and from the last to the first', async () => {
    await addSeries('Lilac');
    await addSeries('Draft', { published: false });
    await addSeries('Mint', { paper: flatPaper(colour('#b0c8a6')), ink: colour('#8c0f0b') });

    const next = async (path: string) =>
      tags(await page(path), 'a').find((tag) => tag.includes('next-series'));

    expect(attribute((await next('/series/lilac')) ?? '', 'href')).toBe('/series/mint');
    expect(attribute((await next('/series/mint')) ?? '', 'href')).toBe('/series/lilac');
    expect(inlineStyle(await page('/series/lilac'))).toContain('#b0c8a6');
  });

  it('has no next series when it is the only one', async () => {
    await addSeries('Lilac');

    expect(await page('/series/lilac')).not.toContain('next-series');
  });

  it.each(['/series/draft', '/series/nothing', '/en/series/draft'])('%s is a 404', async (path) => {
    await addSeries('Draft', { published: false });

    expect((await get(path)).status).toBe(404);
  });
});

describe('a person page', () => {
  it('lists the published series of the person, with their part in each', async () => {
    const lilac = await addSeries('Lilac');
    const draft = await addSeries('Draft', { published: false });
    await addSeries('Other');
    await credit(lilac, ['Ada Invented', 'model'], ['Ada Invented', 'makeup']);
    await credit(draft, ['Ada Invented', 'model']);

    const body = await page('/en/people/ada-invented');

    expect(body).toContain('<h1>Ada Invented</h1>');
    expect(links(body)).toContain('/en/series/lilac');
    expect(body).not.toMatch(/series\/(draft|other)/);
    expect(body).toContain('Model and makeup');
    expect(body).toContain('<a href="https://example.com/portfolio" rel="noopener">');
  });

  it('is a 404 without a published series', async () => {
    await credit(await addSeries('Draft', { published: false }), ['Ada Invented', 'model']);

    expect((await get('/people/ada-invented')).status).toBe(404);
    expect((await get('/people/nobody')).status).toBe(404);
  });
});

describe('about and contact', () => {
  it.each([
    ['/about', TAGLINE_ES],
    ['/en/about', TAGLINE_EN],
  ])('%s shows the name and one line while the settings are empty', async (path, line) => {
    const body = await page(path);

    expect(body).toContain('Patricio Aumedes');
    expect(body).toContain(line);
    expect(body).not.toContain('id="contact"');
    expect(body).not.toContain('mailto:');
    expect(body).not.toMatch(/<h2/);
  });

  it('shows the about text in the page language, and the contact details', async () => {
    await settingsRepository(env.DB).write({
      about_es: 'Primer párrafo.\n\nSegundo.',
      about_en: 'First paragraph.\r\n\r\nSecond.',
      email: 'hola@example.com',
      instagram: '@invented',
    });

    const body = await page('/en/about');

    expect(body).toContain('<p>First paragraph.</p><p>Second.</p>');
    expect(body).not.toContain('Primer');
    expect(body).not.toContain(TAGLINE_EN);
    expect(body).toContain('id="contact"');
    expect(links(body)).toContain('mailto:hola@example.com');
    expect(links(body)).toContain('https://www.instagram.com/invented/');
  });

  it('is linked as Contact only when there is a way to get in touch', async () => {
    expect(links(await page('/work'))).not.toContain('/about#contact');

    await settingsRepository(env.DB).write({ email: 'hola@example.com' });

    expect(links(await page('/work'))).toContain('/about#contact');
  });
});

describe('a site with nothing published', () => {
  it.each(['/', '/work', '/about', '/en/'])(
    '%s still has the name and the way around',
    async (path) => {
      const response = await get(path);
      const body = await response.text();

      expect(response.status).toBe(200);
      expect(body).toContain('Patricio Aumedes');
      expect(links(body).some((href) => href?.endsWith('/work'))).toBe(true);
      expect(tags(body, 'img')).toEqual([]);
      expect(body).not.toContain('class="rack"');
    },
  );
});

describe('how the photos of the first paper are asked for', () => {
  const wide = { width: 3000, height: 2000 };
  const WIDE_QUERY = '(width &gt; 600px) and (aspect-ratio &gt; 1/1)';
  const UPRIGHT_QUERY = '(width &lt;= 600px), (width &gt; 600px) and (aspect-ratio &lt;= 1/1)';
  const home = async (layout: 'cover' | 'pair', photos: Partial<PhotoInput>[]) => {
    await addSeries('Lilac', { homePosition: 0, layout }, photos);
    await addSeries('Mint', { homePosition: 1, layout: 'cover' }, [wide, {}]);
    return page('/');
  };
  /** Each photo, with how soon it is asked for and the screens that get nothing in its place. */
  const asked = (body: string) =>
    [...body.matchAll(/<picture[^>]*>(.*?)<\/picture>/g)].map(([, inside = '']) => {
      const [image = ''] = tags(inside, 'img');
      const [source = ''] = tags(inside, 'source');
      if (source) expect(attribute(source, 'srcset')).toMatch(/^\/assets\/blank-[\w-]+\.svg$/);
      return [
        attribute(image, 'src')?.split('/')[2],
        attribute(image, 'loading'),
        attribute(image, 'fetchpriority'),
        attribute(source, 'media'),
      ];
    });

  it('asks at once, on each screen, for its own photo alone', async () => {
    expect(asked(await home('cover', [wide, {}]))).toEqual([
      ['lilac-0', 'eager', 'high', UPRIGHT_QUERY],
      ['lilac-1', 'eager', 'high', WIDE_QUERY],
      ['mint-0', 'lazy', undefined, undefined],
      ['mint-1', 'lazy', undefined, undefined],
    ]);
  });

  it('asks for a photo that every screen shows without asking which screen it is', async () => {
    expect(asked(await home('pair', [{}, {}])).slice(0, 2)).toEqual([
      ['lilac-0', 'eager', 'high', undefined],
      ['lilac-1', 'eager', 'high', UPRIGHT_QUERY],
    ]);
  });

  it('has no source where one photo serves every screen', async () => {
    expect(await home('cover', [{}])).not.toContain('<source');
  });

  // Safari fetches twice a photo that is both preloaded and lazy.
  it('preloads no photo', async () => {
    const links = tags(await home('cover', [wide, {}]), 'link');

    expect(links.filter((link) => attribute(link, 'as') === 'image')).toEqual([]);
  });
});

describe('the size each photo is said to have', () => {
  const sizes = async (path: string) =>
    tags(await page(path), 'img').map((tag) => attribute(tag, 'sizes') ?? '');
  const phone = '(width &lt;= 600px)';
  const wide = { width: 3000, height: 2000 };

  it.each([
    [6000, 1200],
    [1300, 800],
    [300, 300],
  ])('of a photo %i px wide goes with a plain address of %i px', async (width, plain) => {
    await addSeries('Lilac', {}, [{ width, height: width }]);

    const [image = ''] = tags(await page('/series/lilac'), 'img');

    expect(attribute(image, 'src')).toBe(`/photos/lilac-0/${plain}.webp`);
  });

  it('is the width of the screen, or half on a wide one, beside the title of a series', async () => {
    await addSeries('Lilac', {}, [{}, wide, {}, {}, {}]);

    expect(await sizes('/series/lilac')).toEqual([
      `${phone} 100vw, 50vw`,
      '100vw',
      `${phone} 100vw, 50vw`,
      `${phone} 100vw, 50vw`,
      `${phone} 100vw, min(56vw, 720px)`,
    ]);
  });

  it('counts the sides a tile of the wall crops away', async () => {
    await addSeries('Lilac', {}, [{}, wide, { width: 1000, height: 1000 }]);

    const [vertical, landscape, square] = await sizes('/work');

    expect(vertical).toBe(
      `${phone} calc(50vw * 1.0000), (width &lt;= 1100px) calc(33.34vw * 1.0000), calc(20vw * 1.0000)`,
    );
    // A landscape of 3:2 in a tile of 4:3 is cut at its sides.
    expect(landscape).toContain('calc(40vw * 1.1250)');
    expect(square).toContain('calc(20vw * 1.5000)');
  });

  it.each([
    ['cover', [wide], 'max(100vw, (max(100vh, 34rem) - 48px - 4.5rem) * 1.5000)'],
    ['single', [{}], 'calc((max(100vh, 34rem) - 48px - 4.5rem) * 0.6667)'],
    ['pair', [{}, {}], 'min(50vw, (max(100vh, 34rem) - 48px - 4.5rem) * 0.8547)'],
    ['framed', [{}], 'min((max(100vh, 34rem) - 48px - 4.5rem) * 0.5867, 76vw * 1.0000)'],
  ] as const)('on a wide home page depends on the %s layout', async (layout, photos, expected) => {
    await addSeries('Lilac', { homePosition: 0, layout }, [...photos]);

    const [first = ''] = await sizes('/');

    expect(first.endsWith(`, ${expected}`)).toBe(true);
    expect(first).toContain(`${phone} max(`);
  });
});

describe('the feather of a series', () => {
  it.each([8, 21, 0])('reaches the page as %i percent, through a class', async (feather) => {
    await addSeries('Lilac', { homePosition: 0, feather });

    const body = await page('/');
    const rule = new RegExp(`\\.(t\\d+)\\{--feather-width:${feather}%\\}`).exec(body)?.[1];

    expect(rule).toBeDefined();
    expect(attribute(tags(body, 'section')[0] ?? '', 'class')?.split(' ')).toContain(rule);
  });
});
