/** One place earlier or later. */
export type Step = -1 | 1;

/** The list with `item` one step along, or as it was where it cannot go. */
export function moved<T>(list: readonly T[], item: T, by: Step): T[] {
  const from = list.indexOf(item);
  const to = from + by;
  const result = [...list];
  const other = result[to];
  if (from >= 0 && other !== undefined) {
    result[to] = item;
    result[from] = other;
  }
  return result;
}
