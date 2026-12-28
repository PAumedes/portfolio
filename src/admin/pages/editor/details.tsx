import { SelectField, TextField } from '../../fields';
import { Saved } from '../../respond';
import { WORDS } from '../../words';
import { CATEGORY_OPTIONS } from '../new-series';
import { formOfSection, type SectionProps } from './editor';

export function DetailsSection({ state }: SectionProps) {
  const { series } = state;
  const form = formOfSection(state, 'details');
  const { fields } = WORDS;
  return (
    <section id="details" aria-labelledby="details-heading">
      <h2 id="details-heading">{WORDS.editor.details}</h2>
      <Saved when={state.saved === 'details'} />
      <form method="post" action={`/admin/series/${series.id}/details#details`}>
        <TextField form={form} name="title_es" label={fields.titleEs} stored={series.title.es} />
        <TextField form={form} name="title_en" label={fields.titleEn} stored={series.title.en} />
        <SelectField
          form={form}
          name="category"
          label={fields.category}
          stored={series.category}
          options={CATEGORY_OPTIONS}
        />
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
        <TextField
          form={form}
          name="slug"
          label={fields.slug}
          stored={series.slug}
          hint={series.published ? fields.slugPublished : fields.slugHint}
        />
        <button class="primary">{WORDS.editor.saveDetails}</button>
      </form>
    </section>
  );
}
