import type { StoredPhoto, StoredSeries } from '../../data/rows';
import { localisedPath } from '../../domain/language';
import { isGraded, isLight } from '../../domain/paper';
import { openingPhotos } from '../../domain/photo';
import type { Layout } from '../../domain/series';
import { CreditSummary } from '../credits';
import { htmlDocument } from '../document';
import { photoLook } from '../looks';
import { Nav, NAME_PARTS } from '../nav';
import { Picture } from '../photo';
import { seriesUrl } from '../urls';
import type { SiteView } from '../view';
import { NAME, WORDS } from '../words';

interface Scene {
  readonly series: StoredSeries;
  readonly photos: readonly StoredPhoto[];
  readonly layout: Layout;
}

/** The opening of one series. A `pair` needs two photos and shows two; `framed` shows all. */
function sceneOf(series: StoredSeries): Scene | null {
  const opening = openingPhotos(series.photos);
  if (opening.length === 0) return null;
  const layout = series.layout === 'pair' && opening.length < 2 ? 'single' : series.layout;
  const shown = { cover: 1, single: 1, pair: 2, framed: opening.length }[layout];
  return { series, layout, photos: opening.slice(0, shown) };
}

export function homePage(view: SiteView, rack: readonly StoredSeries[]) {
  const words = WORDS[view.language];
  const scenes = rack.flatMap((series) => sceneOf(series) ?? []);
  const [first] = scenes;
  return htmlDocument(
    view,
    {
      title: `${NAME} · ${words.homeTitle}`,
      description: words.tagline,
      className: first ? `home ${view.theme.look(first.series)}` : 'home bare',
      script: { src: view.assets.rack, run: 'deferred' },
    },
    <>
      {first && <Rack view={view} scenes={scenes} />}
      <div class="floor">
        <main>
          {scenes.map((scene, index) => (
            <SceneView view={view} scene={scene} index={index} count={scenes.length} />
          ))}
          {!first && <Masthead className="masthead-left" />}
        </main>
        <HomeBar view={view} scenes={scenes} />
      </div>
      <p class="visually-hidden" role="status" data-announce></p>
    </>,
  );
}

function Rack({ view, scenes }: { view: SiteView; scenes: readonly Scene[] }) {
  const { language, theme } = view;
  return (
    <nav class="rack" aria-label={WORDS[language].chooseSeries}>
      {scenes.map(({ series }, index) => (
        <a
          class={`roll ${theme.look(series)}`}
          href={seriesUrl(language, series.slug)}
          data-roll={series.slug}
          aria-current={index === 0 ? 'true' : undefined}
        >
          <span>{series.title[language]}</span>
        </a>
      ))}
    </nav>
  );
}

function SceneView(props: { view: SiteView; scene: Scene; index: number; count: number }) {
  const { view, scene, index, count } = props;
  const { language, theme } = view;
  const { series, photos, layout } = scene;
  const first = index === 0;
  const phoneLook = photoLook(series, photos[0]);
  const classes = [
    'scene',
    `layout-${layout}`,
    first ? 'first current' : '',
    theme.look(series, phoneLook),
    theme.segment(index, count),
    // On phones a gradient is as tall as the photo it meets.
    ...photos.slice(0, 1).map((photo) => theme.photo(photo)),
    isGraded(series.paper) ? 'graded' : '',
    isGraded(phoneLook.paper) ? 'graded-phone' : '',
  ];
  return (
    <section
      class={classes.filter(Boolean).join(' ')}
      data-scene={series.slug}
      data-ink={theme.ink(series.ink, phoneLook.ink)}
      data-look={theme.look(series, phoneLook)}
      aria-labelledby={`scene-${series.slug}`}
      inert={!first}
    >
      <div class="caption">
        <h2
          id={`scene-${series.slug}`}
          class={`display ${theme.longestWord(series.title[language])}`}
        >
          {series.title[language]}
        </h2>
        <p>
          <CreditSummary series={series} language={language} />
        </p>
      </div>
      <div class="photos">
        {photos.map((photo, place) => (
          <Picture
            photo={photo}
            language={language}
            className={theme.photo(photo)}
            priority={first ? (place === 0 ? 'first' : 'eager') : undefined}
          />
        ))}
      </div>
      {first && <Masthead className={mastheadClass(scene)} />}
    </section>
  );
}

/**
 * Over a cover photo the name takes the side away from the focus point, and lets dark hair
 * pass in front of it on a light paper.
 */
function mastheadClass({ series, photos, layout }: Scene): string {
  if (layout !== 'cover') return 'masthead-left';
  const side = (photos[0]?.focus.x ?? 50) < 50 ? 'masthead-right' : 'masthead-left';
  return isLight(series.paper) ? `${side} multiply` : side;
}

/** The name, very large. It repeats the heading of the page, so it is hidden from readers. */
function Masthead({ className }: { className: string }) {
  return (
    <p class={`masthead ${className}`} aria-hidden="true">
      {`${NAME_PARTS[0]} `}
      <br />
      {NAME_PARTS[1]}
    </p>
  );
}

/** The name, the credits of the series on show and the navigation. */
function HomeBar({ view, scenes }: { view: SiteView; scenes: readonly Scene[] }) {
  const { language, theme } = view;
  const [first] = scenes;
  const ink = first
    ? theme.ink(first.series.ink, photoLook(first.series, first.photos[0]).ink)
    : '';
  return (
    <footer class={`bar ${ink}`}>
      <h1>
        <a href={localisedPath(language, '/')}>{NAME}</a>
      </h1>
      <div class="bar-credits">
        {scenes.map(({ series }, index) => (
          <p data-credits={series.slug} hidden={index > 0}>
            <CreditSummary series={series} language={language} />
          </p>
        ))}
      </div>
      <Nav
        view={view}
        extra={
          first && (
            <a href={seriesUrl(language, first.series.slug)} data-this-series>
              {WORDS[language].thisSeries}
            </a>
          )
        }
      />
    </footer>
  );
}
