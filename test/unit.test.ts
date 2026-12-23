import { describe, expect, it } from 'vitest';
import { html } from '../src/html';
import { isAllowed } from '../src/ingest/robots';
import { parsers } from '../src/ingest/parsers';
import { suggestChannel, suggestOrgs, suggestPattern } from '../src/ingest/suggest';
import { daysSince, formatDate, sgtDateOf, statusFor } from '../src/status';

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
  it('turns stored UTC timestamps into SGT dates', () => {
    expect(sgtDateOf('2026-12-22 17:00:00')).toBe('2026-12-23');
    expect(sgtDateOf('2026-12-22T15:59:00.000Z')).toBe('2026-12-22');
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
    const typo = new URL('https://www.police.gov.sg/media-hub/news/2026/12/2026113_11_persons_to_be_charged_for_involvement_in_scam');
    expect(parsers.spf!.matches(typo)).toBe(true);
    expect(parsers.spf!.dateFromUrl(typo)).toBeNull();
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

describe('admin password', async () => {
  const { basicPassword, passwordMatches } = await import('../src/auth');
  const req = (v?: string) => new Request('https://x/admin', { headers: v ? { Authorization: v } : {} });
  it('reads the password from Basic auth', () => {
    expect(basicPassword(req(`Basic ${btoa('any:s3cret:with:colons')}`))).toBe('s3cret:with:colons');
    expect(basicPassword(req())).toBeNull();
    expect(basicPassword(req('Bearer abc'))).toBeNull();
  });
  it('matches only the right password, and nothing when unset', async () => {
    expect(await passwordMatches('s3cret', 's3cret')).toBe(true);
    expect(await passwordMatches('s3cre', 's3cret')).toBe(false);
    expect(await passwordMatches('', '')).toBe(false);
  });
});
