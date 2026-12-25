import type { Theme } from '../web/theme';

/** The built files the admin asks for, from build/assets.json. */
export interface AdminAssets {
  readonly adminCss: string;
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
