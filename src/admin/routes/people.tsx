/** The people credited: their names, addresses and web links. */
import type { PeopleRepository } from '../../data/people';
import { MOST_CHARACTERS } from '../../domain/limits';
import { cleanName, personKey } from '../../domain/person';
import { parseSlug } from '../../domain/slug';
import { parseWebAddress } from '../../domain/web-address';
import type { Admin } from '../app';
import { Form, type Refused } from '../fields';
import { checkLengths } from '../lengths';
import { PeopleList, PersonPage } from '../pages/people';
import { formOf } from '../request';
import { redirect, show } from '../respond';
import type { AdminAssets, AdminContext } from '../view';
import { WORDS } from '../words';

export interface PeopleServices {
  readonly people: Pick<PeopleRepository, 'list' | 'update' | 'delete'>;
  readonly assets: AdminAssets;
}

export function addPeoplePages(admin: Admin, { people, assets }: PeopleServices): void {
  const path = '/admin/people/:id{[0-9]+}';

  /** Everyone, and the one the address names. */
  const read = async (c: AdminContext) => {
    const all = await people.list();
    return { all, person: all.find(({ id }) => id === Number(c.req.param('id'))) };
  };

  const page = async (c: AdminContext, refused: Refused | null, problem?: string) => {
    const { person } = await read(c);
    if (!person) return c.notFound();
    const saved = c.req.query('saved');
    return show(
      c,
      assets,
      person.name,
      () => (
        <PersonPage
          person={person}
          form={new Form('person', refused)}
          saved={saved}
          problem={problem}
        />
      ),
      refused || problem ? 422 : 200,
    );
  };

  admin.get('/admin/people', async (c) => {
    const all = await people.list();
    const saved = c.req.query('saved');
    return show(c, assets, WORDS.people, () => <PeopleList people={all} saved={saved} />);
  });

  admin.get(path, (c) => page(c, null));

  admin.post(path, async (c) => {
    const { all, person } = await read(c);
    if (!person) return c.notFound();
    const values = await formOf(c);
    const text = (name: string) => values.get(name)?.trim() ?? '';
    const [name, typed, url] = [cleanName(text('name')), text('slug'), text('url')];
    const errors: Record<string, string> = {};

    // A second person of the same name could not be told apart in a credit.
    const namesake = all.some(
      (other) => other.id !== person.id && personKey(other.name) === personKey(name),
    );
    if (!name) errors.name = WORDS.errors.name;
    else if (namesake) errors.name = WORDS.errors.namesake;
    checkLengths(errors, MOST_CHARACTERS.name, { name });
    const slug = parseSlug(typed);
    if (!slug.ok) errors.slug = WORDS.errors.slug;
    const link = parseWebAddress(url);
    if (!link.ok) errors.url = WORDS.errors.url;

    if (!slug.ok || !link.ok || errors.name) return page(c, { values, errors });
    const written = await people.update(person.id, { name, slug: slug.value, url: link.value });
    // The one thing the database can refuse is an address that is taken.
    if (!written.ok) {
      return page(c, { values, errors: { slug: WORDS.errors.personSlugTaken } });
    }
    return redirect(c, `/admin/people/${person.id}?saved=person`);
  });

  admin.post(`${path}/delete`, async (c) => {
    const { person } = await read(c);
    if (!person) return c.notFound();
    await formOf(c);
    const removed = await people.delete(person.id);
    return removed.ok
      ? redirect(c, '/admin/people?saved=deleted')
      : page(c, null, WORDS.person.credited(person.seriesCount));
  });
}
