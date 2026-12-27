/**
 * Scales the preview in the editor to the width there is. The stylesheet gives it a size that
 * fits without the script; --scale here makes the most of the room.
 */

/** Larger than this it says no more, and pushes what follows off the screen. */
const MOST = 0.75;
/** The rule around the screen, on both sides. */
const RULE = 2;

export function fitPreview(): void {
  const fit = (box: Element, width: number) => {
    const frame = box.querySelector('iframe');
    if (!frame || width === 0) return;
    const scale = Math.min(MOST, (width - RULE) / frame.offsetWidth);
    (box as HTMLElement).style.setProperty('--scale', String(scale));
  };
  const observer = new ResizeObserver((entries) => {
    for (const { target, contentRect } of entries) fit(target, contentRect.width);
  });
  const watch = () => {
    observer.disconnect();
    for (const box of document.querySelectorAll('.home-preview')) observer.observe(box);
  };
  watch();
  // An upload takes the preview anew.
  document.addEventListener('refreshed', watch);
}
