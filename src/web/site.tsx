import { Hono, type Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { SecureHeadersVariables } from 'hono/secure-headers';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import type { PeopleRepository } from '../data/people';
import type { SeriesRepository } from '../data/series';
import type { SettingsRepository } from '../data/settings';
import { contactOf } from '../domain/contact';
import { LANGUAGES, localisedPath, resolvePath } from '../domain/language';
import { followingSeries } from '../domain/series';
import type { Settings } from '../domain/settings';
import { aboutPage } from './pages/about';
import { homePage } from './pages/home';
import { messagePage } from './pages/message';
import { personPage } from './pages/person';
import { seriesPage } from './pages/series';
import { workPage } from './pages/work';
import { filePolicy, securityHeaders } from './security-headers';
import { robotsTxt, sitemap } from './sitemap';
import { withoutTrailingSlash } from './trailing-slash';
import { Theme } from './theme';
import { PUBLIC } from './urls';
import type { Assets, SiteView, View } from './view';
import { WORDS, type Message, type Words } from './words';

/** What the public site needs from the outside world. */
export interface SiteServices {
  readonly series: Pick<SeriesRepository, 'listPublished' | 'listRack' | 'listPublishedByPerson'>;
  readonly people: Pick<PeopleRepository, 'findBySlug'>;
  readonly settings: Pick<SettingsRepository, 'read'>;
  readonly assets: Assets;
  /** The public address of the site, without a trailing slash. */
  readonly origin: string;
  databaseAnswers(): Promise<boolean>;
}

type Site = Hono<{ Variables: SecureHeadersVariables }>;
type Request = Context<{ Variables: SecureHeadersVariables }>;
type Page = ReturnType<typeof messagePage>;

export function createSite(services: SiteServices): Site {
  const site: Site = new Hono();
  site.use(filePolicy);
  site.use(securityHeaders);
  site.use(withoutTrailingSlash);

  site.get('/health', async (c) => {
    const up = await services.databaseAnswers();
    c.header('Cache-Control', 'no-store');
    return c.json({ status: up ? 'ok' : 'unavailable' }, up ? 200 : 503);
  });

  addPages(site, services);
  addCrawlerFiles(site, services);

  const fail = (c: Request, pick: (words: Words) => Message, status: ContentfulStatusCode) => {
    const view = viewOf(c, services);
    return show(c, messagePage(view, pick(WORDS[view.language])), status);
  };

  site.notFound((c) => fail(c, (words) => words.notFound, 404));

  site.onError((error, c) => {
    const status = error instanceof HTTPException ? error.status : 500;
    if (status >= 500) console.error(error);
    return fail(c, (words) => (status === 404 ? words.notFound : words.failed), status);
  });

  return site;
}

/** The pages of the site, each in both languages. */
function addPages(site: Site, services: SiteServices): void {
  const { series, people, settings } = services;

  const siteView = (c: Request, stored: Settings): SiteView => ({
    ...viewOf(c, services),
    contact: contactOf(stored),
  });
  /** The view of a page with what else it reads, all asked of the database at once. */
  const withSettings = async <T,>(c: Request, reading: Promise<T>): Promise<[SiteView, T]> => {
    const [stored, read] = await Promise.all([settings.read(), reading]);
    return [siteView(c, stored), read];
  };

  site.get('/en', (c) => c.redirect('/en/', 301));

  for (const language of LANGUAGES) {
    const at = (path: string) => localisedPath(language, path);

    site.get(at('/'), async (c) =>
      show(c, homePage(...(await withSettings(c, series.listRack())))),
    );

    site.get(at('/work'), async (c) =>
      show(c, workPage(...(await withSettings(c, series.listPublished())))),
    );

    site.get(at('/series/:slug'), async (c) => {
      const slug = c.req.param('slug') ?? '';
      const [view, all] = await withSettings(c, series.listPublished());
      const found = all.find((one) => one.slug === slug);
      if (!found) return c.notFound();
      return show(c, seriesPage(view, found, followingSeries(all, slug)));
    });

    site.get(at('/people/:slug'), async (c) => {
      const slug = c.req.param('slug') ?? '';
      const [view, [person, theirs]] = await withSettings(
        c,
        Promise.all([people.findBySlug(slug), series.listPublishedByPerson(slug)]),
      );
      if (!person || theirs.length === 0) return c.notFound();
      return show(c, personPage(view, person, theirs));
    });

    site.get(at('/about'), async (c) => {
      const [stored, rack] = await Promise.all([settings.read(), series.listRack()]);
      return show(c, aboutPage(siteView(c, stored), stored[`about_${language}`], rack));
    });
  }
}

/** What tells search engines which pages there are. */
function addCrawlerFiles(site: Site, { series, origin }: SiteServices): void {
  site.get('/robots.txt', (c) => c.text(robotsTxt(origin)));
  site.get('/sitemap.xml', async (c) => {
    c.header('Content-Type', 'application/xml; charset=utf-8');
    return c.body(sitemap(origin, await series.listPublished()));
  });
}

function viewOf(c: Request, { origin, assets }: SiteServices): View {
  return {
    ...resolvePath(c.req.path),
    origin,
    assets,
    nonce: c.get('secureHeadersNonce') ?? '',
    theme: new Theme(),
    addresses: PUBLIC,
  };
}

/** Pages carry a nonce that must differ in every response, so shared caches must not keep them. */
function show(c: Request, page: Page, status: ContentfulStatusCode = 200) {
  c.header('Cache-Control', 'private, no-cache');
  return c.html(page, status);
}
