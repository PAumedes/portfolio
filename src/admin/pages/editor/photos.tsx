/** The contact sheet of a series: its photos small, in page order, each leading to its page. */
import type { StoredPhoto } from '../../../data/rows';
import { widthsFor } from '../../../domain/sizes';
import { isComplete } from '../../../domain/text';
import { photoUrl } from '../../files';
import { Saved } from '../../respond';
import { WORDS } from '../../words';
import type { SectionProps } from './editor';

export function PhotosSection({ state }: SectionProps) {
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
      <div data-refresh="sheet">
        {series.photos.length === 0 && <p>{words.none}</p>}
        <ol class="sheet" id="sheet" data-reorder={`/admin/series/${series.id}/order`}>
          {series.photos.map((photo, place) => (
            <Frame photo={photo} number={place + 1} />
          ))}
        </ol>
      </div>
    </section>
  );
}

function Frame({ photo, number }: { photo: StoredPhoto; number: number }) {
  const words = WORDS.photos;
  return (
    <li data-item={photo.id}>
      <a href={`/admin/photos/${photo.id}`}>
        <span class="thumb">
          <img
            src={photoUrl(photo.storageKey, Math.min(...widthsFor(photo.width)))}
            width={photo.width}
            height={photo.height}
            alt=""
            loading="lazy"
          />
        </span>
        <span class="number">
          <span class="visually-hidden">{words.photo} </span>
          <span data-number>{number}</span>
        </span>{' '}
        {photo.homePosition !== null && (
          <span class="mark">{words.home(photo.homePosition + 1)}</span>
        )}{' '}
        {!isComplete(photo.alt) && <span class="mark">{words.noAlt}</span>}
      </a>
    </li>
  );
}
