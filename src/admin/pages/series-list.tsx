import type { StoredSeries } from '../../data/rows';
import { openingPhotos } from '../../domain/opening';
import { photoUrl } from '../files';
import { widthsFor } from '../../domain/sizes';
import { Saved } from '../respond';
import { State } from '../state';
import type { AdminView } from '../view';
import { WORDS } from '../words';

export function SeriesList(props: {
  view: AdminView;
  all: readonly StoredSeries[];
  saved: string | undefined;
  refused?: boolean;
}) {
  const { view, all, saved, refused } = props;
  const words = WORDS.list;
  return (
    <main class="list">
      <h1>{words.heading}</h1>
      <Saved when={saved === 'order'} />
      {refused && (
        <p class="error" role="alert">
          {WORDS.errors.order}
        </p>
      )}
      {saved === 'deleted' && (
        <p class="saved" role="status">
          {words.deleted}
        </p>
      )}
      <p>
        <a class="button" href="/admin/series/new">
          {words.create}
        </a>
      </p>
      {all.length === 0 && <p>{words.none}</p>}
      <ol class="strips" data-reorder="/admin/series/order">
        {all.map((series) => (
          <Strip view={view} series={series} />
        ))}
      </ol>
    </main>
  );
}

function Strip({ view, series }: { view: AdminView; series: StoredSeries }) {
  const [cover] = openingPhotos(series.layout, series.photos);
  const title = series.title.en;
  return (
    <li data-item={series.id}>
      <a class={`strip ${view.theme.look(series)}`} href={`/admin/series/${series.id}`}>
        {cover ? (
          <img
            class={view.theme.photo(cover)}
            src={photoUrl(cover.storageKey, Math.min(...widthsFor(cover.width)))}
            width={cover.width}
            height={cover.height}
            alt=""
            loading="lazy"
          />
        ) : (
          <span class="no-cover"></span>
        )}
        <span class="strip-title">{title}</span>
        <span class="strip-about">
          <span>{WORDS.categories[series.category]}</span> <State published={series.published} />{' '}
          <span>{WORDS.photoCount(series.photos.length)}</span>
        </span>
      </a>
      <form class="moves" method="post" action="/admin/series/move">
        <input type="hidden" name="id" value={String(series.id)} />
        <button name="by" value="-1" aria-label={WORDS.moveUpOf(title)}>
          {WORDS.moveUp}
        </button>
        <button name="by" value="1" aria-label={WORDS.moveDownOf(title)}>
          {WORDS.moveDown}
        </button>
      </form>
    </li>
  );
}
