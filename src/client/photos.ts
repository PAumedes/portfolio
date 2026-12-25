/** A photo that fails to load leaves its paper, not the sign of a broken image. */
document.addEventListener(
  'error',
  ({ target }) => {
    if (target instanceof HTMLImageElement) target.classList.add('failed');
  },
  // The errors of images do not bubble.
  true,
);
