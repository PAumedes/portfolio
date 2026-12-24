import type { Result } from '../domain/result';

/** A stored row that the domain rejects. Only a bug or a hand edit of the database causes it. */
export class CorruptRecordError extends Error {
  override name = 'CorruptRecordError';
}

/** Unwraps a domain result for data that was valid when it was written. */
export function intact<T>(result: Result<T>, record: string): T {
  if (!result.ok) throw new CorruptRecordError(`Corrupt data in ${record}: ${result.error}`);
  return result.value;
}
