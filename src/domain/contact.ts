import type { Settings } from './settings';

export interface Contact {
  readonly email: string | null;
  readonly instagram: { readonly handle: string; readonly url: string } | null;
}

/** A plain address: nothing that could add recipients or a subject to a mail link. */
const EMAIL = /^[^\s@<>()"',;:?&#%/\\]+@[^\s@<>()"',;:?&#%/\\]+\.[^\s@<>()"',;:?&#%/\\]+$/;

/**
 * A handle, alone or after `@`, or the address of its profile, with or without `https://` and
 * whatever query the app added when it was shared.
 */
const INSTAGRAM =
  /^(?:@|(?:https?:\/\/)?(?:www\.)?instagram\.com\/(?=[^?#]*\/?(?:[?#]|$)))?([a-z0-9._]{1,30})(?:\/?$|(?<=instagram\.com\/[a-z0-9._]{1,30})\/?[?#]\S*$)/i;

/** The bare domain and the first words of addresses that are not profiles. */
const NOT_HANDLES = new Set([
  'instagram.com',
  'www.instagram.com',
  'p',
  'reel',
  'reels',
  'stories',
  'explore',
]);

/** What can be shown of the contact settings; anything empty or malformed is left out. */
export function contactOf(settings: Settings): Contact {
  const email = settings.email.trim();
  const found = INSTAGRAM.exec(settings.instagram.trim())?.[1];
  const handle = found && !NOT_HANDLES.has(found.toLowerCase()) ? found : null;
  return {
    email: EMAIL.test(email) ? email : null,
    instagram: handle ? { handle, url: `https://www.instagram.com/${handle}/` } : null,
  };
}
