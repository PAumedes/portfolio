/**
 * The upload of the editor: files chosen or dropped, two at a time, each saying how far it is.
 * What an upload changes on the page is taken anew, so nothing typed is lost to a reload.
 */
import { WORDS } from '../../admin/words';
import { element } from './dom';
import { limiter, refusalOf, turns } from './queue';
import { createUpload, type Step } from './upload';

const AT_ONCE = 2;

const said = (step: Step): string => {
  const words = WORDS.uploader;
  switch (step.name) {
    case 'uploading':
      return words.uploading;
    case 'sizes':
      return words.sizes(step.number, step.total);
    case 'adding':
      return words.adding;
  }
};

/** Builds the upload of a page that has one, and says whether any is under way. */
export function uploads(): () => boolean {
  const container = document.querySelector<HTMLElement>('[data-upload]');
  const address = container?.dataset.upload;
  if (!container || !address) return () => false;

  const words = WORDS.uploader;
  const run = limiter(AT_ONCE);
  const takeTurn = turns();
  let busy = 0;
  let added = 0;
  const queue = element('ul');
  queue.className = 'queue';
  // Said aloud as photos join, rather than every step of each.
  const summary = element('p');
  summary.setAttribute('role', 'status');
  const count = () => {
    summary.textContent = queue.children.length ? words.added(added, queue.children.length) : '';
  };
  const refresh = refresher();

  const add = (file: File) => {
    const item = element('li');
    const status = element('span', words.waiting);
    const actions = element('span');
    actions.className = 'moves';
    const name = element('span', file.name);
    name.className = 'name';
    item.append(name, status, actions);
    queue.append(item);

    const button = (label: string, spoken: string, act: () => void) => {
      const made = element('button', label);
      made.type = 'button';
      made.setAttribute('aria-label', spoken);
      made.addEventListener('click', act);
      return made;
    };
    const fail = (why: string, ...buttons: HTMLElement[]) => {
      status.className = 'error';
      status.textContent = why;
      status.setAttribute('role', 'alert');
      actions.replaceChildren(...buttons);
    };

    const removeButton = (act: (button: HTMLButtonElement) => void) => {
      const made = button(words.remove, words.removeOf(file.name), () => {
        act(made);
      });
      return made;
    };
    const drop = () => {
      const rows = [...queue.children];
      const at = rows.indexOf(item);
      // The focus stays in the queue: the nearest row after this one, or else before it.
      const near = [...rows.slice(at + 1), ...rows.slice(0, at).reverse()];
      const next = near
        .map((row) => row.querySelector<HTMLElement>('button:last-child'))
        .find((button) => button !== null);
      item.remove();
      count();
      (next ?? container.querySelector<HTMLElement>('input[type=file]'))?.focus();
    };

    const refusal = refusalOf(file);
    if (refusal) {
      fail(words.refused[refusal], removeButton(drop));
      return;
    }

    const upload = createUpload({
      file,
      address,
      send: (to, init) => fetch(to, init),
    });
    /** The photo is in the series: says so on its row, and takes the sheet anew. */
    const joined = async (said: string) => {
      actions.replaceChildren();
      status.className = '';
      status.removeAttribute('role');
      status.textContent = said;
      added++;
      count();
      await refresh();
    };
    const offerAgain = (why: string) => {
      const retry = button(words.retry, words.retryOf(file.name), () => void start());
      fail(
        why,
        retry,
        removeButton((pressed) => void giveUp(pressed)),
      );
    };
    const giveUp = async (pressed: HTMLButtonElement) => {
      pressed.disabled = true;
      const result = await upload.discard();
      if (result === 'added') await joined(words.alreadyAdded);
      else if (result.ok) drop();
      else offerAgain(result.error);
    };
    const start = async () => {
      actions.replaceChildren();
      status.className = '';
      status.removeAttribute('role');
      status.textContent = words.waiting;
      const turn = takeTurn();
      busy++;
      try {
        const outcome = await run(() =>
          upload.run((step) => {
            status.textContent = said(step);
          }, turn.wait),
        );
        if (!outcome.ok) {
          offerAgain(outcome.error);
          return;
        }
        for (const warning of upload.warnings()) {
          const note = element('p', warning);
          note.className = 'note';
          item.append(note);
        }
        await joined(words.done);
      } finally {
        turn.done();
        busy--;
      }
    };
    void start();
  };

  container.replaceChildren(
    dropArea((files) => {
      for (const file of files) add(file);
      count();
    }),
    summary,
    queue,
  );
  return () => busy > 0;
}

function dropArea(take: (files: readonly File[]) => void): HTMLElement {
  const words = WORDS.uploader;
  const input = element('input');
  input.type = 'file';
  input.multiple = true;
  // Asked for as JPEG, a phone hands over a JPEG of a HEIC photo where it can.
  input.accept = 'image/jpeg';
  input.className = 'visually-hidden';
  input.addEventListener('change', () => {
    take([...(input.files ?? [])]);
    // So that choosing the same file again is a change.
    input.value = '';
  });

  const label = element('label', words.add);
  label.className = 'button';
  label.append(input);
  const area = element('div');
  area.className = 'drop';
  area.append(label, element('p', words.drop));

  // A file dropped beside the area would otherwise be opened in place of the editor.
  const carriesFiles = (event: DragEvent) => event.dataTransfer?.types.includes('Files') ?? false;
  window.addEventListener('dragover', (event) => {
    if (!carriesFiles(event)) return;
    event.preventDefault();
    area.classList.toggle('over', area.contains(event.target as Node));
  });
  window.addEventListener('drop', (event) => {
    if (!carriesFiles(event)) return;
    event.preventDefault();
    area.classList.remove('over');
    if (area.contains(event.target as Node)) take([...(event.dataTransfer?.files ?? [])]);
  });
  return area;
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
      if (now) part.replaceWith(document.adoptNode(now));
    }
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
