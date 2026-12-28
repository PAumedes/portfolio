/**
 * The paper rack of the home page. Without this script every segment is a link to its series;
 * with it, a plain click pulls the paper down instead.
 */
const rolls = [...document.querySelectorAll<HTMLAnchorElement>('[data-roll]')];
const scenes = [...document.querySelectorAll<HTMLElement>('[data-scene]')];

const sceneOf = (slug: string | undefined) => scenes.find((scene) => scene.dataset.scene === slug);

/** A modified click asks for a new tab or window, so it stays a link. */
const isPlain = (event: MouseEvent) =>
  event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

/** A drop and a little more, in milliseconds. */
const DOUBLE_CLICK_GRACE = 1500;
let droppedAt = -Infinity;

for (const roll of rolls) {
  // Pointing at a segment, or reaching it with the keyboard, is about to choose it.
  const approach = () => {
    fetchPhotos(sceneOf(roll.dataset.roll));
  };
  roll.addEventListener('pointerenter', approach);
  roll.addEventListener('focus', approach);
  roll.addEventListener('click', (event) => {
    // The second click of a double click is not a wish to follow the link of what it just chose.
    if (event.detail > 1 && performance.now() - droppedAt < DOUBLE_CLICK_GRACE) {
      event.preventDefault();
      return;
    }
    const scene = sceneOf(roll.dataset.roll);
    // The segment of the series on show leads to it.
    if (!scene || !isPlain(event) || roll.hasAttribute('aria-current')) return;
    event.preventDefault();
    pullDown(scene, roll);
  });
}

/**
 * Safe to call during a drop: the paper that was falling lands at once, under the new one.
 */
function pullDown(chosen: HTMLElement, roll: HTMLAnchorElement): void {
  const covered = scenes.find((scene) => scene.classList.contains('current'));
  show(chosen, roll, covered);
  // Reading the layout between the two changes lets the same paper drop again.
  chosen.getBoundingClientRect();
  chosen.classList.add('dropping');
  void land(chosen);
  droppedAt = performance.now();
  // Kept with this entry of the history, for coming back to it. The address stays.
  history.replaceState({ series: chosen.dataset.scene }, '');
}

/**
 * Drops the class once the drop is over, cancelled or never began, so that a change of screen,
 * which restarts the animations of a class, does not play the fade again.
 */
async function land(scene: HTMLElement): Promise<void> {
  const animations = scene.getAnimations({ subtree: true });
  await Promise.allSettled(animations.map((animation) => animation.finished));
  scene.classList.remove('dropping');
}

/** Puts a paper on show, over `covered` if it is to fall over it. */
function show(chosen: HTMLElement, roll: HTMLAnchorElement, covered?: HTMLElement): void {
  for (const scene of scenes) {
    scene.classList.toggle('current', scene === chosen);
    scene.classList.toggle('previous', scene === covered);
    scene.classList.remove('dropping');
    scene.inert = scene !== chosen;
  }
  awaitPhotos(chosen);
  describe(chosen, roll);
  fetchNext();
}

/** The series that was open when the visitor left this page. */
function restore(): void {
  const { series } = (history.state ?? {}) as { series?: string };
  const scene = sceneOf(series);
  const roll = rolls.find((one) => one.dataset.roll === series);
  if (!scene || !roll) return;
  // It is put back as it was left: nothing changes before the eyes, though Safari and Firefox
  // have painted the page by now. Reading the layout ends the time without transitions.
  bar?.style.setProperty('transition', 'none');
  show(scene, roll);
  // Nor does a photo wait to fade in: one they had may not count as arrived yet.
  for (const photo of scene.querySelectorAll('.late')) photo.classList.remove('late');
  bar?.getBoundingClientRect();
  bar?.style.removeProperty('transition');
}

/** The photos of a scene that are for this screen. The others are not displayed. */
const photosOf = (scene: HTMLElement) =>
  [...scene.querySelectorAll('img')].filter(
    (photo) => getComputedStyle(photo.parentElement ?? photo).display !== 'none',
  );

/**
 * A scene that is neither on show nor under the one on show is not displayed, so its lazy photos
 * are not fetched until asked for here.
 */
function fetchPhotos(scene: HTMLElement | undefined): void {
  for (const photo of scene ? photosOf(scene) : []) photo.loading = 'eager';
}

/** The next paper along is the likeliest choice, so its photo is fetched once there is time. */
function fetchNext(): void {
  const shown = scenes.findIndex((scene) => scene.classList.contains('current'));
  const run = () => {
    fetchPhotos(scenes[shown + 1]);
  };
  // Safari has no idle callback.
  if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(run);
  else setTimeout(run, 200);
}

/** A photo that has not arrived fades in when it does. */
function awaitPhotos(scene: HTMLElement): void {
  fetchPhotos(scene);
  for (const photo of photosOf(scene)) {
    if (photo.complete) continue;
    photo.classList.add('late');
    photo.addEventListener(
      'load',
      () => {
        photo.classList.remove('late');
      },
      { once: true },
    );
  }
}

/** Everything around the stage that names the series on show. */
function describe(scene: HTMLElement, roll: HTMLAnchorElement): void {
  const { scene: slug, ink = '', look = '' } = scene.dataset;
  for (const other of rolls) other.removeAttribute('aria-current');
  roll.setAttribute('aria-current', 'true');
  for (const credits of document.querySelectorAll<HTMLElement>('[data-credits]')) {
    credits.hidden = credits.dataset.credits !== slug;
  }
  document
    .querySelector('[data-this-series]')
    ?.setAttribute('href', roll.getAttribute('href') ?? '');
  const bar = document.querySelector('.bar');
  if (bar) bar.className = `bar ${ink}`;
  document.body.className = `home ${look}`;
  const announcement = document.querySelector('[data-announce]');
  if (announcement) announcement.textContent = scene.querySelector('h2')?.textContent ?? '';
}

/**
 * A column of credits shows whole or not at all: one that wrapped out of its row, reaches past
 * the side or is under the edge of its band is left out. Under a title it keeps its place; in the
 * bar it gives it up, so that those after it can still show, and where none does the category
 * stands in.
 */
function fitCredits(list: HTMLElement): void {
  // Until now the stylesheet shortened what could not fit.
  list.classList.add('fitted');
  const columns = [...list.querySelectorAll(':scope > :not(.fallback)')];
  for (const column of columns) column.classList.remove('left-out');
  const band = list.closest('.caption')?.getBoundingClientRect().bottom ?? Infinity;
  for (const column of columns) {
    const { right, bottom } = list.getBoundingClientRect();
    const box = column.getBoundingClientRect();
    // Half a pixel, for the fractions an engine lays out in.
    const cut = box.right > right + 0.5 || box.bottom > Math.min(bottom, band) + 0.5;
    column.classList.toggle('left-out', cut);
  }
  const none = columns.every((column) => column.classList.contains('left-out'));
  list.querySelector(':scope > .fallback')?.classList.toggle('stands-in', none);
}

const lists = [...document.querySelectorAll<HTMLElement>('.home dl.credits')];
const fitAll = () => {
  lists.forEach(fitCredits);
};
// Its size changes with the screen, the text, and when its series comes on show.
const fitting = new ResizeObserver(fitAll);
for (const list of lists) {
  fitting.observe(list);
  const band = list.closest('.caption');
  if (band) fitting.observe(band);
}
// The names are wider or narrower in their own font.
void document.fonts.ready.then(fitAll);

const floor = document.querySelector<HTMLElement>('.floor');
const bar = document.querySelector<HTMLElement>('.bar');
if (floor && bar) {
  new ResizeObserver(() => {
    floor.style.setProperty('--bar-measured', `${String(bar.offsetHeight)}px`);
  }).observe(bar);
}

// Last, once all that it calls is in place.
restore();
if (document.readyState === 'complete') fetchNext();
else window.addEventListener('load', fetchNext, { once: true });
