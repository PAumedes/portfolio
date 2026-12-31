import type { StoredPhoto, StoredSeries } from '../../data/rows';
import { localisedPath } from '../../domain/language';
import { isGraded } from '../../domain/paper';
import { isLandscape } from '../../domain/photo';
import { openingOf, uprightPhoto, type Opening } from '../../domain/opening';
import type { Layout } from '../../domain/series';
import { Credits } from '../credits';
import { htmlDocument } from '../document';
import { photoLook } from '../looks';
import { Nav } from '../nav';
import { Picture } from '../photo';
import { homeSizes } from '../photo-sizes';
import { UPRIGHT, WIDE } from '../screens';
import { shareImage } from '../share';
import { photographer } from '../structured-data';
import { seriesUrl } from '../urls';
import type { SiteView } from '../view';
import { NAME, WORDS } from '../words';

interface Scene extends Opening<StoredPhoto> {
  readonly series: StoredSeries;
  readonly upright: StoredPhoto;
}

const TITLE_IN_BAR: readonly Layout[] = ['cover', 'pair'];

/** `open` is the series whose paper is pulled down as the page arrives: the first, on the site. */
export function homePage(view: SiteView, rack: readonly StoredSeries[], open?: StoredSeries) {
  const words = WORDS[view.language];
  const scenes = rack.flatMap((series) => {
    const opening = openingOf(series.layout, series.photos);
    const upright = opening && uprightPhoto(opening.photos, series.photos);
    return opening && upright ? [{ series, upright, ...opening }] : [];
  });
  const [first] = scenes;
  const shown = Math.max(
    0,
    scenes.findIndex(({ series }) => series.id === open?.id),
  );
  const current = scenes[shown];
  return htmlDocument(
    view,
    {
      title: `${NAME} · ${words.homeTitle}`,
      description: words.tagline,
      image: shareImage(rack[0], view.language),
      data: photographer(view),
      className: current ? `home ${view.theme.look(current.series)}` : 'home bare',
      script: { src: view.assets.rack, run: 'deferred' },
    },
    <>
      {first && <Rack view={view} scenes={scenes} shown={shown} />}
      <div class="floor">
        {/* Before the scenes: it is at the top on phones, and the keyboard should find it first. */}
        <HomeBar view={view} scenes={scenes} shown={shown} />
        <main>
          {scenes.map((scene, index) => (
            <SceneView
              view={view}
              scene={scene}
              index={index}
              count={scenes.length}
              current={index === shown}
            />
          ))}
        </main>
      </div>
      <p class="visually-hidden" role="status" data-announce></p>
    </>,
  );
}

interface Papers {
  readonly view: SiteView;
  readonly scenes: readonly Scene[];
  /** Which of them is open. */
  readonly shown: number;
}

function Rack({ view, scenes, shown }: Papers) {
  const { language, theme } = view;
  return (
    <nav class="rack" aria-label={WORDS[language].chooseSeries}>
      {scenes.map(({ series }, index) => (
        <a
          class={`roll ${theme.look(series)}`}
          href={view.addresses.page(seriesUrl(language, series.slug))}
          data-roll={series.slug}
          aria-current={index === shown ? 'true' : undefined}
        >
          <span>{series.title[language]}</span>
        </a>
      ))}
    </nav>
  );
}

function SceneView(props: {
  view: SiteView;
  scene: Scene;
  index: number;
  count: number;
  current: boolean;
}) {
  const { view, scene, index, count, current } = props;
  const { language, theme } = view;
  const { series, photos, upright, layout } = scene;
  const uprightLook = photoLook(series, upright);
  const classes = [
    'scene',
    `layout-${layout}`,
    current ? 'current' : '',
    theme.look(series, uprightLook),
    theme.segment(index, count),
    // The paper beside the photos, which the title must stay on, depends on their shape.
    ...photos.slice(0, 1).map((photo) => theme.photo(photo, upright)),
    theme.row(photos),
    theme.feather(series.feather),
    isGraded(series.paper) ? 'graded' : '',
    isGraded(uprightLook.paper) ? 'graded-upright' : '',
    fillsUpright(upright) ? 'filled-upright' : '',
  ];
  return (
    <section
      class={classes.filter(Boolean).join(' ')}
      data-scene={series.slug}
      data-ink={theme.ink(series.ink, uprightLook.ink)}
      data-look={theme.look(series, uprightLook)}
      aria-labelledby={`scene-${series.slug}`}
      inert={!current}
    >
      <div class="caption">
        <h2
          id={`scene-${series.slug}`}
          class={`display ${theme.longestWord(series.title[language])}`}
        >
          {series.title[language]}
        </h2>
        <Credits series={series} language={language} />
      </div>
      <div class="photos">
        {shotsOf(scene).map(({ photo, sizes, wide, narrow }) => (
          // One element for each screen a photo is for. The other is not displayed, so it is
          // neither fetched nor read out.
          <picture class={[wide && 'for-wide', narrow && 'for-upright'].filter(Boolean).join(' ')}>
            {/* The open paper's photos are eager, hidden or not: on the other screens each
                one gives way to nothing. A preload beside a lazy photo would not do: Safari
                fetches such a photo twice. */}
            {current && !(wide && narrow) && (
              <source media={wide ? UPRIGHT : WIDE} srcset={view.assets.blank} />
            )}
            <Picture
              photo={photo}
              view={view}
              sizes={sizes}
              className={theme.photo(photo)}
              // What a screen shows of the open paper is what it is judged by.
              priority={current ? 'first' : undefined}
            />
          </picture>
        ))}
      </div>
    </section>
  );
}

/**
 * A horizontal photo chosen for phones fills an upright screen. One shown there for want of any
 * vertical is left as the strip it is: nobody asked for it to be cropped.
 */
const fillsUpright = (upright: StoredPhoto) => upright.onPhone && isLandscape(upright);

/**
 * The photos of a scene: how large each is drawn, and whether it is for wide screens, upright
 * ones or both.
 */
function shotsOf({ photos, upright, layout }: Scene) {
  const shot = (photo: StoredPhoto, wide: boolean, narrow: boolean) => ({
    photo,
    sizes: homeSizes({
      photo,
      layout,
      opening: photos,
      fills: photo === upright && fillsUpright(upright),
    }),
    wide,
    narrow,
  });
  const shots = photos.map((photo) => shot(photo, true, photo === upright));
  return photos.includes(upright) ? shots : [...shots, shot(upright, false, true)];
}

/** The credits of the series on show and the navigation. */
function HomeBar({ view, scenes, shown }: Papers) {
  const { language, theme } = view;
  const open = scenes[shown];
  const ink = open ? theme.ink(open.series.ink, photoLook(open.series, open.upright).ink) : '';
  return (
    <header class={`bar ${ink}`}>
      {/* Visitors know whose site they are on. With nothing else to show, the name holds the page. */}
      {open ? (
        <h1 class="visually-hidden">{NAME}</h1>
      ) : (
        <h1>
          <a href={view.addresses.page(localisedPath(language, '/'))}>{NAME}</a>
        </h1>
      )}
      <div class="bar-credits">
        {scenes.map(({ series, layout }, index) => (
          <div data-credits={series.slug} hidden={index !== shown}>
            {/* Photos that reach the sides leave no paper for the title, so it comes here. */}
            {TITLE_IN_BAR.includes(layout) && (
              <strong class="bar-title">{series.title[language]}</strong>
            )}
            <Credits series={series} language={language} fallback />
          </div>
        ))}
      </div>
      <Nav
        view={view}
        extra={
          open && (
            <a href={view.addresses.page(seriesUrl(language, open.series.slug))} data-this-series>
              {WORDS[language].viewSeries}
            </a>
          )
        }
      />
    </header>
  );
}
