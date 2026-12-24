import { env } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import { databaseAnswers } from '../../src/data/health';

describe('databaseAnswers', () => {
  it('is true for a working database', async () => {
    expect(await databaseAnswers(env.DB)).toBe(true);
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
