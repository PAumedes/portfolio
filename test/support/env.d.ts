declare namespace Cloudflare {
  interface Env {
    /** Set by vitest.config.ts. */
    TEST_MIGRATIONS: import('cloudflare:test').D1Migration[];
  }
}
