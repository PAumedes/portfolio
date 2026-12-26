/**
 * The site has one address. Its other names, and plain HTTP, move there for good. Only these exact
 * names, so that a local server is left alone.
 */
export const SITE_ORIGIN = 'https://patricioaumedes.ar';

const SITE_HOST = new URL(SITE_ORIGIN).hostname;
const ALSO_HOST = SITE_HOST.replace(/\.ar$/, '.com.ar');
const OTHER_HOSTS: readonly string[] = [`www.${SITE_HOST}`, ALSO_HOST, `www.${ALSO_HOST}`];

/** Every name the site is reached by, its own first. The deploy makes them the Worker's. */
export const SITE_HOSTS: readonly string[] = [SITE_HOST, ...OTHER_HOSTS];

/** Where a request belongs instead, with the same path and query; null when it is there. */
export function movedAddress(address: string): string | null {
  const { protocol, hostname, pathname, search } = new URL(address);
  // A final dot writes the same name another way.
  const name = hostname.replace(/\.$/, '');
  const moved =
    OTHER_HOSTS.includes(name) ||
    (name === SITE_HOST && (protocol === 'http:' || name !== hostname));
  return moved ? `${SITE_ORIGIN}${pathname}${search}` : null;
}
