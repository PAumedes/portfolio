import { CATEGORIES } from '../../../domain/series';
import { Problem, TextField } from '../../fields';
import { WORDS } from '../../words';
import type { SectionProps } from './editor';

export function DetailsSection({ state, form }: SectionProps) {
  const { series } = state;
  const { fields, details } = WORDS;
  const ownEnglish = form.includes('own_en', '1', series.title.es !== series.title.en);
  const home = form.includes('home', '1', series.homePosition !== null);
  return (
    <section id="details" data-panel="details" aria-labelledby="details-heading">
      <h2 id="details-heading">{WORDS.editor.details}</h2>
      <div class="titles">
        <TextField form={form} name="title_es" label={details.title} stored={series.title.es} />
        {/* Beside each box, a field that says the box was there, as one unticked sends nothing. */}
        <input type="hidden" name="own_en" value="0" />
        <label class="check">
          <input type="checkbox" name="own_en" value="1" checked={ownEnglish} />
          {details.ownEnglish}
        </label>
        <div class="title-en">
          <TextField form={form} name="title_en" label={details.titleEn} stored={series.title.en} />
        </div>
      </div>
      <fieldset class="choices kinds">
        <legend>{details.kind}</legend>
        {CATEGORIES.map((category) => (
          <label class="check">
            <input
              type="radio"
              name="category"
              value={category}
              checked={form.text('category', series.category) === category}
              aria-invalid={form.error('category') ? 'true' : undefined}
            />
            {WORDS.categories[category]}
          </label>
        ))}
        <Problem form={form} name="category" />
      </fieldset>
      {/* The script shows it for an editorial alone; hidden, it is still sent as it is. */}
      <div data-magazine>
        <TextField
          form={form}
          name="publication"
          label={fields.publication}
          hint={fields.publicationHint}
          stored={series.publication ?? ''}
        />
      </div>
      <input type="hidden" name="home" value="0" />
      <label class="check">
        <input type="checkbox" name="home" value="1" checked={home} />
        {details.home}
      </label>
      <details class="address" open={form.error('slug') !== undefined}>
        <summary>{details.address}</summary>
        <TextField
          form={form}
          name="slug"
          label={fields.slug}
          stored={series.slug}
          hint={series.published ? fields.slugPublished : fields.slugHint}
        />
      </details>
      <div class="ends">
        {series.published ? (
          <>
            <button name="action" value="unpublish" aria-describedby="take-off-hint">
              {details.takeOff}
            </button>
            <p class="hint" id="take-off-hint">
              <span data-saves-too>{details.takeOffSaves} </span>
              {details.takeOffHint}
            </p>
          </>
        ) : (
          // For a narrow window without the script, whose bar holds Save alone.
          <button class="publish-narrow" name="action" value="publish">
            {WORDS.publishing.publish}
          </button>
        )}
        <a href={`/admin/series/${series.id}/delete`}>{WORDS.remove.link}</a>
      </div>
    </section>
  );
}
