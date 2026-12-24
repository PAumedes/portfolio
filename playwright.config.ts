import { defineConfig, devices } from '@playwright/test';

/** A Chromium already on the machine, for where Playwright cannot download its own. */
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_PATH;

/** One local server with its own data, so tests never touch what `npm run dev` shows. */
function server(port: number, state: string, prepare: string) {
  return {
    command: `${prepare} && npx wrangler dev --ip 127.0.0.1 --port ${port} --inspector-port ${port + 1000} --persist-to ${state}`,
    url: `http://127.0.0.1:${port}/health`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: { CI: 'true', WRANGLER_SEND_METRICS: 'false' },
  };
}

const SAMPLE = '.wrangler/browser-tests/sample';
const EMPTY = '.wrangler/browser-tests/empty';

export default defineConfig({
  testDir: 'test/browser',
  fullyParallel: true,
  forbidOnly: true,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    ...devices['Desktop Chrome'],
    viewport: { width: 1440, height: 900 },
    baseURL: 'http://127.0.0.1:8788',
    launchOptions: executablePath ? { executablePath } : {},
  },
  webServer: [
    server(8788, SAMPLE, `npm run sample -- --persist-to ${SAMPLE}`),
    server(
      8789,
      EMPTY,
      `rm -rf ${EMPTY} && npx wrangler d1 migrations apply DB --local --persist-to ${EMPTY}`,
    ),
  ],
});
