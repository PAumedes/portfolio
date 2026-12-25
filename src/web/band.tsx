import type { Series } from '../domain/series';
import type { Child } from 'hono/jsx';
import type { View } from './view';
import { seriesUrl } from './urls';

/** A link to a series across the page, on its own paper. */
export function SeriesBand(props: {
  series: Series;
  view: View;
  className: string;
  children: Child;
}) {
  const { series, view, className, children } = props;
  const { language, theme, addresses } = view;
  return (
    <a
      class={`band ${className} ${theme.look(series)}`}
      href={addresses.page(seriesUrl(language, series.slug))}
    >
      <span class="band-title">{series.title[language]}</span>
      <span>{children}</span>
    </a>
  );
}
