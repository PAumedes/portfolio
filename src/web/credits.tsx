import { groupByRole, type Credit, type Role } from '../domain/credits';
import type { Language } from '../domain/language';
import type { Person } from '../domain/person';
import type { Series } from '../domain/series';
import { personUrl } from './urls';
import { WORDS } from './words';

export interface Credited extends Series {
  readonly credits: readonly Credit<Person>[];
}

/** Roles whose names need no label in a summary: "Model test. Ada, Invented Models". */
const UNLABELLED: readonly Role[] = ['model', 'agency'];

function lead({ category, publication }: Series, language: Language): string {
  const words = WORDS[language];
  const what = words.categories[category];
  return publication ? `${what} ${words.publicationFor} ${publication}` : what;
}

/** The credits of a series in a line or two, as runs of text and the people named in it. */
function summary(series: Credited, language: Language): (string | Person)[] {
  const named = groupByRole(series.credits).flatMap(({ role, people }, group) => {
    const label = UNLABELLED.includes(role) ? '' : WORDS[language].roles[role];
    const introduction = label && `${group === 0 ? label : label.toLowerCase()} `;
    return [
      group === 0 ? ' ' : ', ',
      introduction,
      ...people.flatMap((person, index) => (index > 0 ? [', ', person] : [person])),
    ];
  });
  // A full stop only where names follow.
  const stop = named.length > 0 ? '.' : '';
  return [`${lead(series, language)}${stop}`, ...named];
}

export function creditSummaryText(series: Credited, language: Language): string {
  return summary(series, language)
    .map((part) => (typeof part === 'string' ? part : part.name))
    .join('');
}

/** The summary with a link for every name. */
export function CreditSummary({ series, language }: { series: Credited; language: Language }) {
  return (
    <>
      {summary(series, language).map((part) =>
        typeof part === 'string' ? part : <PersonName person={part} language={language} />,
      )}
    </>
  );
}

function PersonName({ person, language }: { person: Person; language: Language }) {
  return <a href={personUrl(language, person.slug)}>{person.name}</a>;
}

/** Every credit, role by role. Nothing at all when there is nothing to say. */
export function CreditList({ series, language }: { series: Credited; language: Language }) {
  const words = WORDS[language];
  const groups = groupByRole(series.credits);
  if (groups.length === 0 && !series.publication) return null;
  return (
    <dl class="credits">
      {groups.map(({ role, people }) => (
        <>
          <dt>{words.roles[role]}</dt>
          <dd>
            {people.map((person, index) => (
              <>
                {index > 0 ? ', ' : ''}
                <PersonName person={person} language={language} />
              </>
            ))}
          </dd>
        </>
      ))}
      {series.publication && (
        <>
          <dt>{words.publication}</dt>
          <dd>{series.publication}</dd>
        </>
      )}
    </dl>
  );
}
