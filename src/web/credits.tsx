/**
 * The credits of a series, set as a magazine sets them: a small column for each, the role over
 * the name. The same columns make the sentences that describe a series to search engines.
 */
import { groupByPeople, type Credit, type Role } from '../domain/credits';
import type { Language } from '../domain/language';
import type { Person } from '../domain/person';
import type { Series } from '../domain/series';
import { personUrl } from './urls';
import { WORDS } from './words';

export interface Credited extends Series {
  readonly credits: readonly Credit<Person>[];
}

interface Column {
  readonly label: string;
  readonly names: readonly (Person | string)[];
  /** A column that says what it is by itself, so its label is not in sight. */
  readonly bare?: boolean;
}

/** "Makeup, hair and styling": the roles that the same people had, as one label. */
export function rolesTogether(roles: readonly Role[], language: Language): string {
  const words = WORDS[language];
  const named = roles.map((role, index) =>
    index === 0 ? words.roles[role] : words.roles[role].toLowerCase(),
  );
  const last = named.pop() ?? '';
  return named.length > 0 ? `${named.join(', ')} ${words.and} ${last}` : last;
}

/** The people, or the category where there are none, and then where it was published. */
function columnsOf(series: Credited, language: Language): Column[] {
  const words = WORDS[language];
  const people = groupByPeople(series.credits).map(({ roles, people: names }) => ({
    label: rolesTogether(roles, language),
    names,
  }));
  const category = {
    label: words.category,
    names: [words.categories[series.category]],
    bare: true,
  };
  return [
    ...(people.length > 0 ? people : [category]),
    ...(series.publication ? [{ label: words.publishedIn, names: [series.publication] }] : []),
  ];
}

const nameOf = (one: Person | string) => (typeof one === 'string' ? one : one.name);

const sentence = (text: string) => (/[.!?…]$/.test(text) ? text : `${text}.`);

/** "Glitter. Model: Ada Invented. Makeup and hair: Bea Invented." */
export function creditSentences(series: Credited, language: Language): string {
  const said = columnsOf(series, language).map(({ label, names, bare }) => {
    const list = names.map(nameOf).join(', ');
    return bare ? list : `${label}: ${list}`;
  });
  return [series.title[language], ...said].map(sentence).join(' ');
}

/** The columns, with a link for every name of a person. */
export function Credits({ series, language }: { series: Credited; language: Language }) {
  return (
    <dl class="credits">
      {columnsOf(series, language).map(({ label, names, bare }) => (
        <div class={bare ? 'bare' : undefined}>
          <dt class={bare ? 'visually-hidden' : undefined}>{label}</dt>
          <dd>
            {names.map((one) => (
              <span>
                {typeof one === 'string' ? (
                  one
                ) : (
                  <a href={personUrl(language, one.slug)}>{one.name}</a>
                )}
              </span>
            ))}
          </dd>
        </div>
      ))}
    </dl>
  );
}
