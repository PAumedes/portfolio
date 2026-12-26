import { describe, expect, it } from 'vitest';
import { deployConfig, readBaseConfig } from '../../scripts/deploy/config.ts';

describe('the configuration a deploy uses', () => {
  const base = readBaseConfig('wrangler.jsonc');
  const made = deployConfig(base, 'the-real-id');

  it('is the one of the repository with the database found and the domains of the site', () => {
    expect(made).toEqual({
      ...base,
      d1_databases: [{ ...base.d1_databases?.[0], database_id: 'the-real-id' }],
      routes: [
        { pattern: 'patricioaumedes.ar', custom_domain: true },
        { pattern: 'www.patricioaumedes.ar', custom_domain: true },
        { pattern: 'patricioaumedes.com.ar', custom_domain: true },
        { pattern: 'www.patricioaumedes.com.ar', custom_domain: true },
      ],
    });
  });

  it('answers on no other address, and keeps logs and the daily sweep', () => {
    expect(made).toMatchObject({
      workers_dev: false,
      preview_urls: false,
      observability: { enabled: true },
      triggers: { crons: ['23 6 * * *'] },
    });
  });

  it('leaves the one of the repository without domains, for a local server', () => {
    expect(base.routes).toBeUndefined();
    expect(base.route).toBeUndefined();
  });
});
