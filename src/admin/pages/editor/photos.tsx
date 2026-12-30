/**
 * The contact sheet: each photo a box to tick, to open the series with it, and a link to its own
 * page. The order of the sheet is the order the form sends.
 */
import { openingPhotos, phonePhoto } from '../../../domain/opening';
import { isLandscape } from '../../../domain/photo';
import { widthsFor } from '../../../domain/sizes';
import { isComplete } from '../../../domain/text';
import { Problem } from '../../fields';
import { photoUrl } from '../../files';
import { WORDS } from '../../words';
import type { SectionProps } from './editor';

type Shot = SectionProps['state']['drafted']['photos'][number];

/**
 * The sheet as it is to be shown: the photos in the order typed, those ticked, and the mark of
 * each that opens the series. A photo the form did not know is ticked as it would be by itself.
 */
function sheetOf({ series, drafted, typed }: SectionProps['state']) {
  const opening = openingPhotos(drafted.layout, drafted.photos).map(({ id }) => id);
  const byItself = openingPhotos(series.layout, series.photos).map(({ id }) => id);
  if (!typed) return { photos: series.photos, ticked: new Set(byItself), opening };
  const known = new Set(typed.values.getAll('photo').map(Number));
  const ticked = typed.values.getAll('opens').map(Number);
  return {
    photos: drafted.photos,
    ticked: new Set([...ticked, ...byItself.filter((id) => !known.has(id))]),
    opening,
  };
}

export function PhotosSection({ state, form }: SectionProps) {
  const { series, saved, typed } = state;
  const words = WORDS.photos;
  const { photos, ticked, opening } = sheetOf(state);
  const { layout, photos: drafted } = state.drafted;
  const phone = phonePhoto(openingPhotos(layout, drafted), drafted);
  const chosen = photos.find((photo) => photo.onPhone)?.id;
  return (
    <section id="photos" data-panel="photos" aria-labelledby="photos-heading">
      <h2 id="photos-heading">{WORDS.editor.photos}</h2>
      {saved === 'emptied' && (
        <p class="saved" role="status">
          {words.emptied}
        </p>
      )}
      <Problem form={form} name="publish" />
      {/* The script builds the upload here. */}
      <div class="upload" data-upload={`/admin/series/${series.id}/photos`}>
        <noscript>
          <p>{words.needsScript}</p>
        </noscript>
      </div>
      {/* While the switch shows, it says what a tap does: the script keeps to the order here. */}
      <p class="hint">
        {words.addedAtOnce}
        <span data-with-switch hidden>
          {' '}
          {words.drag}
        </span>
      </p>
      <p class="hint" data-tap-hint>
        {words.hint}
      </p>
      {/* The script writes here the order in which the openings were tapped. */}
      <input
        type="hidden"
        name="openingOrder"
        value={typed?.values.get('openingOrder') ?? ''}
        data-opening-order
      />
      {/* The script says here that it tells of every tap. */}
      <input type="hidden" name="tapsTold" value="" data-taps-told />
      <PhoneChoice phone={phone} chosen={chosen} vertical={!drafted.every(isLandscape)} />
      <div data-refresh="sheet">
        {photos.length === 0 && <p data-none>{words.none}</p>}
        <ol class="sheet" id="sheet" data-reorder="" data-append data-stored-layout={series.layout}>
          {photos.map((photo, place) => (
            <Frame
              photo={photo}
              stored={series.photos.find(({ id }) => id === photo.id)?.homePosition ?? null}
              number={place + 1}
              ticked={ticked.has(photo.id)}
              mark={opening.indexOf(photo.id)}
              phone={{
                offered: phone !== undefined,
                shown: photo.id === phone?.id,
                chosen: photo.id === chosen,
              }}
            />
          ))}
        </ol>
      </div>
    </section>
  );
}

/**
 * What phones open with, where the first photo is a horizontal one. It is there, put away,
 * where it is not, for the script to bring out; what it holds is sent either way.
 */
function PhoneChoice(props: {
  phone: Shot | undefined;
  chosen: number | undefined;
  /** Whether the series has a vertical photo. */
  vertical: boolean;
}) {
  const { phone, chosen, vertical } = props;
  const words = WORDS.photos;
  // Theirs is cropped where it was chosen and is horizontal.
  const cropped = phone !== undefined && phone.id === chosen && isLandscape(phone);
  const line = cropped ? 'crop' : vertical ? 'why' : 'none';
  return (
    <div class="phone-choice" data-phone-choice hidden={!phone}>
      {/* The script brings it out: without it each photo has a box of its own. */}
      <div class="opens-on" data-opens-on hidden>
        <p id="opens-on">{words.opensOn}</p>
        <div role="group" aria-labelledby="opens-on">
          {(['computer', 'phone'] as const).map((device) => (
            <button type="button" data-device={device} aria-pressed={String(device === 'computer')}>
              {words[device]}
            </button>
          ))}
        </div>
      </div>
      {/* One of three lines. */}
      <p class="hint" data-phone-why="" hidden={line !== 'why'}>
        {words.phoneWhy}
      </p>
      <p class="hint" data-phone-none="" hidden={line !== 'none'}>
        {words.noVertical}
      </p>
      <p class="hint" data-phone-crop="" hidden={line !== 'crop'}>
        {words.cropped}{' '}
        <a href={phone && `/admin/photos/${phone.id}`} data-phone-crop-link>
          {words.choosePart}
        </a>
      </p>
      <label class="check on-phones">
        <input type="radio" name="onPhone" value="" checked={chosen === undefined} />
        {vertical ? words.firstVertical : words.automatic}
      </label>
      <span id="phone-again" hidden>
        {words.phoneAgain}
      </span>
    </div>
  );
}

interface FrameProps {
  readonly photo: Shot;
  readonly stored: number | null;
  readonly number: number;
  readonly ticked: boolean;
  readonly mark: number;
  readonly phone: {
    /** Whether there is a choice to make for phones. */
    readonly offered: boolean;
    /** Whether phones open the series with this one, chosen or not. */
    readonly shown: boolean;
    readonly chosen: boolean;
  };
}

function Frame({ photo, stored, number, ticked, mark, phone }: FrameProps) {
  const words = WORDS.photos;
  // What tells the buttons of one photo from those of another, however the sheet is put in order.
  const named = `photo-${photo.id}-number`;
  const marked = `photo-${photo.id}-mark`;
  const onPhones = `photo-${photo.id}-phone`;
  return (
    // Its mark as stored: the script says by it what would open the series.
    <li data-item={photo.id} data-home={stored ?? ''}>
      <input type="hidden" name="photo" value={String(photo.id)} />
      <div class="shot" data-handle>
        <label class="pick">
          <input
            type="checkbox"
            name="opens"
            value={String(photo.id)}
            checked={ticked}
            aria-describedby={`${named} ${marked} ${onPhones}`}
            data-opens
          />
          <span class="thumb">
            <img
              src={photoUrl(photo.storageKey, Math.min(...widthsFor(photo.width)))}
              width={photo.width}
              height={photo.height}
              alt=""
              loading="lazy"
              // The script crops around it: the server sends no style attributes.
              data-focus={`${photo.focus.x}% ${photo.focus.y}%`}
            />
            <span class="marks">
              <span class="mark" id={marked} aria-hidden="true" data-opens-mark>
                {mark < 0 ? '' : words.opensMark(mark)}
              </span>
              <span class="mark" id={onPhones} aria-hidden="true" data-phone-mark>
                {phone.shown ? words.phone : ''}
              </span>
            </span>
          </span>
          <span class="visually-hidden">{words.opensWith}</span>
        </label>
        {/* In place of the box, while taps choose for phones. */}
        <button
          type="button"
          class="choose-phone"
          aria-pressed={String(phone.chosen)}
          aria-describedby={`${named} ${onPhones}`}
          data-choose-phone
          hidden
        >
          <span class="visually-hidden">{words.showOnPhones}</span>
        </button>
      </div>
      <span class="about">
        <span class="number" id={named}>
          <span class="visually-hidden">{words.photo} </span>
          <span data-number>{number}</span>
        </span>{' '}
        {!isComplete(photo.alt) && <span class="mark">{words.noAlt}</span>}
      </span>
      <span class="moves">
        {(
          [
            ['earlier', words.earlierShort, words.earlier],
            ['later', words.laterShort, words.later],
          ] as const
        ).map(([action, label, name]) => (
          <button
            name="action"
            value={`${action}:${photo.id}`}
            formaction="#photos"
            aria-label={name}
            aria-describedby={named}
            data-move={action}
          >
            {label}
          </button>
        ))}
      </span>
      <a class="edit" href={`/admin/photos/${photo.id}`} aria-describedby={named} draggable="false">
        {words.edit}
      </a>
      <label class="check on-phones" hidden={!phone.offered}>
        <input
          type="radio"
          name="onPhone"
          value={String(photo.id)}
          checked={phone.chosen}
          aria-describedby={named}
        />
        {words.onPhones}
      </label>
    </li>
  );
}
