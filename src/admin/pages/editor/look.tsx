import { openingPhotos } from '../../../domain/opening';
import { isUntouchedLook } from '../../../domain/own-look';
import { LAYOUTS, MAXIMUM_FEATHER, type Layout } from '../../../domain/series';
import { ColourField, NumberField, Problem } from '../../fields';
import { Contrast, smallestOf, Suggest } from '../../look-helpers';
import { PaperFields } from '../../paper-fields';
import { Saved } from '../../respond';
import { WORDS } from '../../words';
import { formOfSection, type SectionProps } from './editor';

export function LookSection({ state }: SectionProps) {
  const { series } = state;
  const form = formOfSection(state, 'look');
  const words = WORDS.look;
  const [cover] = openingPhotos(series.layout, series.photos);
  const photos = series.photos.map((photo, place) => ({
    url: smallestOf(photo),
    number: place + 1,
  }));
  const opening = series.photos.findIndex(({ id }) => id === cover?.id) + 1;
  return (
    <section
      id="look"
      aria-labelledby="look-heading"
      // The script gives a series its look from its first photos.
      data-own-look={
        series.photos.length === 0 && isUntouchedLook(series)
          ? `/admin/series/${series.id}/look`
          : undefined
      }
    >
      <h2 id="look-heading">{WORDS.editor.look}</h2>
      <Saved when={state.saved === 'look'} />
      <p class="saved" aria-live="polite" data-own-look-said></p>
      <form method="post" action={`/admin/series/${series.id}/look#look`} data-look>
        <fieldset class="layouts">
          <legend>{words.layout}</legend>
          {LAYOUTS.map((layout) => (
            <label>
              <input
                type="radio"
                name="layout"
                value={layout}
                checked={form.text('layout', series.layout) === layout}
              />
              <Drawing layout={layout} />
              <strong>{words.layouts[layout][0]}</strong>
              <span>{words.layouts[layout][1]}</span>
            </label>
          ))}
          <Problem form={form} name="layout" />
        </fieldset>
        <Suggest id="look-from" photos={photos} chosen={opening} />
        <PaperFields form={form} paper={series.paper} />
        <ColourField form={form} name="ink" label={words.ink} stored={series.ink} />
        <div class="feather">
          <NumberField
            form={form}
            name="feather"
            label={words.feather}
            hint={words.featherHint}
            stored={String(series.feather)}
            max={MAXIMUM_FEATHER}
          />
        </div>
        <Contrast ink={series.ink} paper={series.paper} />
        <div class="sample" data-sample hidden>
          <p>{series.title.en}</p>
          <span data-refresh="sample-photo">{cover && <img src={smallestOf(cover)} alt="" />}</span>
        </div>
        <button class="primary">{WORDS.editor.saveLook}</button>
      </form>
    </section>
  );
}

/** The photos of each layout on a screen 48 by 32, as blocks. */
const BLOCKS: Record<Layout, readonly (readonly [x: number, y: number, w: number, h: number])[]> = {
  cover: [[0, 0, 48, 32]],
  single: [[15, 4, 18, 28]],
  pair: [
    [3, 4, 20, 28],
    [25, 4, 20, 28],
  ],
  framed: [
    [15, 8, 15, 24],
    [32, 8, 16, 24],
  ],
};

function Drawing({ layout }: { layout: Layout }) {
  return (
    <svg class="drawing" viewBox="0 0 48 32" width="96" height="64" aria-hidden="true">
      <rect class="sheet" x="0.5" y="0.5" width="47" height="31" />
      {BLOCKS[layout].map(([x, y, width, height]) => (
        <rect x={x} y={y} width={width} height={height} />
      ))}
    </svg>
  );
}
