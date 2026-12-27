import type { StoredPhoto, StoredSeries } from '../../data/rows';
import { seriesPageLayout, type Row } from '../../domain/series-page';
import { SeriesBand } from '../band';
import { CreditList, creditSummaryText } from '../credits';
import { htmlDocument, pageTitle } from '../document';
import { longPageLook, photoLook } from '../looks';
import { SiteHeader } from '../nav';
import { Picture } from '../photo';
import { LEAD_SIZES, rowSizes } from '../photo-sizes';
import { shareImage } from '../share';
import type { SiteView } from '../view';
import { WORDS } from '../words';

export function seriesPage(view: SiteView, series: StoredSeries, next: StoredSeries | null) {
  const { language, theme } = view;
  const title = series.title[language];
  const { lead, rows } = seriesPageLayout(series.photos);
  // The title stands on the same backdrop as the photo beside it.
  const look = photoLook(series, lead ?? undefined);
  return htmlDocument(
    view,
    {
      title: pageTitle(title),
      description: creditSummaryText(series, language),
      image: shareImage(series, language),
      className: `series ${theme.look(longPageLook(look))}`,
    },
    <>
      <main>
        <div class={`series-head ${lead ? 'has-lead' : ''} ${theme.look(look)}`}>
          <div class="series-title">
            <SiteHeader view={view} />
            <div>
              <div class="series-name">
                <h1 class={`display ${theme.longestWord(title)}`}>{title}</h1>
              </div>
              <CreditList series={series} language={language} />
            </div>
          </div>
          {lead && (
            <Picture
              photo={lead}
              view={view}
              sizes={LEAD_SIZES}
              className={`lead ${theme.photo(lead)}`}
              priority="first"
            />
          )}
        </div>
        {rows.map((row, index) => (
          <PhotoRow view={view} series={series} row={row} first={!lead && index === 0} />
        ))}
        {next && (
          <SeriesBand series={next} view={view} className="next-series">
            {WORDS[language].nextSeries}
          </SeriesBand>
        )}
      </main>
    </>,
  );
}

function PhotoRow(props: {
  view: SiteView;
  series: StoredSeries;
  row: Row<StoredPhoto>;
  first: boolean;
}) {
  const { view, series, row, first } = props;
  // A photo alone on its row stands on its backdrop. The row is as tall as the photo, so a
  // gradient meets its edges.
  const own = row.kind === 'lone' ? view.theme.look(photoLook(series, row.photos[0])) : '';
  return (
    <div class={`row row-${row.kind} ${own}`}>
      {row.photos.map((photo) => (
        <Picture
          photo={photo}
          view={view}
          sizes={rowSizes(row.kind)}
          priority={first ? 'eager' : undefined}
        />
      ))}
    </div>
  );
}
