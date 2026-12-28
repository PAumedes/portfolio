import type { StoredPerson, StoredSeries } from '../../data/rows';
import { groupByRole } from '../../domain/credits';
import { SeriesBand } from '../band';
import { rolesTogether } from '../credits';
import { htmlDocument, pageTitle } from '../document';
import { SiteHeader } from '../nav';
import { shareImage } from '../share';
import type { SiteView } from '../view';
import { WORDS } from '../words';

export function personPage(view: SiteView, person: StoredPerson, series: readonly StoredSeries[]) {
  const { language } = view;
  const words = WORDS[language];

  /** "Model and makeup": what this person did in one series. */
  const part = (one: StoredSeries) => {
    const theirs = one.credits.filter((credit) => credit.person.slug === person.slug);
    return rolesTogether(
      groupByRole(theirs).map(({ role }) => role),
      language,
    );
  };

  return htmlDocument(
    view,
    {
      title: pageTitle(person.name),
      description: words.seriesWith(person.name),
      image: shareImage(series[0], language),
      className: 'person',
    },
    <>
      <SiteHeader view={view} />
      <main>
        <div class="prose">
          <h1>{person.name}</h1>
          {person.url && (
            <p>
              <a href={person.url} rel="noopener">
                {person.url.replace(/^https?:\/\/(www\.)?|\/$/gi, '')}
              </a>
            </p>
          )}
        </div>
        <ul class="bands">
          {series.map((one) => (
            <li>
              <SeriesBand series={one} view={view} className="appearance">
                {part(one)}
              </SeriesBand>
            </li>
          ))}
        </ul>
      </main>
    </>,
  );
}
