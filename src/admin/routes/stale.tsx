/**
 * The addresses the editor posted to before it had one form. A page from before a deploy may
 * still send to them: nothing is written, and it is told to open the series again.
 */
import type { Admin } from '../app';
import { show } from '../respond';
import type { AdminAssets } from '../view';
import { WORDS } from '../words';

// `look/colours` is what the script of such a page sent for a series that was still white.
const FORMS = ['details', 'look', 'look/colours', 'credits', 'publish', 'unpublish'] as const;

export function addStaleAnswers(admin: Admin, assets: AdminAssets): void {
  const words = WORDS.stale;
  for (const form of FORMS) {
    admin.post(`/admin/series/:id{[0-9]+}/${form}`, (c) =>
      show(
        c,
        assets,
        words.heading,
        () => (
          <main>
            <h1>{words.heading}</h1>
            <p>{words.why}</p>
            <p>
              <a href={`/admin/series/${c.req.param('id')}`}>{words.open}</a>
            </p>
          </main>
        ),
        409,
      ),
    );
  }
  // The script of such a page sends a new order as it is dragged, and reads JSON.
  admin.post('/admin/series/:id{[0-9]+}/order', (c) => c.json({ error: words.order }, 409));
}
