import { isCount } from './number';
import { fail, ok, type Result } from './result';

/** The point of a photo that stays visible when it is cropped, in percent from the top left. */
export interface Focus {
  readonly x: number;
  readonly y: number;
}

export const CENTRE: Focus = { x: 50, y: 50 };

export function createFocus(x: number, y: number): Result<Focus> {
  const inside = [x, y].every((value) => isCount(value) && value <= 100);
  return inside ? ok({ x, y }) : fail('A focus point is two whole percentages from 0 to 100');
}
