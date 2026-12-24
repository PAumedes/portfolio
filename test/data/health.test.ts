import { reset } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { describe, expect, it, vi } from 'vitest';
import { databaseAnswers } from '../../src/data/health';
import { freshDatabase } from '../support/database';

describe('databaseAnswers', () => {
  it('is true for a migrated database', async () => {
    expect(await databaseAnswers(await freshDatabase())).toBe(true);
  });

  it('is false for a database without the schema', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await reset();

    expect(await databaseAnswers(env.DB)).toBe(false);
  });

  it('is false, without throwing, when the database cannot be queried', async () => {
    const broken = {
      prepare: () => {
        throw new Error('D1 is down');
      },
    } as unknown as D1Database;

    expect(await databaseAnswers(broken)).toBe(false);
  });
});
