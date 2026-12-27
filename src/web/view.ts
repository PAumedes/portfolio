import type { Child } from 'hono/jsx';
import type { Contact } from '../domain/contact';
import type { Language } from '../domain/language';
import type { Theme } from './theme';
import type { Addresses } from './urls';

/** Where the built files are served, from build/assets.json. */
export interface Assets {
  readonly css: string;
  readonly font: string;
  readonly favicon: string;
  /** An image with nothing in it. */
  readonly blank: string;
  readonly touchIcon: string;
  readonly manifest: string;
  readonly rack: string;
  readonly wall: string;
  readonly photos: string;
}

/** What every page of one response is rendered with. */
export interface View {
  readonly language: Language;
  /** The language-neutral path. */
  readonly path: string;
  /** The public address of the site, for canonical and alternate links. */
  readonly origin: string;
  readonly assets: Assets;
  readonly nonce: string;
  readonly theme: Theme;
  readonly addresses: Addresses;
  /** Set when a page is shown in the admin before it is on the site. */
  readonly preview?: { readonly css: string; readonly bar: Child };
  /** Set when a page is only to be looked at, such as inside a frame of the admin. */
  readonly still?: boolean;
}

/** A view of a page that has the navigation. */
export interface SiteView extends View {
  readonly contact: Contact;
}

export const hasContact = ({ email, instagram }: Contact): boolean =>
  email !== null || instagram !== null;
