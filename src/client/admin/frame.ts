/**
 * Scales the preview in the editor to the room there is. The stylesheet gives it a size that
 * fits without the script; --scale here makes the most of the room.
 */

/** The rule around the screen, and the space above and below it. */
const RULE = 2;
const SPACE = 16;

export function fitPreview(): void {
  const fit = (stage: Element, width: number, height: number) => {
    const frame = stage.querySelector('iframe');
    if (!frame || width === 0 || height === 0) return;
    const room = [(width - RULE) / frame.offsetWidth, (height - RULE - SPACE) / frame.offsetHeight];
    const scale = String(Math.max(0, Math.min(1, ...room)));
    const { style } = stage as HTMLElement;
    if (style.getPropertyValue('--scale') !== scale) style.setProperty('--scale', scale);
  };
  const observer = new ResizeObserver((entries) => {
    // The scale changes what is observed, which within this report is an error of the page: so
    // in the next frame.
    requestAnimationFrame(() => {
      for (const { target } of entries) fit(target, target.clientWidth, target.clientHeight);
    });
  });
  const watch = () => {
    observer.disconnect();
    for (const stage of document.querySelectorAll('[data-preview-stage]')) observer.observe(stage);
  };
  watch();
  // An upload takes the preview anew, and another screen has another size.
  for (const name of ['refreshed', 'refit']) document.addEventListener(name, watch);
}
