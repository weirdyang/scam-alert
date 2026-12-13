// Review queue at /admin, protected by the ADMIN_PASSWORD secret (src/auth.ts).

import { basicPassword, passwordMatches } from './auth';
import type { Env } from './env';
import { html, type Raw } from './html';
import { CHANNEL_LABEL, formatDate } from './status';
import { layout } from './views/layout';

export async function adminUser(req: Request, env: Env): Promise<string | null> {
  // Local dev only: .dev.vars is never deployed, and on Cloudflare CF-Connecting-IP is the real client IP.
  const ip = req.headers.get('CF-Connecting-IP') ?? '';
  if (env.ADMIN_DEV_BYPASS === '1' && (ip === '127.0.0.1' || ip === '::1')) return 'dev';
  const given = basicPassword(req);
  return given !== null && (await passwordMatches(given, env.ADMIN_PASSWORD ?? '')) ? 'admin' : null;
}

const page = (env: Env, title: string, body: Raw) =>
  new Response(layout({ title: `${title} · admin`, siteName: env.SITE_NAME, body }).value, {
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
  });

export async function adminRoute(req: Request, env: Env, url: URL, user: string): Promise<Response> {
  if (url.pathname === '/admin' || url.pathname === '/admin/') {
    const { results } = await env.DB.prepare(
      `SELECT a.id, a.published_at, a.source_title, a.source_url, s.name AS source_name
       FROM alert a JOIN source s ON s.id = a.source_id WHERE a.status = 'draft' ORDER BY a.published_at DESC`,
    ).all<{ id: number; published_at: string; source_title: string | null; source_url: string; source_name: string }>();
    const sources = await env.DB.prepare(`SELECT slug, last_polled_at, last_ok_at, last_error, robots_ok FROM source`).all();
    const reports = await env.DB.prepare(
      `SELECT id, page, message, contact, created_at FROM report WHERE resolved = 0 ORDER BY created_at DESC LIMIT 50`,
    ).all<{ id: number; page: string | null; message: string; contact: string | null; created_at: string }>();
    return page(
      env,
      'Review queue',
      html`<h1>Review queue</h1>
      ${reports.results.length
        ? html`<h2>Error reports (${reports.results.length})</h2><div class="stack">${reports.results.map(
            (r) => html`<div class="card">
              <div class="meta" style="margin:0">${r.created_at} UTC${r.page ? html` · <a href="${r.page}">${r.page}</a>` : ''}${r.contact ? html` · ${r.contact}` : ''}</div>
              <div class="summary" style="white-space:pre-wrap">${r.message}</div>
              <form method="post" action="/admin/report/${r.id}" style="margin-top:8px"><button class="btn btn-outline" style="height:40px;padding:0 14px">Mark resolved</button></form>
            </div>`,
          )}</div><h2>Drafts</h2>`
        : ''}
      <div class="stack" style="margin-top:16px">
        ${results.length
          ? results.map(
              (r) => html`<a class="card" href="/admin/alert/${r.id}">
                <div class="name" style="font-size:17px">${r.source_title || r.source_url}</div>
                <div class="meta">${formatDate(r.published_at)} · ${r.source_name}</div></a>`,
            )
          : html`<p>No drafts waiting.</p>`}
      </div>
      <h2>Sources</h2>
      <pre style="font-size:13px;white-space:pre-wrap">${JSON.stringify(sources.results, null, 2)}</pre>`,
    );
  }

  const rm = url.pathname.match(/^\/admin\/report\/(\d+)$/);
  if (rm && req.method === 'POST') {
    const origin = req.headers.get('Origin');
    if (origin && origin !== url.origin) return new Response('Bad origin', { status: 403 });
    await env.DB.prepare(`UPDATE report SET resolved = 1 WHERE id = ?1`).bind(Number(rm[1])).run();
    return Response.redirect(`${url.origin}/admin`, 303);
  }

  const m = url.pathname.match(/^\/admin\/alert\/(\d+)$/);
  if (!m) return new Response('Not found', { status: 404 });
  const id = Number(m[1]);

  if (req.method === 'POST') {
    const origin = req.headers.get('Origin');
    if (origin && origin !== url.origin) return new Response('Bad origin', { status: 403 });
    const form = await req.formData();
    const action = String(form.get('action'));
    const orgIds = form.getAll('org').map(Number).filter(Boolean);
    const summary = String(form.get('summary') ?? '').trim();
    if (action === 'publish' && (!summary || orgIds.length === 0 && !form.get('no_org'))) {
      return new Response('A summary and at least one organisation (or "no organisation named") are required.', { status: 400 });
    }
    const status = action === 'publish' ? 'published' : action === 'reject' ? 'rejected' : 'draft';
    await env.DB.batch([
      env.DB.prepare(
        `UPDATE alert SET status = ?2, summary = ?3, published_at = ?4, channel = ?5, pattern_id = ?6, reviewed_at = datetime('now') WHERE id = ?1`,
      ).bind(id, status, summary || null, String(form.get('published_at')), String(form.get('channel')) || null,
        Number(form.get('pattern_id')) || null),
      env.DB.prepare(`DELETE FROM alert_org WHERE alert_id = ?1`).bind(id),
      ...orgIds.map((o) =>
        env.DB.prepare(`INSERT INTO alert_org (alert_id, org_id, role) VALUES (?1, ?2, ?3)`).bind(id, o, String(form.get(`role_${o}`) || 'sole')),
      ),
    ]);
    // Purge the cached public pages this alert appears on. Cache API purges are per data centre;
    // other locations expire within CACHE_SECONDS (index.ts).
    const slugs = await env.DB.prepare(
      `SELECT o.slug FROM alert_org ao JOIN org o ON o.id = ao.org_id WHERE ao.alert_id = ?1
       UNION SELECT '/scam/' || p.slug FROM alert a JOIN scam_pattern p ON p.id = a.pattern_id WHERE a.id = ?1`,
    ).bind(id).all<{ slug: string }>();
    const paths = ['/', '/latest', ...slugs.results.map((r) => (r.slug.startsWith('/') ? r.slug : `/o/${r.slug}`))];
    await Promise.all(paths.map((p) => caches.default.delete(new Request(`${url.origin}${p}`))));
    return Response.redirect(`${url.origin}/admin`, 303);
  }

  const alert = await env.DB.prepare(`SELECT * FROM alert WHERE id = ?1`).bind(id).first<{
    id: number; source_url: string; source_title: string | null; published_at: string; channel: string | null;
    pattern_id: number | null; summary: string | null; raw_text: string | null; status: string;
  }>();
  if (!alert) return new Response('Not found', { status: 404 });
  const [orgs, chosen, patterns] = await Promise.all([
    env.DB.prepare(`SELECT id, name FROM org ORDER BY name`).all<{ id: number; name: string }>(),
    env.DB.prepare(`SELECT org_id, role FROM alert_org WHERE alert_id = ?1`).bind(id).all<{ org_id: number; role: string }>(),
    env.DB.prepare(`SELECT id, name FROM scam_pattern ORDER BY sort`).all<{ id: number; name: string }>(),
  ]);
  const chosenMap = new Map(chosen.results.map((c) => [c.org_id, c.role]));
  const rawText = alert.raw_text ?? '(source text not stored, or cleared after 30 days)';

  return page(
    env,
    'Review alert',
    html`<h1>Review alert #${alert.id}</h1>
    <p><a href="${alert.source_url}" rel="noopener">${alert.source_title || alert.source_url} ↗</a> · status: ${alert.status}</p>
    <form method="post" class="stack">
      <label>Advisory date <input type="date" name="published_at" value="${alert.published_at}" required></label>
      <label>Channel <select name="channel"><option value="">Unknown</option>
        ${Object.entries(CHANNEL_LABEL).map(([k, v]) => html`<option value="${k}" ${k === alert.channel ? html`selected` : ''}>${v}</option>`)}
      </select></label>
      <label>Scam pattern <select name="pattern_id"><option value="">None</option>
        ${patterns.results.map((p) => html`<option value="${p.id}" ${p.id === alert.pattern_id ? html`selected` : ''}>${p.name}</option>`)}
      </select></label>
      <fieldset><legend>Organisations impersonated (suggested ones are ticked)</legend>
        ${orgs.results.map(
          (o) => html`<div><label style="display:inline;font-weight:400"><input type="checkbox" name="org" value="${o.id}" ${chosenMap.has(o.id) ? html`checked` : ''}> ${o.name}</label>
            <select name="role_${o.id}" aria-label="Role for ${o.name}">
              ${['sole', 'first_contact', 'handoff'].map((r) => html`<option ${chosenMap.get(o.id) === r ? html`selected` : ''}>${r}</option>`)}
            </select></div>`,
        )}
        <label style="font-weight:400"><input type="checkbox" name="no_org" value="1"> No organisation named</label>
      </fieldset>
      <label>Summary, in your own words (never paste source text)
        <textarea name="summary" rows="3" style="width:100%;font:inherit" required>${alert.summary ?? ''}</textarea></label>
      <div class="row">
        <button name="action" value="publish" class="btn btn-dark" style="padding:0 20px;border:0">Publish</button>
        <button name="action" value="reject" class="btn btn-outline" style="padding:0 20px">Reject</button>
        <button name="action" value="save" class="btn btn-outline" style="padding:0 20px">Save draft</button>
      </div>
    </form>
    <h2>Source text (private, for reference)</h2>
    <pre style="white-space:pre-wrap;font-size:14px;background:#fff;padding:12px;border-radius:8px">${rawText}</pre>`,
  );
}
