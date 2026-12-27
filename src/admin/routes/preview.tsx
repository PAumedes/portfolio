/**
 * The real pages of the site with a series that may be a draft, and photos from the files of the
 * admin. The pages are those of web/; only where they lead differs.
 */
import type { SeriesRepository } from '../../data/series';
import type { StoredSeries } from '../../data/rows';
import type { SettingsRepository } from '../../data/settings';
import { contactOf } from '../../domain/contact';
import { LANGUAGES, localisedPath, type Language } from '../../domain/language';
import { rackWith } from '../../domain/rack';
import { followingSeries } from '../../domain/series';
import { homePage } from '../../web/pages/home';
import { seriesPage } from '../../web/pages/series';
import { Theme } from '../../web/theme';
import type { Addresses } from '../../web/urls';
import type { Assets, SiteView } from '../../web/view';
import type { Admin } from '../app';
import { photoUrl } from '../files';
import { PREVIEW, previewUrl } from '../preview-urls';
import type { AdminContext } from '../view';
import { WORDS } from '../words';

export interface PreviewServices {
  readonly series: Pick<SeriesRepository, 'listAll'>;
  readonly settings: Pick<SettingsRepository, 'read'>;
  readonly assets: Assets & { readonly previewCss: string };
  /** The public address of the site, without a trailing slash. */
  readonly origin: string;
}

/** The pages of a series, and the home page open on it, lead to their previews. */
function addressesOf(slug: string): Addresses {
  return {
    photo: ({ storageKey }, width) => photoUrl(storageKey, width),
    page(address) {
      if (/^(\/en)?\/series\//.test(address)) return `${PREVIEW}${address}`;
      const home = LANGUAGES.find((language) => address === localisedPath(language, '/'));
      return home ? previewUrl(home, 'home', slug) : address;
    },
  };
}

export function addPreviewPages(admin: Admin, services: PreviewServices): void {
  const { series, settings, assets, origin } = services;

  const view = async (
    c: AdminContext,
    language: Language,
    path: string,
    found: StoredSeries,
  ): Promise<SiteView> => ({
    language,
    path,
    origin,
    assets,
    nonce: c.get('secureHeadersNonce') ?? '',
    theme: new Theme(),
    addresses: addressesOf(found.slug),
    contact: contactOf(await settings.read()),
    // Inside the editor the page is a picture of what will be, with nothing of the preview over
    // it and nothing in it to press or read out.
    ...(c.req.query('framed') === undefined ? { preview: bar(found) } : { still: true }),
  });

  const bar = (found: StoredSeries) => ({
    css: assets.previewCss,
    bar: (
      <aside class="preview-bar" lang="en">
        <strong>{WORDS.preview.heading}</strong>
        {found.photos.length === 0 && <span>{WORDS.preview.noPhotos}</span>}
        {found.published && found.homePosition === null && <span>{WORDS.preview.leftOff}</span>}
        <a href={`/admin/series/${found.id}`}>{WORDS.preview.back}</a>
      </aside>
    ),
  });

  for (const language of LANGUAGES) {
    const at = (path: string) => `${PREVIEW}${localisedPath(language, path)}`;

    admin.get(at('/home/:slug'), async (c) => {
      const all = await series.listAll();
      const found = all.find(({ slug }) => slug === c.req.param('slug'));
      if (!found) return c.notFound();
      const shown = await view(c, language, '/', found);
      return c.html(homePage(shown, rackWith(all, found), found));
    });

    admin.get(at('/series/:slug'), async (c) => {
      const all = await series.listAll();
      const found = all.find(({ slug }) => slug === c.req.param('slug'));
      if (!found) return c.notFound();
      const shown = all.filter((one) => one.published || one.id === found.id);
      const next = followingSeries(shown, found.slug);
      const path = `/series/${found.slug}`;
      return c.html(seriesPage(await view(c, language, path, found), found, next));
    });
  }
}
