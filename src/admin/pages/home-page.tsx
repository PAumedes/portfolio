import type { StoredSeries } from '../../data/rows';
import { Saved } from '../respond';
import { State } from '../state';
import type { AdminView } from '../view';
import { WORDS } from '../words';

/** Above this many, the segments of the rack get too thin. */
const COMFORTABLE = 9;

export function HomePage(props: {
  view: AdminView;
  rack: readonly StoredSeries[];
  others: readonly StoredSeries[];
  saved: string | undefined;
  refused?: boolean;
}) {
  const { view, rack, others, saved, refused } = props;
  const words = WORDS.rack;
  return (
    <main class="list">
      <h1>{WORDS.homePage}</h1>
      <Saved when={saved === 'rack'} />
      {refused && (
        <p class="error" role="alert">
          {WORDS.errors.order}
        </p>
      )}
      <p>{words.intro}</p>
      {rack.length > COMFORTABLE && <p class="warning">{words.thin(rack.length)}</p>}
      {rack.length === 0 && <p>{words.empty}</p>}
      <ol class="strips" data-reorder="/admin/home/order">
        {rack.map((series) => (
          <Entry view={view} series={series} />
        ))}
      </ol>
      {others.length > 0 && (
        <form class="add" method="post" action="/admin/home/add">
          <div class="field">
            <label for="add-id">{words.addLabel}</label>
            <select id="add-id" name="id">
              {others.map((series) => (
                <option value={String(series.id)}>{series.title.en}</option>
              ))}
            </select>
          </div>
          <button class="primary">{words.add}</button>
        </form>
      )}
    </main>
  );
}

function Entry({ view, series }: { view: AdminView; series: StoredSeries }) {
  const title = series.title.en;
  const words = WORDS.rack;
  return (
    <li data-item={series.id}>
      <a class={`strip bare ${view.theme.look(series)}`} href={`/admin/series/${series.id}`}>
        <span class="strip-title">{title}</span>
        {!series.published && (
          <span class="strip-about">
            <State published={false} /> <span>{words.onceShown}</span>
          </span>
        )}
      </a>
      <form class="moves" method="post" action="/admin/home/move">
        <input type="hidden" name="id" value={String(series.id)} />
        <button name="by" value="-1" aria-label={WORDS.moveUpOf(title)}>
          {WORDS.moveUp}
        </button>
        <button name="by" value="1" aria-label={WORDS.moveDownOf(title)}>
          {WORDS.moveDown}
        </button>
        <button formaction="/admin/home/remove" aria-label={words.removeOf(title)}>
          {words.remove}
        </button>
      </form>
    </li>
  );
}
