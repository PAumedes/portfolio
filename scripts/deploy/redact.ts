/**
 * The log of the deploy is public, and wrangler prints who is logged in after a refused request.
 * Everything a run says goes through here.
 */

/** Where wrangler starts its account of who is logged in, which runs to the end of the output. */
const WHO =
  /^.*(It looks like you are authenticating|Getting User settings|You are logged in|Account Name)/m;

const HIDDEN = '[hidden]';

const PRIVATE: readonly RegExp[] = [
  // Addresses, though not the `name@1.2.3` of a package.
  /[\w.+-]+@[\w-]+(\.[\w-]+)*\.[a-z]{2,}/gi,
  // Ids of accounts, databases, versions and tags of Access.
  /[0-9a-f]{8}(-?[0-9a-f]{4}){3}-?[0-9a-f]{12,}/gi,
  // Names of accounts, and the hosts that carry one.
  /(?<=\baccount )(["']).*?\1/gi,
  /[^"'\n:]*'s Account\b/g,
  /[\w-]+(\.[\w-]+)*\.(workers\.dev|cloudflareaccess\.com)/gi,
];

export function redact(text: string, secrets: readonly string[]): string {
  const who = WHO.exec(text);
  let clean = who ? text.slice(0, who.index) : text;
  for (const secret of secrets) {
    if (secret) clean = clean.replaceAll(secret, HIDDEN);
  }
  return PRIVATE.reduce((left, pattern) => left.replace(pattern, HIDDEN), clean);
}
