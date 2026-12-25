import { WORDS } from './words';

/** Whether a series is on the site. A draft stands out, in words and with an outline. */
export function State({ published }: { published: boolean }) {
  return published ? <span>{WORDS.published}</span> : <span class="draft">{WORDS.draft}</span>;
}
