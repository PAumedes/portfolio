/** A stand-in for Cloudflare Access: its own key pair, its certs and the tokens it signs. */
import { exportJWK, exportSPKI, generateKeyPair, SignJWT, type JWK } from 'jose';

export const AUDIENCE = 'a1'.repeat(32);
export const TEAM = 'https://invented-team.cloudflareaccess.com';

export interface Claims {
  readonly issuer?: string;
  readonly audience?: string;
  /** Seconds from now; null leaves the claim out. */
  readonly expires?: number | null;
  readonly notBefore?: number | null;
}

export interface Issuer {
  readonly jwk: JWK;
  /** The public key as text, which a forger can also read. */
  readonly publicPem: string;
  token(claims?: Claims): Promise<string>;
}

export async function issuer(kid = 'first', team = TEAM): Promise<Issuer> {
  const { privateKey, publicKey } = await generateKeyPair('RS256', { extractable: true });
  const jwk = { ...(await exportJWK(publicKey)), kid, alg: 'RS256', use: 'sig' };
  return {
    jwk,
    publicPem: await exportSPKI(publicKey),
    token({ issuer = team, audience = AUDIENCE, expires = 300, notBefore = -5 } = {}) {
      const now = Math.floor(Date.now() / 1000);
      const jwt = new SignJWT({ email: 'owner@example.com' })
        .setProtectedHeader({ alg: 'RS256', kid })
        .setIssuer(issuer)
        .setAudience(audience)
        .setIssuedAt(now);
      if (expires !== null) jwt.setExpirationTime(now + expires);
      if (notBefore !== null) jwt.setNotBefore(now + notBefore);
      return jwt.sign(privateKey);
    },
  };
}

/** Answers for the certs of `issuers`, as `fetch` would. */
export const certsOf =
  (...issuers: Issuer[]) =>
  () =>
    Promise.resolve(Response.json({ keys: issuers.map(({ jwk }) => jwk) }));
