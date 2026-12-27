import type { Context } from 'hono';
import type { SecureHeadersVariables } from 'hono/secure-headers';
import { Theme } from '../web/theme';

/** The built files the admin asks for, from build/assets.json. */
export interface AdminAssets {
  readonly adminCss: string;
  readonly adminJs: string;
  readonly font: string;
  readonly favicon: string;
}

/** What every page of one response is rendered with. */
export interface AdminView {
  readonly path: string;
  readonly assets: AdminAssets;
  readonly nonce: string;
  readonly theme: Theme;
}

export interface AdminEnv {
  Variables: SecureHeadersVariables & {
    /** Set by the page that shows the preview in a frame. */
    framesPreview?: boolean;
  };
}

export type AdminContext = Context<AdminEnv>;

export const viewOf = (c: AdminContext, assets: AdminAssets): AdminView => ({
  path: c.req.path,
  assets,
  nonce: c.get('secureHeadersNonce') ?? '',
  theme: new Theme(),
});
