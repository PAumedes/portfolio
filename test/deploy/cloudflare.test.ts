import { describe, expect, it } from 'vitest';
import { readBucket, readDatabaseId, takenDomains } from '../../scripts/deploy/cloudflare.ts';

const answer = (stdout: string, stderr = '', ok = true) => ({ ok, stdout, stderr });

describe('the database, as `wrangler d1 list --json` tells it', () => {
  const list = JSON.stringify([
    { uuid: 'other-id', name: 'portfolio-old' },
    { uuid: 'our-id', name: 'portfolio' },
  ]);

  it('is found by its whole name', () => {
    expect(readDatabaseId(answer(list), 'portfolio')).toBe('our-id');
    expect(readDatabaseId(answer('[]'), 'portfolio')).toBeNull();
  });

  it.each([
    answer('', 'Authentication error [code: 10000]', false),
    answer('no list here'),
    answer('{}'),
  ])('is not taken for missing when the list cannot be read (%o)', (failed) => {
    expect(() => readDatabaseId(failed, 'portfolio')).toThrow(/database/);
  });
});

describe('the photo store, as `wrangler r2 bucket list` tells it', () => {
  const list = `Listing buckets...
name:           portfolio-photos-test
creation_date:  2026-01-01T00:00:00.000Z

name:           \u001b[90mportfolio-photos\u001b[39m
creation_date:  2026-01-01T00:00:00.000Z
`;

  it('is found by its whole name', () => {
    expect(readBucket(answer(list), 'portfolio-photos')).toBe('present');
    expect(readBucket(answer('Listing buckets...\n'), 'portfolio-photos')).toBe('missing');
    expect(readBucket(answer(list), 'portfolio')).toBe('missing');
  });

  it('is unavailable while R2 is off', () => {
    const off = answer(
      '',
      'Please enable R2 through the Cloudflare Dashboard. [code: 10042]',
      false,
    );

    expect(readBucket(off, 'portfolio-photos')).toBe('unavailable');
  });

  it.each([answer('', 'Authentication error [code: 10000]', false), answer('something else')])(
    'is not taken for missing when the list cannot be read (%o)',
    (failed) => {
      expect(() => readBucket(failed, 'portfolio-photos')).toThrow(/photo store/);
    },
  );
});

describe('the domains that something else already answers on', () => {
  const HOSTS = ['a.invented.ar', 'www.a.invented.ar'];
  const attached = (hostname: string, service: string) => ({ hostname, service });

  it('are none when they are ours already, whatever DNS says', () => {
    const ours = HOSTS.map((host) => attached(host, 'portfolio'));

    expect(takenDomains(HOSTS, ours, 'portfolio', () => ['192.0.2.1'])).toEqual([]);
  });

  it('are none when nothing is there', () => {
    expect(takenDomains(HOSTS, [], 'portfolio', () => [])).toEqual([]);
  });

  it('include one with an address record that the Worker did not make', () => {
    const records = (host: string) => (host.startsWith('www.') ? ['192.0.2.1'] : []);

    expect(takenDomains(HOSTS, [], 'portfolio', records)).toEqual([
      'www.a.invented.ar has a DNS record already',
    ]);
  });

  it('include one that another Worker answers on', () => {
    const other = [attached('a.invented.ar', 'galleries')];

    expect(takenDomains(HOSTS, other, 'portfolio', () => [])).toEqual([
      'a.invented.ar is a domain of the Worker "galleries"',
    ]);
  });
});
