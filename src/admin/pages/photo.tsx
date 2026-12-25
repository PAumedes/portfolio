/** One photo of a series: large, beside its fields and what can be done with it. */
import type { StoredPhoto, StoredSeries } from '../../data/rows';
import { widthsFor } from '../../domain/sizes';
import type { Form } from '../fields';
import { photoUrl } from '../files';
import { Saved } from '../respond';
import type { AdminView } from '../view';
import { WORDS } from '../words';
import { PhotoFields } from './photo-fields';

export function PhotoPage(props: {
  view: AdminView;
  series: StoredSeries;
  photo: StoredPhoto;
  form: Form;
  saved: boolean;
}) {
  const { view, series, photo, form, saved } = props;
  const words = WORDS.photos;
  const place = series.photos.findIndex(({ id }) => id === photo.id);
  const [before, after] = [series.photos[place - 1], series.photos[place + 1]];
  const action = `/admin/photos/${photo.id}`;
  const number = place + 1;
  const widths = widthsFor(photo.width);
  const url = (width: number) => photoUrl(photo.storageKey, width);
  return (
    <main class="photo">
      <header class={`band ${view.theme.look(series)}`}>
        <p>
          <a href={`/admin/series/${series.id}#photos`}>{words.all(series.title.en)}</a>
        </p>
        <h1>{words.of(number, series.photos.length)}</h1>
      </header>
      <nav class="steps" aria-label={WORDS.editor.photos}>
        {before && <a href={`/admin/photos/${before.id}`}>{words.previous}</a>}
        {after && (
          <a class="next" href={`/admin/photos/${after.id}`}>
            {words.next}
          </a>
        )}
      </nav>
      <Saved when={saved} />
      <div class="split">
        <div class="frame" data-focus data-smallest={url(Math.min(...widths))}>
          <img
            class={view.theme.photo(photo)}
            src={url(Math.min(...widths))}
            srcset={widths.map((width) => `${url(width)} ${width}w`).join(', ')}
            sizes="(width > 800px) 30rem, 100vw"
            width={photo.width}
            height={photo.height}
            alt={photo.alt.en}
          />
        </div>
        <div>
          <form class="moves" method="post" action={`${action}/move`}>
            <button name="by" value="-1">
              {words.earlier}
            </button>
            <button name="by" value="1">
              {words.later}
            </button>
          </form>
          <form method="post" action={action} data-photo>
            <PhotoFields form={form} series={series} photo={photo} />
            <button class="primary">{words.save}</button>
          </form>
          <details class="danger">
            <summary>{words.remove}</summary>
            <p>{words.removeWarning}</p>
            <form method="post" action={`${action}/delete`}>
              <button>{words.confirmRemove(number)}</button>
            </form>
          </details>
        </div>
      </div>
    </main>
  );
}
