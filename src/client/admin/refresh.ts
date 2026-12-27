/** The parts of a page that a change by the script leaves behind, taken anew. */

/** Takes anew, one request after another, each part of the page that a new photo changes. */
function refresher(): () => Promise<void> {
  let last = Promise.resolve();
  const refresh = async () => {
    const answer = await fetch(location.pathname);
    if (!answer.ok) return;
    const fresh = new DOMParser().parseFromString(await answer.text(), 'text/html');
    for (const part of document.querySelectorAll<HTMLElement>('[data-refresh]')) {
      const now = fresh.querySelector(`[data-refresh="${part.dataset.refresh ?? ''}"]`);
      if (now) part.replaceWith(document.adoptNode(now));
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
