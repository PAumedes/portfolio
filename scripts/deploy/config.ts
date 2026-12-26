/** The configuration of a deploy: that of the repository, with what only the launch knows. */
import { experimental_readRawConfig, type Unstable_RawConfig } from 'wrangler';
import { SITE_HOSTS } from '../../src/web/canonical-address.ts';

export const readBaseConfig = (path: string): Unstable_RawConfig =>
  experimental_readRawConfig({ config: path }).rawConfig;

export function deployConfig(base: Unstable_RawConfig, databaseId: string): Unstable_RawConfig {
  return {
    ...base,
    d1_databases: (base.d1_databases ?? []).map((one) => ({ ...one, database_id: databaseId })),
    // Not in wrangler.jsonc: `wrangler dev` would take the first for the address of local requests.
    routes: SITE_HOSTS.map((pattern) => ({ pattern, custom_domain: true })),
  };
}
