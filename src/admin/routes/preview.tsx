/**
 * The real pages of the site with a series that may be a draft, and photos from the files of the
 * admin. The pages are those of web/; only where they lead differs.
 */
import type { PeopleRepository } from '../../data/people';
import type { SeriesRepository } from '../../data/series';
import type { StoredSeries } from '../../data/rows';
import type { SettingsRepository } from '../../data/settings';
import { contactOf } from '../../domain/contact';
import { readDraft } from '../../domain/draft';
import { LANGUAGES, localisedPath, type Language } from '../../domain/language';
import { rackWith } from '../../domain/rack';
import { followingSeries } from '../../domain/series';
import { homePage } from '../../web/pages/home';
import { seriesPage } from '../../web/pages/series';
import { Theme } from '../../web/theme';
import type { Addresses } from '../../web/urls';
import type { Assets, SiteView } from '../../web/view';
import type { Admin } from '../app';
import { drafted } from '../drafted';
import { photoUrl } from '../files';
import { PREVIEW, previewUrl } from '../preview-urls';
import { formOf } from '../request';
import type { AdminContext } from '../view';
import { WORDS } from '../words';

export interface PreviewServices {
  readonly series: Pick<SeriesRepository, 'listAll'>;
  readonly people: Pick<PeopleRepository, 'list'>;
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
  const { series, people, settings, assets, origin } = services;

  const view = async (
    c: AdminContext,
    language: Language,
    path: string,
    found: StoredSeries,
    still = c.req.query('framed') !== undefined,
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
    ...(still ? { still } : { preview: bar(found) }),
  });

  const bar = (found: StoredSeries) => ({
    css: assets.previewCss,
    bar: (
      <aside class="preview-bar" lang="en">
        <strong>{WORDS.preview.heading}</strong>
        {found.photos.length === 0 && <span>{WORDS.preview.noPhotos}</span>}
        {found.photos.length > 0 && found.homePosition === null && (
          <span>{WORDS.preview.leftOff}</span>
        )}
        <a href={`/admin/series/${found.id}`}>{WORDS.preview.back}</a>
      </aside>
    ),
  });

  /**
   * The series with the draft of the editor's form applied, among all of them. What cannot be
   * read of the form yet is as stored.
   */
  const draftOf = async (c: AdminContext) => {
    const values = await formOf(c);
    const all = await series.listAll();
    const stored = all.find(({ id }) => id === Number(c.req.param('id')));
    if (!stored) return null;
    const found = drafted(stored, readDraft(stored, values).edit, await people.list());
    return { all: all.map((one) => (one.id === found.id ? found : one)), found };
  };

  const homeOf = async (
    c: AdminContext,
    language: Language,
    { all, found }: { all: readonly StoredSeries[]; found: StoredSeries },
    still?: boolean,
  ) => {
    const shown = await view(c, language, '/', found, still);
    return c.html(homePage(shown, rackWith(all, found), found));
  };

  const seriesOf = async (
    c: AdminContext,
    language: Language,
    { all, found }: { all: readonly StoredSeries[]; found: StoredSeries },
    still?: boolean,
  ) => {
    const shown = all.filter((one) => one.published || one.id === found.id);
    const next = followingSeries(shown, found.slug);
    const path = `/series/${found.slug}`;
    return c.html(seriesPage(await view(c, language, path, found, still), found, next));
  };

  /** The series of the address, among all of them; null when there is none. */
  const bySlug = async (c: AdminContext) => {
    const all = await series.listAll();
    const found = all.find(({ slug }) => slug === c.req.param('slug'));
    return found ? { all, found } : null;
  };

  for (const language of LANGUAGES) {
    const at = (path: string) => `${PREVIEW}${localisedPath(language, path)}`;

    for (const [page, render] of [
      ['home', homeOf],
      ['series', seriesOf],
    ] as const) {
      admin.get(at(`/${page}/:slug`), async (c) => {
        const found = await bySlug(c);
        return found ? render(c, language, found) : c.notFound();
      });

      // What the editor shows: the form as it is, drawn and not saved.
      admin.post(at(`/draft/:id{[0-9]+}/${page}`), async (c) => {
        const found = await draftOf(c);
        return found ? render(c, language, found, true) : c.notFound();
      });
    }
  }
}
