/**
 * `npm run dev:admin`: the site with its admin on this machine. The Worker checks the Access
 * token here as it does online, so this stands in for Access: a key made at start, a server for
 * its certs, and a proxy in front of `wrangler dev` that signs each request. Only local ones: all
 * three listen on 127.0.0.1.
 */
import { spawn, execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createServer, request, type IncomingMessage, type ServerResponse } from 'node:http';
import { parseArgs } from 'node:util';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';

const { values } = parseArgs({
  options: {
    port: { type: 'string', default: '8787' },
    'persist-to': { type: 'string', default: '.wrangler/state' },
  },
});
const port = Number(values.port);
const state = values['persist-to'];
const worker = port + 100;
const issuer = port + 200;
const HOST = '127.0.0.1';

const team = `http://${HOST}:${issuer}`;
const audience = randomBytes(32).toString('hex');
const { privateKey, publicKey } = await generateKeyPair('RS256');
const kid = randomBytes(8).toString('hex');
const certs = JSON.stringify({ keys: [{ ...(await exportJWK(publicKey)), kid, alg: 'RS256' }] });

const token = () =>
  new SignJWT({ email: 'owner@localhost' })
    .setProtectedHeader({ alg: 'RS256', kid })
    .setIssuer(team)
    .setAudience(audience)
    .setIssuedAt()
    .setNotBefore('-1 minute')
    .setExpirationTime('5 minutes')
    .sign(privateKey);

createServer((asked, answer) => {
  const found = asked.url === '/cdn-cgi/access/certs';
  answer.writeHead(found ? 200 : 404, { 'Content-Type': 'application/json' });
  answer.end(found ? certs : '{}');
}).listen(issuer, HOST);

const environment = {
  ...process.env,
  CI: 'true',
  WRANGLER_SEND_METRICS: 'false',
  // The Worker fetches the certs from this machine, never through a proxy.
  NO_PROXY: [process.env.NO_PROXY, HOST, 'localhost'].filter(Boolean).join(','),
};
const WRANGLER = 'node_modules/wrangler/bin/wrangler.js';

execFileSync(
  process.execPath,
  [WRANGLER, 'd1', 'migrations', 'apply', 'DB', '--local', '--persist-to', state],
  { stdio: ['ignore', 'ignore', 'inherit'], env: environment },
);

const dev = spawn(
  process.execPath,
  [
    WRANGLER,
    'dev',
    ...['--ip', HOST, '--port', String(worker), '--inspector-port', String(worker + 1000)],
    ...['--persist-to', state],
    ...['--var', `ACCESS_TEAM_DOMAIN:${team}`, '--var', `ACCESS_AUD:${audience}`],
  ],
  { stdio: 'inherit', env: environment },
);
dev.on('exit', (code) => process.exit(code ?? 1));
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => dev.kill(signal));
}

/** Sends a request on to the Worker as it came, but signed. */
async function forward(asked: IncomingMessage, answer: ServerResponse): Promise<void> {
  const headers = { ...asked.headers, 'cf-access-jwt-assertion': await token() };
  const sent = request(
    { host: HOST, port: worker, method: asked.method, path: asked.url, headers },
    (got) => {
      answer.writeHead(got.statusCode ?? 502, got.headers);
      got.pipe(answer);
    },
  );
  sent.on('error', () => {
    if (!answer.headersSent) answer.writeHead(502);
    answer.end('The Worker is not answering yet.');
  });
  asked.pipe(sent);
}

/** A name of this machine: any other is a page that had its own name pointed here. */
const ours = new Set([`${HOST}:${port}`, `localhost:${port}`]);

createServer((asked, answer) => {
  if (!ours.has(asked.headers.host ?? '')) {
    answer.writeHead(421).end();
    return;
  }
  void forward(asked, answer);
}).listen(port, HOST, () => {
  console.log(`\nThe site and its admin: http://${HOST}:${port}/admin\n`);
});
