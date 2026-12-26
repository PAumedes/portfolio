import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

export default defineConfig(async () => {
  const migrations = await readD1Migrations('./migrations');
  return {
    test: {
      projects: [
        {
          plugins: [
            cloudflareTest({
              wrangler: { configPath: './wrangler.jsonc' },
              miniflare: {
                bindings: {
                  TEST_MIGRATIONS: migrations,
                  // Invented. test/support/access.ts signs for them.
                  ACCESS_TEAM_DOMAIN: 'https://invented-team.cloudflareaccess.com',
                  ACCESS_AUD: 'a1'.repeat(32),
                },
              },
            }),
          ],
          // test/browser belongs to Playwright.
          test: {
            name: 'workers',
            include: ['test/**/*.test.ts'],
            exclude: ['test/{node,deploy}/**'],
          },
        },
        // Where the pixels of a photo are looked at, which takes sharp.
        // And test/deploy, the scripts that launch the site, which run in Node too.
        { test: { name: 'node', include: ['test/{node,deploy}/**/*.test.ts'] } },
      ],
    },
  };
});
