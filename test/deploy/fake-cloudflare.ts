/**
 * As much of Cloudflare's API as a launch asks, for the installed wrangler to talk to. It shows
 * what wrangler sends and how it prints the answers, not how the real API behaves.
 */
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

export interface Asked {
  readonly method: string;
  /** After the account. */
  readonly path: string;
  readonly body: string;
}

const DATABASE = {
  uuid: '11111111-2222-3333-4444-555555555555',
  name: 'patricioaumedes-portfolio',
};

export async function fakeCloudflare({
  r2 = true,
  worker: stranger = '',
  /** The tables of a database that is there from the start. */
  tables = [] as string[],
  /** Refuses the migrations, and tells who is asking, as the API does. */
  denied = null as { email: string; account: string } | null,
} = {}) {
  const asked: Asked[] = [];
  const made = { database: tables.length > 0, bucket: false, worker: false };

  /** Of the questions about a database, only the one for its tables finds anything. */
  const rows = (body: string) =>
    body.includes('sqlite_master') ? tables.map((name) => ({ name })) : [];

  /** The result of a request, or the code of the error it gets. */
  const answer = (
    method: string,
    path: string,
    body: string,
  ): { result: unknown } | { code: number } => {
    const ok = (result: unknown) => ({ result });
    if (denied) {
      if (path.endsWith('/query') && !body.includes('sqlite_master')) return { code: 10000 };
      const account = { id: '0123456789abcdef'.repeat(2), name: denied.account };
      if (path === '/client/v4/user') return ok({ email: denied.email });
      if (path === '/client/v4/user/tokens/verify') return ok({ status: 'active' });
      if (path === '/client/v4/accounts') return ok([account]);
      if (path === '/client/v4/memberships') return ok([{ account, roles: ['Administrator'] }]);
    }
    if (path === '/d1/database') {
      if (method === 'POST') made.database = true;
      return ok(method === 'POST' ? DATABASE : made.database ? [DATABASE] : []);
    }
    if (path.startsWith('/d1/database/')) {
      return ok(
        path.endsWith('/query')
          ? [{ results: rows(body), success: true, meta: {} }]
          : { ...DATABASE, version: 'production' },
      );
    }
    if (path.startsWith('/r2/')) {
      if (!r2) return { code: 10042 };
      if (method === 'POST') made.bucket = true;
      if (path === '/r2/buckets/patricioaumedes-portfolio-photos') {
        return made.bucket ? ok({ name: 'patricioaumedes-portfolio-photos' }) : { code: 10006 };
      }
      const buckets = made.bucket
        ? [{ name: 'patricioaumedes-portfolio-photos', creation_date: 'today' }]
        : [];
      return ok({ buckets });
    }
    const worker = '/workers/scripts/patricioaumedes-portfolio';
    if (path === `${worker}/settings`) {
      const uses = stranger || (made.worker ? DATABASE.uuid : '');
      return uses ? ok({ bindings: [{ type: 'd1', name: 'DB', id: uses }] }) : { code: 10007 };
    }
    if (path === `${worker}/assets-upload-session`) return ok({ jwt: 'invented', buckets: [] });
    if (path === worker && method === 'PUT') {
      made.worker = true;
      return ok({ id: 'patricioaumedes-portfolio', etag: 'e', startup_time_ms: 1 });
    }
    if (path === '/workers/services/patricioaumedes-portfolio') {
      return made.worker ? ok({ default_environment: { script: {} } }) : { code: 10090 };
    }
    if (path === `${worker}/versions` && method === 'POST') {
      return ok({ id: 'v2', startup_time_ms: 1, resources: { script: { etag: 'e' } } });
    }
    if (path === `${worker}/secrets`) return ok([]);
    if (path === `${worker}/deployments`) return ok({ deployments: [] });
    if (path === `${worker}/domains/changeset`) {
      return ok({ added: [], removed: [], updated: [], conflicting: [] });
    }
    if (path === '/workers/workers/patricioaumedes-portfolio') {
      const subdomain = { enabled: false, previews_enabled: false };
      return ok({
        id: 'w',
        name: 'patricioaumedes-portfolio',
        subdomain,
        observability: {},
        references: {},
      });
    }
    return ok({ enabled: false, previews_enabled: false, schedules: [] });
  };

  const server = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on('data', (chunk: Buffer) => chunks.push(chunk));
    request.on('end', () => {
      const method = request.method ?? '';
      const path = (request.url ?? '').split('?')[0]?.replace(/^.*\/accounts\/[^/]+/, '') ?? '';
      const body = Buffer.concat(chunks).toString('utf8');
      asked.push({ method, path, body });
      const found = answer(method, path, body);
      const failed = 'code' in found;
      response.writeHead(failed ? 404 : 200, { 'Content-Type': 'application/json' });
      response.end(
        JSON.stringify({
          success: !failed,
          errors: failed ? [{ code: found.code, message: 'refused by the fake' }] : [],
          messages: [],
          result: failed ? null : found.result,
        }),
      );
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

  return {
    asked,
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/client/v4`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}
