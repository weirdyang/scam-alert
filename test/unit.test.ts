import { describe, expect, it } from 'vitest';
import { html } from '../src/html';
import { isAllowed } from '../src/ingest/robots';
import { parsers } from '../src/ingest/parsers';
import { suggestChannel, suggestOrgs, suggestPattern } from '../src/ingest/suggest';
import { daysSince, formatDate, statusFor } from '../src/status';

describe('html', () => {
  it('escapes interpolated values', () => {
    expect(html`<p>${'<script>"x"</script>'}</p>`.value).toBe('<p>&lt;script&gt;&quot;x&quot;&lt;/script&gt;</p>');
  });
  it('does not double-escape nested templates', () => {
    expect(html`<div>${html`<b>${'a&b'}</b>`}</div>`.value).toBe('<div><b>a&amp;b</b></div>');
  });
});

describe('status', () => {
  const now = new Date('2026-12-13T02:00:00Z'); // 10:00 SGT
  it('counts days in SGT', () => {
    expect(daysSince('2026-12-13', now)).toBe(0);
    expect(daysSince('2026-11-13', now)).toBe(30);
  });
  it('maps ages to statuses', () => {
    expect(statusFor('2026-12-01', now, 30, 90)).toBe('active');
    expect(statusFor('2026-11-13', now, 30, 90)).toBe('active');
    expect(statusFor('2026-11-12', now, 30, 90)).toBe('recent');
    expect(statusFor('2026-09-01', now, 30, 90)).toBe('none');
    expect(statusFor(null, now, 30, 90)).toBe('none');
  });
  it('formats dates', () => {
    expect(formatDate('2026-12-01')).toBe('1 Dec 2026');
    expect(formatDate('2026-11-20', false)).toBe('20 Nov');
  });
});

describe('robots', () => {
  const txt = `User-agent: *\nDisallow: /private/\nAllow: /private/ok\n\nUser-agent: ImpostorWatchBot\nDisallow: /media-hub/`;
  it('uses the specific group when it matches', () => {
    expect(isAllowed(txt, 'ImpostorWatchBot', '/media-hub/news/x')).toBe(false);
    expect(isAllowed(txt, 'ImpostorWatchBot', '/private/x')).toBe(true);
  });
  it('falls back to * with longest match', () => {
    expect(isAllowed(txt, 'OtherBot', '/private/x')).toBe(false);
    expect(isAllowed(txt, 'OtherBot', '/private/ok/1')).toBe(true);
    expect(isAllowed('User-agent: *\nDisallow:', 'OtherBot', '/a')).toBe(true);
  });
});

describe('parsers', () => {
  it('reads ScamShield alert dates from the URL', () => {
    const u = new URL('https://www.scamshield.gov.sg/resources/scam-alert/alert-31oct26/');
    expect(parsers.scamshield!.matches(u)).toBe(true);
    expect(parsers.scamshield!.dateFromUrl(u)).toBe('2026-10-31');
  });
  it('reads SPF dates and filters to scam releases', () => {
    const u = new URL('https://www.police.gov.sg/media-hub/news/2026/11/20261103_police_advisory_on_resurgence');
    expect(parsers.spf!.matches(u)).toBe(true);
    expect(parsers.spf!.dateFromUrl(u)).toBe('2026-11-03');
    expect(parsers.spf!.relevant('Police Advisory On Phishing Scams')).toBe(true);
    expect(parsers.spf!.relevant('Road Closure For Marathon')).toBe(false);
  });
});

describe('suggest', () => {
  it('suggests channel and pattern', () => {
    expect(suggestChannel('phishing messages via Apple iMessage')).toBe('imessage');
    expect(suggestPattern('handed over the cash to a man at the void deck')).toBe('cash-collection');
    expect(suggestPattern('failed parcel delivery, update your address')).toBe('fake-delivery');
  });
  it('matches org aliases on word boundaries', () => {
    const aliases = [{ org_id: 2, alias: 'mas' }, { org_id: 1, alias: 'cpf' }];
    expect(suggestOrgs('A caller claiming to be from MAS', aliases)).toEqual([2]);
    expect(suggestOrgs('Merry Christmas', aliases)).toEqual([]);
  });
});

describe('access jwt', async () => {
  const { verifyAccessJwt, resetJwksCache } = await import('../src/access');
  const team = 'https://team.cloudflareaccess.com';
  const aud = 'aud-123';
  const pair = (await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify'],
  )) as CryptoKeyPair;
  const pub = { ...(await crypto.subtle.exportKey('jwk', pair.publicKey)), kid: 'k1' } as JsonWebKey & { kid: string };
  const fetchJwks = async () => ({ keys: [pub] });
  const b64 = (x: string | Uint8Array) =>
    Buffer.from(typeof x === 'string' ? x : x).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  async function sign(payload: object, kid = 'k1', key = pair.privateKey) {
    const h = b64(JSON.stringify({ alg: 'RS256', kid }));
    const p = b64(JSON.stringify(payload));
    const sig = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${h}.${p}`)));
    return `${h}.${p}.${b64(sig)}`;
  }
  const now = Date.parse('2026-12-13T00:00:00Z');
  const good = { aud: [aud], iss: team, exp: now / 1000 + 600, email: 'yung@example.com' };

  it('accepts a valid token', async () => {
    resetJwksCache();
    expect(await verifyAccessJwt(await sign(good), team, aud, { fetchJwks, now })).toBe('yung@example.com');
  });
  it('rejects wrong audience, issuer, expiry and forged signatures', async () => {
    resetJwksCache();
    expect(await verifyAccessJwt(await sign({ ...good, aud: ['other'] }), team, aud, { fetchJwks, now })).toBeNull();
    expect(await verifyAccessJwt(await sign({ ...good, iss: 'https://evil' }), team, aud, { fetchJwks, now })).toBeNull();
    expect(await verifyAccessJwt(await sign({ ...good, exp: now / 1000 - 1 }), team, aud, { fetchJwks, now })).toBeNull();
    const other = (await crypto.subtle.generateKey(
      { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
      true,
      ['sign', 'verify'],
    )) as CryptoKeyPair;
    expect(await verifyAccessJwt(await sign(good, 'k1', other.privateKey), team, aud, { fetchJwks, now })).toBeNull();
    expect(await verifyAccessJwt(null, team, aud, { fetchJwks, now })).toBeNull();
    expect(await verifyAccessJwt(await sign(good), '', '', { fetchJwks, now })).toBeNull();
  });
});
