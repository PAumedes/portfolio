/**
 * Cloudflare Access stands in front of /admin, and the Worker checks its token itself, so that
 * a route left open in the dashboard opens nothing. Every doubt closes the admin.
 */
import { createRemoteJWKSet, customFetch, jwtVerify, type FetchImplementation } from 'jose';

export interface AccessSettings {
  /** `https://<team>.cloudflareaccess.com`, which signs the tokens and serves their keys. */
  readonly teamDomain: string;
  /** The AUD tag of the Access application. */
  readonly audience: string;
}

/** The second is the stand-in that `npm run dev:admin` starts on this machine. */
const TEAM_DOMAIN =
  /^(https:\/\/[a-z0-9]([a-z0-9-]*[a-z0-9])?\.cloudflareaccess\.com|http:\/\/127\.0\.0\.1:\d{1,5})$/;
const AUDIENCE = /^[0-9a-f]{64}$/;

/** The settings from ACCESS_TEAM_DOMAIN and ACCESS_AUD, or null unless both are well formed. */
export function accessSettings(vars: Readonly<Record<string, unknown>>): AccessSettings | null {
  const { ACCESS_TEAM_DOMAIN: teamDomain, ACCESS_AUD: audience } = vars;
  if (typeof teamDomain !== 'string' || typeof audience !== 'string') return null;
  return TEAM_DOMAIN.test(teamDomain) && AUDIENCE.test(audience) ? { teamDomain, audience } : null;
}

/**
 * Tells whether a token is one that Access signed for this application. The keys are fetched
 * once and kept, and fetched again for a key that is not among them. `certs` stands in for
 * `fetch` in tests.
 */
export function accessVerifier(
  vars: () => Readonly<Record<string, unknown>>,
  certs?: FetchImplementation,
) {
  const keys = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

  const keysOf = (teamDomain: string) => {
    const kept = keys.get(teamDomain);
    if (kept) return kept;
    const url = new URL(`${teamDomain}/cdn-cgi/access/certs`);
    const made = createRemoteJWKSet(url, certs ? { [customFetch]: certs } : {});
    keys.set(teamDomain, made);
    return made;
  };

  return async (token: string | undefined): Promise<boolean> => {
    const settings = accessSettings(vars());
    if (!settings || !token) return false;
    try {
      await jwtVerify(token, keysOf(settings.teamDomain), {
        algorithms: ['RS256'],
        issuer: settings.teamDomain,
        audience: settings.audience,
        requiredClaims: ['exp', 'nbf'],
      });
      return true;
    } catch (error) {
      // The visitor is told nothing; the log says what kind of thing went wrong.
      console.warn(`Access refused: ${error instanceof Error ? error.name : 'unknown error'}`);
      return false;
    }
  };
}
