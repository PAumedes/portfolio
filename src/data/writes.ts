import { fail, ok, type Result } from '../domain/result';

type Constraint = 'UNIQUE' | 'FOREIGN KEY';

/**
 * Runs a write, turning the constraint violations a caller can expect into failed results.
 * Anything else is a real error and is thrown.
 */
export async function expecting<T>(
  messages: Partial<Record<Constraint, string>>,
  write: () => Promise<Result<T>>,
): Promise<Result<T>> {
  try {
    return await write();
  } catch (error) {
    for (const [constraint, message] of Object.entries(messages)) {
      if (String(error).includes(`${constraint} constraint failed`)) return fail(message);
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
