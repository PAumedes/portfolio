/** Whether a press on an item of a list is a drag, or something the browser should have. */

/** How long a finger rests on an item before it is picked up, in milliseconds. */
export const HOLD = 350;
/** How far a press moves, in pixels, and is still where it began. */
const SLACK = { touch: 10, other: 6 };

export function gesture(pointer: string, moved: number, held: number): 'wait' | 'drag' | 'scroll' {
  if (pointer !== 'touch') return moved > SLACK.other ? 'drag' : 'wait';
  if (held >= HOLD) return 'drag';
  return moved > SLACK.touch ? 'scroll' : 'wait';
}
