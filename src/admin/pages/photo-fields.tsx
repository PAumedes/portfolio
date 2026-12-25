/** The fields of one photo: its place, descriptions, focus point and own title and colours. */
import type { StoredPhoto, StoredSeries } from '../../data/rows';
import {
  Checkbox,
  ColourField,
  Problem,
  RangeField,
  SelectField,
  TextField,
  type Form,
} from '../fields';
import { Contrast, smallestOf, Suggest } from '../look-helpers';
import { PaperFields } from '../paper-fields';
import { WORDS } from '../words';

/** The places in the opening: first, second, and any further one the photo already has. */
const openingOptions = (place: number | null) =>
  [null, 0, 1, ...(place !== null && place > 1 ? [place] : [])].map(
    (one) => [one === null ? '' : String(one), WORDS.photos.opening(one)] as const,
  );

export function PhotoFields(props: { form: Form; series: StoredSeries; photo: StoredPhoto }) {
  const { form, series, photo } = props;
  const place = series.photos.findIndex(({ id }) => id === photo.id);
  const words = WORDS.photos;
  const ownColours = photo.paper !== null || photo.ink !== null;
  const folded = ['title_es', 'title_en', 'colour0', 'ink', 'paper', 'direction'];
  return (
    <>
      <SelectField
        form={form}
        name="opening"
        label={words.opens}
        stored={photo.homePosition === null ? '' : String(photo.homePosition)}
        options={openingOptions(photo.homePosition)}
      />
      <TextField form={form} name="alt_es" label={words.altEs} stored={photo.alt.es} />
      <TextField form={form} name="alt_en" label={words.altEn} stored={photo.alt.en} />
      <fieldset class="focus">
        <legend>{words.focus}</legend>
        <p class="hint">{words.focusHint}</p>
        <RangeField form={form} name="focus_x" label={words.focusX} stored={photo.focus.x} />
        <RangeField form={form} name="focus_y" label={words.focusY} stored={photo.focus.y} />
        <Problem form={form} name="focus" />
      </fieldset>
      <Checkbox
        form={form}
        name="developed"
        label={words.developed}
        stored={photo.startsDeveloped}
      />
      <details class="own" open={folded.some((name) => form.error(name) !== undefined)}>
        <summary>{words.own}</summary>
        <p class="hint">{words.titleHint}</p>
        <TextField
          form={form}
          name="title_es"
          label={words.titleEs}
          stored={photo.title?.es ?? ''}
        />
        <TextField
          form={form}
          name="title_en"
          label={words.titleEn}
          stored={photo.title?.en ?? ''}
        />
        <Checkbox form={form} name="own_colours" label={words.ownColours} stored={ownColours} />
        <div class="own-colours">
          <Suggest
            id={form.idOf('from')}
            photos={[{ url: smallestOf(photo), number: place + 1 }]}
            chosen={place + 1}
          />
          <PaperFields form={form} paper={photo.paper ?? series.paper} />
          <ColourField
            form={form}
            name="ink"
            label={WORDS.look.ink}
            stored={photo.ink ?? series.ink}
          />
          <Contrast ink={photo.ink ?? series.ink} paper={photo.paper ?? series.paper} />
        </div>
      </details>
    </>
  );
}
