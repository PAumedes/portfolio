/** The about text in both languages, and the ways to get in touch. */
import type { SettingsRepository } from '../../data/settings';
import { contactOf } from '../../domain/contact';
import { MOST_CHARACTERS } from '../../domain/limits';
import { SETTING_KEYS, type Settings } from '../../domain/settings';
import type { Admin } from '../app';
import { Form, type Refused } from '../fields';
import { checkLengths } from '../lengths';
import { TextsPage } from '../pages/texts';
import { formOf } from '../request';
import { redirect, show } from '../respond';
import type { AdminAssets, AdminContext } from '../view';
import { WORDS } from '../words';

export interface TextServices {
  readonly settings: Pick<SettingsRepository, 'read' | 'write'>;
  readonly assets: AdminAssets;
}

export function addTextPages(admin: Admin, { settings, assets }: TextServices): void {
  const page = async (c: AdminContext, refused: Refused | null) => {
    const stored = await settings.read();
    const saved = c.req.query('saved');
    return show(
      c,
      assets,
      WORDS.texts,
      () => <TextsPage form={new Form('texts', refused)} settings={stored} saved={saved} />,
      refused ? 422 : 200,
    );
  };

  admin.get('/admin/texts', (c) => page(c, null));

  admin.post('/admin/texts', async (c) => {
    const values = await formOf(c);
    const typed = Object.fromEntries(
      SETTING_KEYS.map((key) => [key, values.get(key)?.trim() ?? '']),
    ) as Settings;
    const errors: Record<string, string> = {};
    // What the site could not show is refused here, rather than left out there without a word.
    const contact = contactOf(typed);
    if (typed.email && !contact.email) errors.email = WORDS.errors.email;
    if (typed.instagram && !contact.instagram) errors.instagram = WORDS.errors.instagram;
    const { about_es, about_en } = typed;
    checkLengths(errors, MOST_CHARACTERS.about, { about_es, about_en });
    if (Object.keys(errors).length > 0) return page(c, { values, errors });
    await settings.write(typed);
    return redirect(c, '/admin/texts?saved=texts');
  });
}
