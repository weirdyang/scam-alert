import { adminRoute, adminUser } from './admin';
import { challenge } from './auth';
import {
  activeOrgs, alertsForOrg, lastUpdated, latestAlerts, orgBySlug, orgsForPattern,
  patternBySlug, patternsWithOrgs, searchOrgs,
} from './db';
import { windows, type Env } from './env';
import type { Raw } from './html';
import { cleanup, ingest } from './ingest';
import { CHANNEL_FILTERS, sgtDate, statusFor } from './status';
import { layout } from './views/layout';
import { aboutPage, homePage, latestPage, notFoundPage, orgPage, patternPage, reportPage, reportThanksPage } from './views/pages';

const CACHE_SECONDS = 300;
const EVENING_CRON = '41 10 * * *'; // 18:41 SGT; keep in sync with wrangler.jsonc

function daysAgo(n: number): string {
  return sgtDate(new Date(Date.now() - n * 86_400_000));
}

function respond(env: Env, title: string, body: Raw, status = 200, opts: { path?: string; noStore?: boolean } = {}): Response {
  return new Response(layout({ title, siteName: env.SITE_NAME, body, path: opts.path }).value, {
    status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': status === 200 && !opts.noStore ? `public, max-age=${CACHE_SECONDS}` : 'no-store',
      'Content-Security-Policy':
        "default-src 'none'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

async function route(req: Request, env: Env, url: URL): Promise<Response> {
  const now = new Date();
  const w = windows(env);
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const r = (title: string, page: Raw, status = 200, o: { noStore?: boolean } = {}) =>
    respond(env, title, page, status, { path: url.pathname + url.search, ...o });

  if (path === '/') {
    const q = (url.searchParams.get('q') ?? '').trim().slice(0, 80);
    const [results, active, patterns, updated] = await Promise.all([
      q ? searchOrgs(env.DB, q) : Promise.resolve(null),
      activeOrgs(env.DB, daysAgo(w.active)),
      patternsWithOrgs(env.DB, daysAgo(w.active)),
      lastUpdated(env.DB),
    ]);
    return r(q ? `${q} · ${env.SITE_NAME}` : `${env.SITE_NAME}: who are scammers pretending to be?`, homePage({
      q,
      results: results?.map((o) => ({ ...o, status: statusFor(o.last_alert, now, w.active, w.recent) })) ?? null,
      active,
      patterns,
      updated,
    }));
  }

  let m = path.match(/^\/o\/([a-z0-9-]+)$/);
  if (m) {
    const org = await orgBySlug(env.DB, m[1]!);
    if (!org) return r('Not found', notFoundPage(), 404);
    const alerts = await alertsForOrg(env.DB, org.id, daysAgo(w.recent));
    const patternSlugs = [...new Set(alerts.map((a) => a.pattern_slug).filter((s): s is string => !!s))];
    const patterns = (await Promise.all(patternSlugs.map((s) => patternBySlug(env.DB, s)))).filter((p) => p !== null);
    return r(`${org.name} · ${env.SITE_NAME}`, orgPage({
      org: { ...org, status: statusFor(org.last_alert, now, w.active, w.recent) },
      alerts,
      patterns,
    }));
  }

  m = path.match(/^\/scam\/([a-z0-9-]+)$/);
  if (m) {
    const found = await patternBySlug(env.DB, m[1]!);
    if (!found) return r('Not found', notFoundPage(), 404);
    const orgs = await orgsForPattern(env.DB, found.pattern.id, daysAgo(w.active));
    return r(`${found.pattern.name} · ${env.SITE_NAME}`, patternPage({ ...found, orgs }));
  }

  if (path === '/latest') {
    const id = url.searchParams.get('channel') ?? 'all';
    const filter = CHANNEL_FILTERS.find((f) => f.id === id) ?? CHANNEL_FILTERS[0]!;
    const alerts = await latestAlerts(env.DB, filter.channels);
    return r(`Latest alerts · ${env.SITE_NAME}`, latestPage({ alerts, filter: filter.id }));
  }

  if (path === '/about') return r(`About · ${env.SITE_NAME}`, aboutPage(env.SITE_NAME));

  if (path === '/report') {
    const page = cleanPage(url.searchParams.get('page'));
    return r(`Report an error · ${env.SITE_NAME}`, reportPage({ page }), 200, { noStore: true });
  }

  return r('Not found', notFoundPage(), 404);
}

/** Only keep a site-relative path for the "page" field, never an arbitrary URL. */
function cleanPage(v: string | null): string {
  return v && /^\/[A-Za-z0-9/_\-?=&.%]{0,200}$/.test(v) ? v : '';
}

async function submitReport(req: Request, env: Env, url: URL): Promise<Response> {
  const origin = req.headers.get('Origin');
  if (origin && origin !== url.origin) return new Response('Bad origin', { status: 403 });
  const form = await req.formData();
  const page = cleanPage(String(form.get('page') ?? ''));
  const message = String(form.get('message') ?? '').trim().slice(0, 2000);
  const contact = String(form.get('contact') ?? '').trim().slice(0, 200);
  const page_ = (body: Raw, status = 200) =>
    respond(env, `Report an error · ${env.SITE_NAME}`, body, status, { path: '/report', noStore: true });
  // Honeypot: bots fill every field; people never see this one. Pretend it worked.
  if (String(form.get('website') ?? '') !== '') return page_(reportThanksPage());
  if (message.length < 5) return page_(reportPage({ page, error: 'Please describe what is wrong.' }), 400);
  await env.DB.prepare(`INSERT INTO report (page, message, contact) VALUES (?1, ?2, ?3)`)
    .bind(page || null, message, contact || null)
    .run();
  return page_(reportThanksPage());
}

export default {
  async fetch(req, env, ctx): Promise<Response> {
    const url = new URL(req.url);

    if (url.pathname.startsWith('/admin')) {
      const user = await adminUser(req, env);
      if (!user) return challenge();
      return adminRoute(req, env, url, user);
    }
    if (req.method === 'POST' && url.pathname === '/report') return submitReport(req, env, url);
    if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('Method not allowed', { status: 405 });

    // Edge cache for public pages: most requests cost almost no CPU.
    const cache = caches.default;
    const cached = await cache.match(req);
    if (cached) return cached;
    const res = await route(req, env, url);
    if (res.status === 200) ctx.waitUntil(cache.put(req, res.clone()));
    return res;
  },

  async scheduled(event, env, ctx): Promise<void> {
    // Twice daily, shortly before the usual review times (wrangler.jsonc). The evening run also cleans up.
    ctx.waitUntil(
      (async () => {
        await ingest(env);
        if (event.cron === EVENING_CRON) await cleanup(env);
      })(),
    );
  },
} satisfies ExportedHandler<Env>;
