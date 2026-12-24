import { fail, ok, type Result } from './result';

/** Checks that `input` is one of a fixed set of words. `what` names the set in the error. */
export function parseChoice<T extends string>(
  choices: readonly T[],
  input: string,
  what: string,
): Result<T> {
  const found = choices.find((choice) => choice === input);
  return found ? ok(found) : fail(`Unknown ${what} "${input}". Use one of: ${choices.join(', ')}`);
}
