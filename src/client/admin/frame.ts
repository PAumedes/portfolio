/**
 * Scales the preview in the editor to the width there is. The stylesheet gives it a size that
 * fits without the script; --scale here makes the most of the room.
 */

/** Larger than this it says no more, and pushes what follows off the screen. */
const MOST = 0.6;
/** The rule around the screen, on both sides. */
const RULE = 2;

export function fitPreview(): void {
  const fit = (box: Element, width: number) => {
    const frame = box.querySelector('iframe');
    if (!frame || width === 0) return;
    const scale = String(Math.min(MOST, (width - RULE) / frame.offsetWidth));
    const { style } = box as HTMLElement;
    if (style.getPropertyValue('--scale') !== scale) style.setProperty('--scale', scale);
  };
  const observer = new ResizeObserver((entries) => {
    // The scale changes the height of what is observed, which within this report is an error of
    // the page: so in the next frame.
    requestAnimationFrame(() => {
      for (const { target, contentRect } of entries) fit(target, contentRect.width);
    });
  });
  const watch = () => {
    observer.disconnect();
    for (const box of document.querySelectorAll('.home-preview')) observer.observe(box);
  };
  watch();
  // An upload takes the preview anew.
  document.addEventListener('refreshed', watch);
}
