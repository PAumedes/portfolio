/** The focus point that a place on the screen is, on a photo shown in `box`. */
import type { Focus } from '../../domain/focus';

export function focusAt(
  point: { x: number; y: number },
  box: { left: number; top: number; width: number; height: number },
): Focus {
  const percent = (from: number, size: number) =>
    Math.min(100, Math.max(0, Math.round((from * 100) / size)));
  return {
    x: percent(point.x - box.left, box.width),
    y: percent(point.y - box.top, box.height),
  };
}
