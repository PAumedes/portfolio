import { defineConfig, devices } from '@playwright/test';

import { ADMIN_PORT } from './test/browser/admin-server';
import { OPENINGS } from './test/browser/openings';

/** A Chromium already on the machine, for where Playwright cannot download its own. */
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_PATH;

/** One local server with its own data, so tests never touch what `npm run dev` shows. */
function server(port: number, state: string, prepare?: string) {
  const first = prepare === undefined ? '' : `${prepare} && `;
  return {
    command: `${first}npx wrangler dev --ip 127.0.0.1 --port ${port} --inspector-port ${port + 1000} --persist-to ${state}`,
    url: `http://127.0.0.1:${port}/health`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: { CI: 'true', WRANGLER_SEND_METRICS: 'false' },
  };
}

const SAMPLE = '.wrangler/browser-tests/sample';
const opening = (slug: string) => `.wrangler/browser-tests/${slug}`;
const EMPTY = '.wrangler/browser-tests/empty';
/** The admin changes its data, so it has a server and data of its own. */
const ADMIN = '.wrangler/browser-tests/admin';

/**
 * The sample is loaded once, by the first server, and copied for the others: loading it takes far
 * longer than starting a server. Playwright starts the servers one after another, in the order
 * given. Built by `npm run test:browser`.
 */
const SAMPLES = [
  `node build/sample.mjs --persist-to ${SAMPLE} --copy ${ADMIN}`,
  ...OPENINGS.map(({ slug }) => `--copy-opening ${slug} ${opening(slug)}`),
].join(' ');

const ORDER = '**/admin-order.spec.ts';
/** What the other engines run: the specs of the public site, and one journey of the admin. */
const EVERY_ENGINE = [
  'site',
  'series',
  'rack',
  'wall',
  'screens',
  'stage',
  'sizes',
  'fit',
  'credits',
  'layout',
  'preload',
  'robust',
  'admin-journey',
].map((name) => `**/${name}.spec.ts`);

const chromium = {
  ...devices['Desktop Chrome'],
  viewport: { width: 1440, height: 900 },
  launchOptions: executablePath ? { executablePath } : {},
};

export default defineConfig({
  testDir: 'test/browser',
  fullyParallel: true,
  projects: [
    // Chromium, which `npm run test:browser` runs.
    { name: 'browser', testIgnore: ORDER, use: chromium },
    // They order whole lists of the admin, which the others add to: so after them, one at a time.
    { name: 'order', testMatch: ORDER, dependencies: ['browser'], workers: 1, use: chromium },
    // Safari and Firefox, which `npm run test:engines` runs. Most visitors are on an iPhone.
    {
      name: 'webkit-desktop',
      testMatch: EVERY_ENGINE,
      grepInvert: /@forced-colors/,
      use: { ...devices['Desktop Safari'], viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'webkit-iphone',
      testMatch: EVERY_ENGINE,
      grepInvert: /@desktop|@forced-colors/,
      use: devices['iPhone 14'],
    },
    {
      name: 'firefox',
      testMatch: EVERY_ENGINE,
      use: { ...devices['Desktop Firefox'], viewport: { width: 1440, height: 900 } },
    },
  ],
  forbidOnly: true,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://127.0.0.1:8788',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: [
    server(8788, SAMPLE, SAMPLES),
    // The same sample opening with each other layout: each layout as the first paper.
    ...OPENINGS.map(({ port, slug }) => server(port, opening(slug))),
    {
      command: `node scripts/dev-admin.ts --port ${ADMIN_PORT} --persist-to ${ADMIN}`,
      url: `http://127.0.0.1:${ADMIN_PORT}/health`,
      reuseExistingServer: false,
      timeout: 120_000,
    },
    server(
      8789,
      EMPTY,
      `rm -rf ${EMPTY} && npx wrangler d1 migrations apply DB --local --persist-to ${EMPTY}`,
    ),
  ],
});
