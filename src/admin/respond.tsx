/** The answers to a request: a page, a move to where a save shows, or a refusal. */
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { adminDocument, type PageOptions } from './document';
import { WORDS } from './words';
import { viewOf, type AdminAssets, type AdminContext, type AdminView } from './view';

/** Renders a page with the view of this response. */
export function show(
  c: AdminContext,
  assets: AdminAssets,
  title: string,
  body: (view: AdminView) => { toString(): string },
  status: ContentfulStatusCode = 200,
  options: PageOptions = {},
) {
  const view = viewOf(c, assets);
  return c.html(adminDocument(view, title, body(view), options), status);
}

/** After a change: a GET of the page, so reloading it sends nothing again. */
export const redirect = (c: AdminContext, address: string) => c.redirect(address, 303);

/** Where a save of a section leads: back to it, with a word that it is saved. */
export const savedAt = (page: string, what: string, anchor = what): string =>
  `${page}?saved=${what}#${anchor}`;

/**
 * The answer to a new order: JSON to the script that dragged, and to a form a move to where it
 * shows, or `refused`.
 */
export function ordered<T extends Response | Promise<Response>>(
  c: AdminContext,
  done: boolean,
  to: string,
  refused: () => T,
) {
  if (c.req.header('Accept')?.includes('application/json')) {
    return done ? c.json({ ok: true }) : c.json({ error: WORDS.errors.order }, 422);
  }
  return done ? redirect(c, to) : refused();
}

export function Saved({ when }: { when: boolean }) {
  return when ? (
    <p class="saved" role="status">
      {WORDS.saved}
    </p>
  ) : null;
}
