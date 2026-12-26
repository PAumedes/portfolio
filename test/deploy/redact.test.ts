import { describe, expect, it } from 'vitest';
import { redact } from '../../scripts/deploy/redact.ts';

/** Put together here, so that the repository holds no address. */
const ADDRESS = ['someone.invented', 'example.com'].join('@');
const ID = '0123456789abcdef'.repeat(2);
const UUID = '11111111-2222-3333-4444-555555555555';

describe('what may be said in a public log', () => {
  it.each([
    ['an address', `Invite ${ADDRESS} first`, ADDRESS],
    ['an account id', `/accounts/${ID}/d1/database failed`, ID],
    ['the id of a database', `database_id ${UUID}`, UUID],
    ['a tag of Access', `aud ${ID}${ID}`, ID],
    ['the name of an account', "No access to account 'Invented Holdings'.", 'Invented'],
    ['the name a new account gets', `Invented Person's Account is full`, 'Invented'],
    ['a team of Access', 'see https://invented-team.cloudflareaccess.com/x', 'invented-team'],
    ['a workers.dev subdomain', 'at portfolio.invented-person.workers.dev', 'invented-person'],
    ['a value the run was given', 'token invented-token was refused', 'invented-token'],
  ])('has no %s', (_, text, hidden) => {
    expect(redact(text, ['invented-token', ''])).not.toContain(hidden);
  });

  it.each([
    '📎 It looks like you are authenticating Wrangler via a custom API token',
    'Getting User settings...',
    '👋 You are logged in with an Account API Token, associated with the account Invented.',
    '│ Account Name │ Account ID │',
  ])('stops where wrangler starts to say who is logged in: %s', (start) => {
    const text = `Authentication error [code: 10000]\n\n${start}\n│ Invented Holdings │`;

    expect(redact(text, [])).toBe('Authentication error [code: 10000]\n\n');
  });

  it('keeps what says why, and the names of packages with their versions', () => {
    const text = 'wrangler@4.177.0: Authentication error [code: 10000] at patricioaumedes.ar';

    expect(redact(text, [])).toBe(text);
  });
});
