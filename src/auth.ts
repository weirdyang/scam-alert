// /admin is protected by one password (HTTP Basic auth; the username is ignored).
// Set it once in the dashboard: Worker > Settings > Variables & Secrets > ADMIN_PASSWORD (type: Secret).
// Until it is set, /admin refuses everyone.

const enc = new TextEncoder();

async function digest(s: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)));
}

/** Compares fixed-length hashes so the time taken doesn't reveal how much of the password matched. */
export async function passwordMatches(given: string, expected: string): Promise<boolean> {
  if (!expected) return false;
  const [a, b] = await Promise.all([digest(given), digest(expected)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i]! ^ b[i]!;
  return diff === 0;
}

/** Password from an `Authorization: Basic ...` header, or null. */
export function basicPassword(req: Request): string | null {
  const h = req.headers.get('Authorization') ?? '';
  const m = h.match(/^Basic\s+([A-Za-z0-9+/=]+)$/i);
  if (!m) return null;
  try {
    const decoded = atob(m[1]!);
    const i = decoded.indexOf(':');
    return i < 0 ? null : decoded.slice(i + 1);
  } catch {
    return null;
  }
}

export const challenge = () =>
  new Response('Password required', {
    status: 401,
    headers: { 'WWW-Authenticate': 'Basic realm="admin", charset="UTF-8"', 'Cache-Control': 'no-store' },
  });
