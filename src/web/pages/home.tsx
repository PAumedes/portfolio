import type { StoredPhoto, StoredSeries } from '../../data/rows';
import { localisedPath } from '../../domain/language';
import { isGraded, isLight } from '../../domain/paper';
import { openingOf, uprightPhoto, type Opening } from '../../domain/opening';
import type { Layout } from '../../domain/series';
import { CreditSummary } from '../credits';
import { htmlDocument, type ImagePreload } from '../document';
import { photoLook } from '../looks';
import { Nav, NAME_PARTS } from '../nav';
import { Picture, sourcesOf } from '../photo';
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

export function homePage(view: SiteView, rack: readonly StoredSeries[]) {
  const words = WORDS[view.language];
  const scenes = rack.flatMap((series) => {
    const opening = openingOf(series.layout, series.photos);
    const upright = opening && uprightPhoto(opening.photos, series.photos);
    return opening && upright ? [{ series, upright, ...opening }] : [];
  });
  const [first] = scenes;
  return htmlDocument(
    view,
    {
      title: `${NAME} · ${words.homeTitle}`,
      description: words.tagline,
      image: shareImage(rack[0], view.language),
      data: photographer(view),
      className: first ? `home ${view.theme.look(first.series)}` : 'home bare',
      script: { src: view.assets.rack, run: 'deferred' },
      preloads: first ? preloadsOf(view, first) : [],
    },
    <>
      {first && <Rack view={view} scenes={scenes} />}
      <div class="floor">
        {/* Before the scenes: it is at the top on phones, and the keyboard should find it first. */}
        <HomeBar view={view} scenes={scenes} />
        <main>
          {scenes.map((scene, index) => (
            <SceneView view={view} scene={scene} index={index} count={scenes.length} />
          ))}
          {!first && <Masthead className="masthead-left" />}
        </main>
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
          href={view.addresses.page(seriesUrl(language, series.slug))}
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
  const { series, photos, upright, layout } = scene;
  const first = index === 0;
  const uprightLook = photoLook(series, upright);
  const classes = [
    'scene',
    `layout-${layout}`,
    first ? 'first current' : '',
    theme.look(series, uprightLook),
    theme.segment(index, count),
    // The paper beside the photos, which the title must stay on, depends on their shape.
    ...photos.slice(0, 1).map((photo) => theme.photo(photo, upright)),
    theme.row(photos),
    theme.feather(series.feather),
    isGraded(series.paper) ? 'graded' : '',
    isGraded(uprightLook.paper) ? 'graded-upright' : '',
  ];
  return (
    <section
      class={classes.filter(Boolean).join(' ')}
      data-scene={series.slug}
      data-ink={theme.ink(series.ink, uprightLook.ink)}
      data-look={theme.look(series, uprightLook)}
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
        {shotsOf(scene, first).map(({ photo, sizes, wide, narrow }) => (
          // One element for each screen a photo is for. The other is not displayed, so it is
          // neither fetched nor read out.
          <picture class={[wide && 'for-wide', narrow && 'for-upright'].filter(Boolean).join(' ')}>
            <Picture
              photo={photo}
              view={view}
              sizes={sizes}
              className={theme.photo(photo)}
              // Only a photo that every screen shows can be asked for before the styles say.
              priority={
                first && wide && narrow ? (photo === upright ? 'first' : 'eager') : undefined
              }
            />
          </picture>
        ))}
      </div>
      {first && <Masthead className={mastheadClass(scene)} />}
    </section>
  );
}

/**
 * The photos of a scene: how large each is drawn, and whether it is for wide screens, upright
 * ones or both.
 */
function shotsOf({ photos, upright, layout }: Scene, first: boolean) {
  const shot = (photo: StoredPhoto, wide: boolean, narrow: boolean) => ({
    photo,
    sizes: homeSizes({ photo, layout, opening: photos, first }),
    wide,
    narrow,
  });
  const shots = photos.map((photo) => shot(photo, true, photo === upright));
  return photos.includes(upright) ? shots : [...shots, shot(upright, false, true)];
}

/**
 * The photos of the first paper that only some screens show. Their `img` is lazy, as the
 * styles decide which is displayed, so the head asks for each on its own screens. One that every
 * screen shows is eager already.
 */
function preloadsOf(view: SiteView, scene: Scene): ImagePreload[] {
  return shotsOf(scene, true)
    .filter(({ wide, narrow }) => !(wide && narrow))
    .map(({ photo, sizes, wide }) => ({
      srcset: sourcesOf(photo, view.addresses).srcset,
      sizes,
      media: wide ? WIDE : UPRIGHT,
    }));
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
  const ink = first ? theme.ink(first.series.ink, photoLook(first.series, first.upright).ink) : '';
  return (
    <header class={`bar ${ink}`}>
      <h1>
        <a href={view.addresses.page(localisedPath(language, '/'))}>{NAME}</a>
      </h1>
      <div class="bar-credits">
        {scenes.map(({ series, layout }, index) => (
          <div data-credits={series.slug} hidden={index > 0}>
            {/* Photos that reach the sides leave no paper for the title, so it comes here. */}
            {TITLE_IN_BAR.includes(layout) && (
              <strong class="bar-title">{series.title[language]}</strong>
            )}
            <p>
              <CreditSummary series={series} language={language} />
            </p>
          </div>
        ))}
      </div>
      <Nav
        view={view}
        extra={
          first && (
            <a href={view.addresses.page(seriesUrl(language, first.series.slug))} data-this-series>
              {WORDS[language].thisSeries}
            </a>
          )
        }
      />
    </header>
  );
}
