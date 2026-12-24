import type { Result } from '../../src/domain/result';

export function valueOf<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(`Expected a value, got: ${result.error}`);
  return result.value;
}

export function errorOf(result: Result<unknown>): string {
  if (result.ok) throw new Error('Expected an error, got a value');
  return result.error;
}
