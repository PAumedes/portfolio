/**
 * The site has one address. Its other names, and plain HTTP, move there for good. Only these exact
 * names, so that a local server is left alone.
 */
export const SITE_ORIGIN = 'https://patricioaumedes.ar';

const SITE_HOST = new URL(SITE_ORIGIN).hostname;
const ALSO_HOST = SITE_HOST.replace(/\.ar$/, '.com.ar');
const OTHER_HOSTS: ReadonlySet<string> = new Set([
  `www.${SITE_HOST}`,
  ALSO_HOST,
  `www.${ALSO_HOST}`,
]);

/** Where a request belongs instead, with the same path and query; null when it is there. */
export function movedAddress(address: string): string | null {
  const { protocol, hostname, pathname, search } = new URL(address);
  const moved = OTHER_HOSTS.has(hostname) || (hostname === SITE_HOST && protocol === 'http:');
  return moved ? `${SITE_ORIGIN}${pathname}${search}` : null;
}
