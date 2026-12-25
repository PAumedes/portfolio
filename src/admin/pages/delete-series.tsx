import type { StoredSeries } from '../../data/rows';
import { seriesUrl } from '../../web/urls';
import { WORDS } from '../words';

export function DeleteSeries({ series }: { series: StoredSeries }) {
  const words = WORDS.remove;
  return (
    <main>
      <h1>{words.heading(series.title.en)}</h1>
      <p>{words.lose}</p>
      <ul>
        <li>{words.photos(series.photos.length)}</li>
        <li>{words.credits(series.credits.length)}</li>
        <li>{words.page(seriesUrl('es', series.slug))}</li>
      </ul>
      <p>
        <a class="button" href={`/admin/series/${series.id}`}>
          {words.keep}
        </a>
      </p>
      <form class="danger" method="post" action={`/admin/series/${series.id}/delete`}>
        <button>{words.confirm}</button>
      </form>
    </main>
  );
}
