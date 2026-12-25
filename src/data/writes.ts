import { fail, ok, type Result } from '../domain/result';

/** The start of a SQLite message; a UNIQUE one may go on to name the columns. */
type Violation = `${'UNIQUE' | 'FOREIGN KEY' | 'NOT NULL'} constraint failed${string}`;

/**
 * Runs a write, turning the constraint violations a caller can expect into failed results.
 * Anything else is a real error and is thrown.
 */
export async function expecting<T>(
  messages: Partial<Record<Violation, string>>,
  write: () => Promise<Result<T>>,
): Promise<Result<T>> {
  try {
    return await write();
  } catch (error) {
    for (const [violation, message] of Object.entries(messages) as [string, string][]) {
      if (String(error).includes(violation)) return fail(message);
    }
    throw error;
  }
}

/** For an UPDATE or DELETE that ends in `RETURNING id`. */
export async function changingOne(
  statement: D1PreparedStatement,
  missing: string,
): Promise<Result<null>> {
  const row = await statement.first();
  return row ? ok(null) : fail(missing);
}

/** For an INSERT that ends in `RETURNING id`. */
export async function insertedId(statement: D1PreparedStatement): Promise<Result<number>> {
  const id = await statement.first<number>('id');
  if (id === null) throw new Error('The insert returned no id');
  return ok(id);
}
