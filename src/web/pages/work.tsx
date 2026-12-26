import type { StoredPhoto, StoredSeries } from '../../data/rows';
import { isLandscape } from '../../domain/photo';
import { firstInRack } from '../../domain/share';
import { developInListOrder } from '../../domain/wall';
import { creditSummaryText } from '../credits';
import { htmlDocument, pageTitle } from '../document';
import { photoLook } from '../looks';
import { Nav, NAME_PARTS } from '../nav';
import { Picture } from '../photo';
import { tileSizes } from '../photo-sizes';
import { shareImage } from '../share';
import { seriesUrl } from '../urls';
import { localisedPath } from '../../domain/language';
import type { SiteView } from '../view';
import { WORDS } from '../words';

/**
 * How many tiles are on screen before any scrolling on a desktop, so their photos are fetched at
 * once: the title takes three of the five columns of the first row, which leaves two beside it,
 * and the row below shows five more.
 */
const EAGER_TILES = 7;

export function workPage(view: SiteView, series: readonly StoredSeries[]) {
  const words = WORDS[view.language];
  const tiles = series.flatMap((one) => one.photos.map((photo) => ({ series: one, photo })));
  const developed = developInListOrder(
    tiles.map(({ series: one, photo }) => ({
      startsDeveloped: photo.startsDeveloped,
      paper: photoLook(one, photo).paper,
    })),
  );
  return htmlDocument(
    view,
    {
      title: pageTitle(words.allWork),
      description: words.tagline,
      image: shareImage(firstInRack(series), view.language),
      className: 'work',
      script: { src: view.assets.wall, run: 'early' },
    },
    <main class="wall">
      <header class="wall-head">
        <div class="wall-nav">
          <a href={localisedPath(view.language, '/')}>{words.home}</a>
          <Nav view={view} />
        </div>
        <h1>
          {NAME_PARTS[0]}
          <br /> {NAME_PARTS[1]}
          <span class="visually-hidden">: {words.allWork}</span>
        </h1>
      </header>
      {tiles.map(({ series: one, photo }, index) => (
        <Tile
          view={view}
          series={one}
          photo={photo}
          developed={developed[index] === true}
          eager={index < EAGER_TILES}
        />
      ))}
    </main>,
  );
}

function Tile(props: {
  view: SiteView;
  series: StoredSeries;
  photo: StoredPhoto;
  developed: boolean;
  eager: boolean;
}) {
  const { view, series, photo, developed, eager } = props;
  const { language, theme } = view;
  const classes = [
    'tile',
    isLandscape(photo) ? 'wide' : '',
    developed ? 'developed' : '',
    theme.look(photoLook(series, photo)),
  ];
  return (
    <a class={classes.filter(Boolean).join(' ')} href={seriesUrl(language, series.slug)}>
      <b>{(photo.title ?? series.title)[language]}</b>
      <span class="tile-credits">{creditSummaryText(series, language)}</span>
      <span class="tile-category">{WORDS[language].categories[series.category]}</span>
      <Picture
        photo={photo}
        view={view}
        sizes={tileSizes(photo)}
        className={theme.photo(photo)}
        priority={eager ? 'eager' : undefined}
      />
    </a>
  );
}
