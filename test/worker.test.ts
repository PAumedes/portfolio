import { exports } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';

describe('the Worker', () => {
  it('answers /health from the real database binding', async () => {
    const response = await exports.default.fetch('https://example.com/health');

    expect(await response.json()).toEqual({ status: 'ok' });
  });
});
