import type { Language } from '../domain/language';
import type { Series } from '../domain/series';
import type { Child } from 'hono/jsx';
import type { Theme } from './theme';
import { seriesUrl } from './urls';

/** A link to a series across the page, on its own paper. */
export function SeriesBand(props: {
  series: Series;
  language: Language;
  theme: Theme;
  className: string;
  children: Child;
}) {
  const { series, language, theme, className, children } = props;
  return (
    <a class={`band ${className} ${theme.look(series)}`} href={seriesUrl(language, series.slug)}>
      <span class="band-title">{series.title[language]}</span>
      <span>{children}</span>
    </a>
  );
}
