import type { StoredPerson } from '../../data/rows';
import { TextField, type Form } from '../fields';
import { Saved } from '../respond';
import { WORDS } from '../words';

type Counted = StoredPerson & { readonly seriesCount: number };

export function PeopleList(props: { people: readonly Counted[]; saved: string | undefined }) {
  const { people, saved } = props;
  const words = WORDS.person;
  return (
    <main>
      <h1>{WORDS.people}</h1>
      {saved === 'deleted' && (
        <p class="saved" role="status">
          {words.deleted}
        </p>
      )}
      {people.length === 0 && <p>{words.none}</p>}
      <ul class="people">
        {people.map(({ id, name, seriesCount }) => (
          <li>
            <a href={`/admin/people/${id}`}>{name}</a> <span>{WORDS.seriesCount(seriesCount)}</span>
          </li>
        ))}
      </ul>
    </main>
  );
}

export function PersonPage(props: {
  person: Counted;
  form: Form;
  saved: string | undefined;
  problem?: string | undefined;
}) {
  const { person, form, saved, problem } = props;
  const words = WORDS.person;
  return (
    <main>
      <h1>{person.name}</h1>
      <Saved when={saved === 'person'} />
      <p>
        <a href="/admin/people">{words.all}</a>
      </p>
      <form method="post" action={`/admin/people/${person.id}`}>
        <TextField form={form} name="name" label={words.name} stored={person.name} />
        <TextField form={form} name="slug" label={words.slug} stored={person.slug} />
        <TextField form={form} name="url" label={words.url} stored={person.url ?? ''} />
        <button class="primary">{words.save}</button>
      </form>
      <section class="danger" aria-labelledby="delete-heading">
        <h2 id="delete-heading">{words.remove}</h2>
        {problem && <p class="error">{problem}</p>}
        {person.seriesCount > 0 ? (
          <p>{words.credited(person.seriesCount)}</p>
        ) : (
          <details>
            <summary>{words.remove}</summary>
            <form method="post" action={`/admin/people/${person.id}/delete`}>
              <button>{words.confirmRemove(person.name)}</button>
            </form>
          </details>
        )}
      </section>
    </main>
  );
}
