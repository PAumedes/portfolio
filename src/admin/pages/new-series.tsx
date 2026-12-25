import { CATEGORIES } from '../../domain/series';
import { SelectField, TextField, type Form } from '../fields';
import { WORDS } from '../words';

export const CATEGORY_OPTIONS = CATEGORIES.map(
  (category) => [category, WORDS.categories[category]] as const,
);

export function NewSeries({ form }: { form: Form }) {
  const { create, fields } = WORDS;
  return (
    <main>
      <h1>{create.heading}</h1>
      <p>{create.intro}</p>
      <form method="post" action="/admin/series/new" data-once>
        <TextField form={form} name="title_es" label={fields.titleEs} stored="" />
        <TextField form={form} name="title_en" label={fields.titleEn} stored="" />
        <SelectField
          form={form}
          name="category"
          label={fields.category}
          stored="beauty"
          options={CATEGORY_OPTIONS}
        />
        <button class="primary">{create.submit}</button>
      </form>
    </main>
  );
}
