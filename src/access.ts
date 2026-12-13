// Verifies the Cloudflare Access JWT on /admin requests.
// Access sends it in the Cf-Access-Jwt-Assertion header (and the CF_Authorization cookie).
// Headers like Cf-Access-Authenticated-User-Email can be sent by anyone, so they are never trusted on their own.

interface Jwk extends JsonWebKey {
  kid: string;
}

const textDecoder = new TextDecoder();

function b64urlToBytes(s: string): Uint8Array {
  const pad = s.length % 4 ? '='.repeat(4 - (s.length % 4)) : '';
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + pad);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

function decodePart<T>(part: string): T {
  return JSON.parse(textDecoder.decode(b64urlToBytes(part))) as T;
}

type FetchJwks = (url: string) => Promise<{ keys: Jwk[] }>;

const defaultFetchJwks: FetchJwks = async (url) => {
  const res = await fetch(url, { cf: { cacheTtl: 3600 } } as RequestInit);
  if (!res.ok) throw new Error(`certs HTTP ${res.status}`);
  return res.json();
};

let cached: { url: string; at: number; keys: Jwk[] } | null = null;

async function keysFor(teamDomain: string, fetchJwks: FetchJwks, forceRefresh = false): Promise<Jwk[]> {
  const url = `${teamDomain}/cdn-cgi/access/certs`;
  if (!forceRefresh && cached && cached.url === url && Date.now() - cached.at < 3_600_000) return cached.keys;
  const { keys } = await fetchJwks(url);
  cached = { url, at: Date.now(), keys };
  return keys;
}

export function resetJwksCache(): void {
  cached = null;
}

/**
 * Returns the signed-in email if `token` is a valid Access JWT for this application, else null.
 * teamDomain: e.g. "https://yourteam.cloudflareaccess.com"; aud: the Access application's AUD tag.
 */
export async function verifyAccessJwt(
  token: string | null,
  teamDomain: string,
  aud: string,
  opts: { fetchJwks?: FetchJwks; now?: number } = {},
): Promise<string | null> {
  if (!token || !teamDomain || !aud) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [h, p, s] = parts as [string, string, string];

  let header: { alg?: string; kid?: string };
  let payload: { aud?: string | string[]; iss?: string; exp?: number; nbf?: number; email?: string };
  try {
    header = decodePart(h);
    payload = decodePart(p);
  } catch {
    return null;
  }
  if (header.alg !== 'RS256' || !header.kid) return null;

  const fetchJwks = opts.fetchJwks ?? defaultFetchJwks;
  let jwk = (await keysFor(teamDomain, fetchJwks)).find((k) => k.kid === header.kid);
  if (!jwk) jwk = (await keysFor(teamDomain, fetchJwks, true)).find((k) => k.kid === header.kid); // key rotation
  if (!jwk) return null;

  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64urlToBytes(s), new TextEncoder().encode(`${h}.${p}`));
  if (!ok) return null;

  const now = Math.floor((opts.now ?? Date.now()) / 1000);
  const auds = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!auds.includes(aud)) return null;
  if (payload.iss !== teamDomain) return null;
  if (typeof payload.exp !== 'number' || payload.exp < now) return null;
  if (typeof payload.nbf === 'number' && payload.nbf > now + 60) return null;
  return payload.email ?? null;
}

export function accessToken(req: Request): string | null {
  const header = req.headers.get('Cf-Access-Jwt-Assertion');
  if (header) return header;
  const cookie = req.headers.get('Cookie') ?? '';
  const m = cookie.match(/(?:^|;\s*)CF_Authorization=([^;]+)/);
  return m ? m[1]! : null;
}
