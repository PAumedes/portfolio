/** The parts of a page that a change by the script leaves behind, taken anew. */
import { number } from './dom';

/**
 * A list that is being put in order is never replaced: what is new in it joins at its end, and
 * what was moved or ticked on the page stays.
 */
function append(list: HTMLElement, part: HTMLElement, now: Element): void {
  const there = new Set(
    [...list.querySelectorAll<HTMLElement>(':scope > li')].map((item) => item.dataset.item),
  );
  // The layout the series has now, by which what opens is shown.
  const stored = now.querySelector<HTMLElement>('ol[data-append]')?.dataset.storedLayout;
  if (stored) list.dataset.storedLayout = stored;
  const added = [...now.querySelectorAll<HTMLElement>('ol[data-append] > li')]
    .filter((item) => !there.has(item.dataset.item))
    .map((item) => document.adoptNode(item));
  if (added.length === 0) return;
  list.append(...added);
  number(list);
  part.querySelector('[data-none]')?.remove();
  document.dispatchEvent(new CustomEvent('appended', { detail: added }));
}

/** Takes anew, one request after another, each part of the page that a new photo changes. */
function refresher(): () => Promise<void> {
  let last = Promise.resolve();
  const refresh = async () => {
    const answer = await fetch(location.pathname);
    if (!answer.ok) return;
    const fresh = new DOMParser().parseFromString(await answer.text(), 'text/html');
    for (const part of document.querySelectorAll<HTMLElement>('[data-refresh]')) {
      const now = fresh.querySelector(`[data-refresh="${part.dataset.refresh ?? ''}"]`);
      if (!now) continue;
      const list = part.querySelector<HTMLElement>('ol[data-append]');
      if (list) append(list, part, now);
      else part.replaceWith(document.adoptNode(now));
    }
    document.dispatchEvent(new Event('refreshed'));
    // The colours are looked at again, with the photos there now are.
    for (const form of document.querySelectorAll('[data-look]')) {
      form.dispatchEvent(new Event('input'));
    }
  };
  return () => {
    // A page that could not be read is left as it is: the photo is added all the same.
    last = last.then(refresh).catch(() => undefined);
    return last;
  };
}

export const refresh = refresher();
