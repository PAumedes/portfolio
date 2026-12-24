import type { StoredPhoto, StoredSeries } from '../../data/rows';
import { isLandscape } from '../../domain/photo';
import { creditSummaryText } from '../credits';
import { htmlDocument, pageTitle } from '../document';
import { photoLook } from '../looks';
import { Nav, NAME_PARTS } from '../nav';
import { Picture } from '../photo';
import { seriesUrl } from '../urls';
import { localisedPath } from '../../domain/language';
import type { SiteView } from '../view';
import { NAME, WORDS } from '../words';

/** Tiles on screen before any scrolling, on the widest wall. */
const FIRST_ROW = 4;

export function workPage(view: SiteView, series: readonly StoredSeries[]) {
  const words = WORDS[view.language];
  const tiles = series.flatMap((one) => one.photos.map((photo) => ({ series: one, photo })));
  return htmlDocument(
    view,
    {
      title: pageTitle(words.allWork),
      description: words.tagline,
      className: 'work',
      script: view.assets.wall,
    },
    <main class="wall">
      <header class="wall-head">
        <div class="wall-nav">
          <a class="site-name" href={localisedPath(view.language, '/')}>
            {NAME}
          </a>
          <Nav view={view} />
        </div>
        <h1>
          {NAME_PARTS[0]}
          <br /> {NAME_PARTS[1]}
          <span class="visually-hidden">: {words.allWork}</span>
        </h1>
      </header>
      {tiles.map(({ series: one, photo }, index) => (
        <Tile view={view} series={one} photo={photo} eager={index < FIRST_ROW} />
      ))}
    </main>,
  );
}

function Tile(props: { view: SiteView; series: StoredSeries; photo: StoredPhoto; eager: boolean }) {
  const { view, series, photo, eager } = props;
  const { language, theme } = view;
  const classes = [
    'tile',
    isLandscape(photo) ? 'wide' : '',
    photo.startsDeveloped ? 'developed' : '',
    theme.look(photoLook(series, photo)),
  ];
  return (
    <a class={classes.filter(Boolean).join(' ')} href={seriesUrl(language, series.slug)}>
      <b>{(photo.title ?? series.title)[language]}</b>
      <span class="tile-credits">{creditSummaryText(series, language)}</span>
      <span class="tile-category">{WORDS[language].categories[series.category]}</span>
      <Picture
        photo={photo}
        language={language}
        className={theme.photo(photo)}
        priority={eager ? 'eager' : undefined}
      />
    </a>
  );
}
