/** The answers to a request: a page, a move to where a save shows, or a refusal. */
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { adminDocument } from './document';
import { WORDS } from './words';
import { viewOf, type AdminAssets, type AdminContext, type AdminView } from './view';

/** Renders a page with the view of this response. */
export function show(
  c: AdminContext,
  assets: AdminAssets,
  title: string,
  body: (view: AdminView) => { toString(): string },
  status: ContentfulStatusCode = 200,
) {
  const view = viewOf(c, assets);
  return c.html(adminDocument(view, title, body(view)), status);
}

/** After a change: a GET of the page, so reloading it sends nothing again. */
export const redirect = (c: AdminContext, address: string) => c.redirect(address, 303);

/** Where a save of a section leads: back to it, with a word that it is saved. */
export const savedAt = (page: string, what: string, anchor = what): string =>
  `${page}?saved=${what}#${anchor}`;

export function Saved({ when }: { when: boolean }) {
  return when ? (
    <p class="saved" role="status">
      {WORDS.saved}
    </p>
  ) : null;
}
