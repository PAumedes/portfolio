/**
 * The swatch wall on a touch screen: with no pointer to do it, plain tiles develop as they
 * scroll into view. This runs in the head, so the tiles are never seen developed first.
 */
document.documentElement.classList.add('js');

document.addEventListener('DOMContentLoaded', () => {
  const observer = new IntersectionObserver(
    (entries) => {
      for (const { isIntersecting, target } of entries) {
        if (!isIntersecting) continue;
        target.classList.add('seen');
        observer.unobserve(target);
      }
    },
    { threshold: 0.6 },
  );
  for (const tile of document.querySelectorAll('.tile:not(.developed)')) observer.observe(tile);
});
