import type { Env } from '../env';
import { sgtDate } from '../status';
import { isAllowed } from './robots';
import { extractLinks, extractText, parsers } from './parsers';
import { sha256, suggestChannel, suggestOrgs, suggestPattern } from './suggest';

const DELAY_MS = 3000; // between requests to the same host
// Per run. Workers Free allows 50 subrequests per invocation; keep well under it.
// Any backlog drains over later runs.
const MAX_NEW_PER_SOURCE = 5;
const RAW_TTL_DAYS = 30;
const ROBOTS_TTL_MS = 24 * 3_600_000;
const AGENT_TOKEN = 'ScamAlertBot';

interface SourceRow {
  id: number;
  slug: string;
  name: string;
  list_url: string;
  parser: string;
  etag: string | null;
  last_modified: string | null;
  robots_txt: string | null;
  robots_fetched_at: string | null;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function politeFetch(env: Env, url: string, extra: Record<string, string> = {}): Promise<Response> {
  return fetch(url, {
    headers: { 'User-Agent': env.USER_AGENT, Accept: 'text/html', ...extra },
    redirect: 'follow',
  });
}

/** robots.txt for the source's origin, refreshed at most once a day. "" = no robots.txt. */
async function robotsFor(env: Env, src: SourceRow): Promise<string | null> {
  const fresh = src.robots_fetched_at && Date.now() - Date.parse(src.robots_fetched_at) < ROBOTS_TTL_MS;
  if (fresh && src.robots_txt !== null) return src.robots_txt;
  const res = await politeFetch(env, `${new URL(src.list_url).origin}/robots.txt`);
  let txt: string | null;
  if (res.status === 404) txt = '';
  else if (res.ok) txt = await res.text();
  else return null; // can't read it: caller treats as disallowed
  await env.DB.prepare(`UPDATE source SET robots_txt = ?2, robots_fetched_at = ?3 WHERE id = ?1`)
    .bind(src.id, txt, new Date().toISOString())
    .run();
  return txt;
}

/** Twice daily: poll each enabled source, create draft alerts for new advisories. */
export async function ingest(env: Env): Promise<void> {
  const { results: sources } = await env.DB.prepare(`SELECT * FROM source WHERE enabled = 1`).all<SourceRow>();
  const { results: aliases } = await env.DB.prepare(
    `SELECT org_id, alias FROM org_alias UNION SELECT id, lower(name) FROM org`,
  ).all<{ org_id: number; alias: string }>();
  const { results: patterns } = await env.DB.prepare(`SELECT id, slug FROM scam_pattern`).all<{ id: number; slug: string }>();
  const patternId = new Map(patterns.map((p) => [p.slug, p.id]));

  for (const src of sources) {
    const parser = parsers[src.parser];
    const now = new Date().toISOString();
    try {
      if (!parser) throw new Error(`unknown parser ${src.parser}`);
      const robots = await robotsFor(env, src);
      const allows = (url: string) => robots !== null && isAllowed(robots, AGENT_TOKEN, new URL(url).pathname);
      const listAllowed = allows(src.list_url);
      await env.DB.prepare(`UPDATE source SET robots_ok = ?2, last_polled_at = ?3 WHERE id = ?1`)
        .bind(src.id, listAllowed ? 1 : 0, now)
        .run();
      if (!listAllowed) throw new Error('robots.txt disallows the list page (or could not be read)');

      // Conditional request: an unchanged list page costs the site a tiny 304.
      const conditional: Record<string, string> = {};
      if (src.etag) conditional['If-None-Match'] = src.etag;
      if (src.last_modified) conditional['If-Modified-Since'] = src.last_modified;
      const listRes = await politeFetch(env, src.list_url, conditional);
      if (listRes.status === 304) {
        await env.DB.prepare(`UPDATE source SET last_ok_at = ?2, last_error = NULL WHERE id = ?1`).bind(src.id, now).run();
        console.log(JSON.stringify({ event: 'ingest_unchanged', source: src.slug }));
        continue;
      }
      if (!listRes.ok) throw new Error(`list page HTTP ${listRes.status}`);
      const etag = listRes.headers.get('ETag');
      const lastModified = listRes.headers.get('Last-Modified');
      const items = await extractLinks(listRes, src.list_url, parser);
      if (items.length === 0) throw new Error('list page returned zero advisory links (layout change?)');

      let created = 0;
      for (const item of items) {
        if (created >= MAX_NEW_PER_SOURCE) break;
        const hash = await sha256(item.url);
        const seen = await env.DB.prepare(`SELECT 1 FROM alert WHERE raw_hash = ?1`).bind(hash).first();
        if (seen || !allows(item.url)) continue;

        await sleep(DELAY_MS);
        const res = await politeFetch(env, item.url);
        if (!res.ok) continue;
        const { title, text } = await extractText(res);
        const haystack = `${item.title} ${title} ${text}`;
        const pattern = suggestPattern(haystack);
        const inserted = await env.DB.prepare(
          `INSERT INTO alert (source_id, pattern_id, source_url, source_title, published_at, channel, status, raw_hash, raw_text)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, 'draft', ?7, ?8) RETURNING id`,
        )
          .bind(src.id, pattern ? patternId.get(pattern) ?? null : null, item.url, item.title || title,
            item.date ?? sgtDate(new Date()), suggestChannel(haystack), hash, text.slice(0, 50_000))
          .first<{ id: number }>();
        const orgIds = suggestOrgs(haystack, aliases);
        if (inserted && orgIds.length) {
          await env.DB.batch(
            orgIds.map((o) => env.DB.prepare(`INSERT OR IGNORE INTO alert_org (alert_id, org_id) VALUES (?1, ?2)`).bind(inserted.id, o)),
          );
        }
        created++;
      }
      // Only remember the validators once every new item has been drafted, so a capped run re-reads the page next time.
      const drained = created < MAX_NEW_PER_SOURCE;
      await env.DB.prepare(
        `UPDATE source SET last_ok_at = ?2, last_error = NULL, etag = ?3, last_modified = ?4 WHERE id = ?1`,
      )
        .bind(src.id, now, drained ? etag : null, drained ? lastModified : null)
        .run();
      console.log(JSON.stringify({ event: 'ingest_ok', source: src.slug, listed: items.length, created }));
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await env.DB.prepare(`UPDATE source SET last_error = ?2 WHERE id = ?1`).bind(src.id, message).run();
      console.error(JSON.stringify({ event: 'ingest_error', source: src.slug, message }));
    }
  }
}

/** Daily: clear stored advisory text past its TTL and flag sources that have been failing for 48h. */
export async function cleanup(env: Env): Promise<void> {
  await env.DB.prepare(
    `UPDATE alert SET raw_text = NULL WHERE raw_text IS NOT NULL AND created_at < datetime('now', ?1)`,
  )
    .bind(`-${RAW_TTL_DAYS} days`)
    .run();

  const stale = new Date(Date.now() - 48 * 3_600_000).toISOString();
  const { results } = await env.DB.prepare(
    `SELECT slug, last_error, last_ok_at FROM source WHERE enabled = 1 AND (last_ok_at IS NULL OR last_ok_at < ?1)`,
  )
    .bind(stale)
    .all();
  // TODO: send an email (e.g. via Email Workers or a webhook) instead of only logging.
  for (const s of results) console.error(JSON.stringify({ event: 'source_unhealthy', ...s }));
}
