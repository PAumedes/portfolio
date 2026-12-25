import type { StoredPhoto, StoredSeries } from '../../../data/rows';
import { widthsFor } from '../../../domain/sizes';
import type { Form } from '../../fields';
import { photoUrl } from '../../files';
import { Saved } from '../../respond';
import type { AdminView } from '../../view';
import { WORDS } from '../../words';
import { PhotoFields } from '../photo-fields';
import { formOfSection, type SectionProps } from './editor';

export function PhotosSection({ view, state }: SectionProps) {
  const { series, saved } = state;
  const words = WORDS.photos;
  return (
    <section id="photos" aria-labelledby="photos-heading">
      <h2 id="photos-heading">{WORDS.editor.photos}</h2>
      <Saved when={saved === 'photos'} />
      {saved === 'emptied' && (
        <p class="saved" role="status">
          {words.emptied}
        </p>
      )}
      {/* The script builds the upload here. */}
      <div class="upload" data-upload={`/admin/series/${series.id}/photos`}>
        <noscript>
          <p>{words.needsScript}</p>
        </noscript>
      </div>
      {series.photos.length === 0 && <p>{words.none}</p>}
      <ol class="photos" data-reorder={`/admin/series/${series.id}/order`}>
        {series.photos.map((photo, place) => (
          <PhotoItem
            view={view}
            series={series}
            photo={photo}
            place={place}
            form={formOfSection(state, `photo-${photo.id}`)}
            saved={saved === `photo-${photo.id}`}
          />
        ))}
      </ol>
    </section>
  );
}

function PhotoItem(props: {
  view: AdminView;
  series: StoredSeries;
  photo: StoredPhoto;
  place: number;
  form: Form;
  saved: boolean;
}) {
  const { view, series, photo, place, form, saved } = props;
  const words = WORDS.photos;
  const action = `/admin/photos/${photo.id}`;
  const number = place + 1;
  const widths = widthsFor(photo.width);
  return (
    <li id={`photo-${photo.id}`} data-item={photo.id}>
      <h3>{words.heading(number)}</h3>
      <Saved when={saved} />
      <div class="frame" data-focus data-smallest={photoUrl(photo.storageKey, Math.min(...widths))}>
        <img
          class={view.theme.photo(photo)}
          src={photoUrl(photo.storageKey, Math.min(...widths))}
          width={photo.width}
          height={photo.height}
          alt={photo.alt.en}
          loading="lazy"
        />
      </div>
      <form class="moves" method="post" action={`${action}/move`}>
        <button
          name="by"
          value="-1"
          aria-label={WORDS.ofThing(words.earlier, words.heading(number))}
        >
          {words.earlier}
        </button>
        <button name="by" value="1" aria-label={WORDS.ofThing(words.later, words.heading(number))}>
          {words.later}
        </button>
      </form>
      <form method="post" action={`${action}#photo-${photo.id}`} data-photo>
        <PhotoFields form={form} series={series} photo={photo} />
        <button class="primary" aria-label={WORDS.ofThing(words.save, words.heading(number))}>
          {words.save}
        </button>
      </form>
      <details class="danger">
        <summary>{words.remove}</summary>
        <p>{words.removeWarning}</p>
        <form method="post" action={`${action}/delete`}>
          <button>{words.confirmRemove(number)}</button>
        </form>
      </details>
    </li>
  );
}
