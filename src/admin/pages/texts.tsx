import type { Settings } from '../../domain/settings';
import { TextArea, TextField, type Form } from '../fields';
import { Saved } from '../respond';
import { WORDS } from '../words';

export function TextsPage(props: { form: Form; settings: Settings; saved: string | undefined }) {
  const { form, settings, saved } = props;
  const words = WORDS.text;
  return (
    <main>
      <h1>{WORDS.texts}</h1>
      <Saved when={saved === 'texts'} />
      <p>{words.intro}</p>
      <form method="post" action="/admin/texts">
        <TextArea
          form={form}
          name="about_es"
          label={words.aboutEs}
          hint={words.aboutHint}
          stored={settings.about_es}
          lang="es"
        />
        <TextArea
          form={form}
          name="about_en"
          label={words.aboutEn}
          stored={settings.about_en}
          lang="en"
        />
        <TextField form={form} name="email" label={words.email} stored={settings.email} />
        <TextField
          form={form}
          name="instagram"
          label={words.instagram}
          stored={settings.instagram}
        />
        <button class="primary">{words.save}</button>
      </form>
    </main>
  );
}
