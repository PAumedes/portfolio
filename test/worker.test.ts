import { exports } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { freshDatabase } from './support/database';

describe('the Worker', () => {
  beforeEach(async () => {
    await freshDatabase();
  });

  it('answers /health from the real database binding', async () => {
    const response = await exports.default.fetch('https://example.com/health');

    expect(await response.json()).toEqual({ status: 'ok' });
  });
});
