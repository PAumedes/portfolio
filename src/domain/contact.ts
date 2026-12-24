import type { Settings } from './settings';

export interface Contact {
  readonly email: string | null;
  readonly instagram: { readonly handle: string; readonly url: string } | null;
}

/** A plain address: nothing that could add recipients or a subject to a mail link. */
const EMAIL = /^[^\s@<>()"',;:?&#%/\\]+@[^\s@<>()"',;:?&#%/\\]+\.[^\s@<>()"',;:?&#%/\\]+$/;

const INSTAGRAM = /^(?:@|https:\/\/(?:www\.)?instagram\.com\/)?([a-z0-9._]{1,30})\/?$/i;

/** What can be shown of the contact settings; anything empty or malformed is left out. */
export function contactOf(settings: Settings): Contact {
  const email = settings.email.trim();
  const handle = INSTAGRAM.exec(settings.instagram.trim())?.[1];
  return {
    email: EMAIL.test(email) ? email : null,
    instagram: handle ? { handle, url: `https://www.instagram.com/${handle}/` } : null,
  };
}
