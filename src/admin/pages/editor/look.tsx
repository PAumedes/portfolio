import { openingPhotos } from '../../../domain/opening';
import { isUntouchedLook } from '../../../domain/own-look';
import { MAXIMUM_FEATHER, type Layout } from '../../../domain/series';
import { ColourField, NumberField, Problem } from '../../fields';
import { HardToRead, Ratio, smallestOf, Suggest } from '../../look-helpers';
import { PaperFields } from '../../paper-fields';
import { WORDS } from '../../words';
import type { SectionProps } from './editor';
import { partOfField } from './warnings';

/** In the order they are offered. */
const LAYOUTS_SHOWN: readonly Layout[] = ['cover', 'pair', 'single', 'framed'];

export function LookSection({ view, state, form }: SectionProps) {
  const { series, drafted, typed } = state;
  const words = WORDS.look;
  const [cover] = openingPhotos(series.layout, series.photos);
  const photos = series.photos.map((photo, place) => ({
    url: smallestOf(photo),
    number: place + 1,
  }));
  const opening = series.photos.findIndex(({ id }) => id === cover?.id) + 1;
  // The address alone, or a new password, would not be found folded away.
  const open = Object.keys(typed?.errors ?? {}).some((field) => partOfField(field) === 'look');
  return (
    <section
      id="look"
      data-panel="look"
      aria-labelledby="look-heading"
      data-colours
      // The script gives a series its look from its first photos.
      data-own-look={
        series.photos.length === 0 && isUntouchedLook(series)
          ? `/admin/series/${series.id}/look`
          : undefined
      }
    >
      <h2 id="look-heading">{WORDS.editor.look}</h2>
      <p class="saved" aria-live="polite" data-own-look-said></p>
      <fieldset class="layouts">
        <legend>{words.layout}</legend>
        {LAYOUTS_SHOWN.map((layout) => (
          <label>
            <input
              type="radio"
              name="layout"
              value={layout}
              checked={form.text('layout', series.layout) === layout}
            />
            <span class="picture" data-layout-picture={layout}>
              <Drawing layout={layout} />
            </span>
            <strong>{words.layouts[layout][0]}</strong>
            <span class="fits">{words.layouts[layout][1]}</span>
          </label>
        ))}
        <Problem form={form} name="layout" />
      </fieldset>
      {/* The script offers the pairs of the opening photos here, the current one among them. */}
      <fieldset class="pairs" data-pairs>
        <legend>{words.pairs}</legend>
        <span class={`pair ${view.theme.look(drafted)}`} data-current-pair>
          <span aria-hidden="true">{words.specimen}</span>
          <span class="visually-hidden">{words.current}</span>
        </span>
      </fieldset>
      <HardToRead ink={drafted.ink} paper={drafted.paper} />
      <details class="own-colours-fold" open={open}>
        <summary>{words.own}</summary>
        <Suggest id="look-from" photos={photos} chosen={opening} />
        <PaperFields form={form} paper={series.paper} />
        <ColourField form={form} name="ink" label={words.ink} stored={series.ink} />
        <Ratio ink={drafted.ink} paper={drafted.paper} />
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
      </details>
    </section>
  );
}

/** The photos of each layout on a screen 48 by 26, as blocks. */
const BLOCKS: Record<Layout, readonly (readonly [x: number, y: number, w: number, h: number])[]> = {
  cover: [[0, 0, 48, 26]],
  single: [[16, 0, 16, 26]],
  pair: [
    [0, 0, 23.5, 26],
    [24.5, 0, 23.5, 26],
  ],
  framed: [
    [16, 4, 15, 22],
    [32, 4, 16, 22],
  ],
};

function Drawing({ layout }: { layout: Layout }) {
  return (
    <svg class="drawing" viewBox="0 0 48 26" width="96" height="52" aria-hidden="true">
      <rect class="sheet" x="0.5" y="0.5" width="47" height="25" />
      {BLOCKS[layout].map(([x, y, width, height]) => (
        <rect x={x} y={y} width={width} height={height} />
      ))}
    </svg>
  );
}
