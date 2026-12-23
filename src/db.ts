// All D1 access. Every public query filters on status = 'published'.

export interface OrgRow {
  id: number;
  slug: string;
  name: string;
  short_name: string;
  sector: string;
  official_contact: string | null;
  official_url: string | null;
  last_alert: string | null;
  last_channel: string | null;
}

export interface AlertRow {
  id: number;
  published_at: string;
  channel: string | null;
  summary: string | null;
  source_url: string;
  source_name: string;
  pattern_id: number | null;
  pattern_slug: string | null;
  pattern_name: string | null;
  orgs: string | null; // "MAS|mas|handoff;;YouTrip|youtrip|first_contact"
}

export interface PatternRow {
  id: number;
  slug: string;
  name: string;
  ask: string;
}

export interface StepRow {
  position: number;
  title: string;
  body: string;
  is_ask: number;
}

const ORG_SELECT = `
  SELECT o.*,
    (SELECT MAX(a.published_at) FROM alert a JOIN alert_org ao ON ao.alert_id = a.id
      WHERE ao.org_id = o.id AND a.status = 'published') AS last_alert,
    (SELECT a.channel FROM alert a JOIN alert_org ao ON ao.alert_id = a.id
      WHERE ao.org_id = o.id AND a.status = 'published' ORDER BY a.published_at DESC LIMIT 1) AS last_channel
  FROM org o`;

const ALERT_SELECT = `
  SELECT a.id, a.published_at, a.channel, a.summary, a.source_url, s.name AS source_name,
    a.pattern_id, p.slug AS pattern_slug, p.name AS pattern_name,
    (SELECT group_concat(o.short_name || '|' || o.slug || '|' || ao.role, ';;')
       FROM alert_org ao JOIN org o ON o.id = ao.org_id WHERE ao.alert_id = a.id) AS orgs
  FROM alert a
  JOIN source s ON s.id = a.source_id
  LEFT JOIN scam_pattern p ON p.id = a.pattern_id`;

export function parseOrgs(orgs: string | null): { name: string; slug: string; role: string }[] {
  if (!orgs) return [];
  const order: Record<string, number> = { first_contact: 0, sole: 1, handoff: 2 };
  return orgs
    .split(';;')
    .map((part) => {
      const [name = '', slug = '', role = 'sole'] = part.split('|');
      return { name, slug, role };
    })
    .sort((a, b) => (order[a.role] ?? 1) - (order[b.role] ?? 1) || a.name.localeCompare(b.name));
}

/** Orgs with an alert on or after `sinceDate`, newest first. */
export async function activeOrgs(db: D1Database, sinceDate: string): Promise<OrgRow[]> {
  const { results } = await db
    .prepare(`SELECT * FROM (${ORG_SELECT}) WHERE last_alert >= ?1 ORDER BY last_alert DESC, name`)
    .bind(sinceDate)
    .all<OrgRow>();
  return results;
}

export async function searchOrgs(db: D1Database, q: string): Promise<OrgRow[]> {
  const like = `%${q.toLowerCase().replace(/[%_]/g, '')}%`;
  const { results } = await db
    .prepare(
      `SELECT * FROM (${ORG_SELECT}) x
       WHERE lower(x.name) LIKE ?1 OR lower(x.short_name) LIKE ?1
          OR x.id IN (SELECT org_id FROM org_alias WHERE alias LIKE ?1)
       ORDER BY (x.last_alert IS NULL), x.last_alert DESC, x.name
       LIMIT 20`,
    )
    .bind(like)
    .all<OrgRow>();
  return results;
}

export async function orgBySlug(db: D1Database, slug: string): Promise<OrgRow | null> {
  return db.prepare(`SELECT * FROM (${ORG_SELECT}) WHERE slug = ?1`).bind(slug).first<OrgRow>();
}

export async function alertsForOrg(db: D1Database, orgId: number, sinceDate: string): Promise<AlertRow[]> {
  const { results } = await db
    .prepare(
      `${ALERT_SELECT}
       WHERE a.status = 'published' AND a.published_at >= ?2
         AND a.id IN (SELECT alert_id FROM alert_org WHERE org_id = ?1)
       ORDER BY a.published_at DESC`,
    )
    .bind(orgId, sinceDate)
    .all<AlertRow>();
  return results;
}

export async function latestAlerts(db: D1Database, channels: string[], limit = 50): Promise<AlertRow[]> {
  const filter = channels.length ? `AND a.channel IN (${channels.map(() => '?').join(',')})` : '';
  const { results } = await db
    .prepare(`${ALERT_SELECT} WHERE a.status = 'published' ${filter} ORDER BY a.published_at DESC, a.id DESC LIMIT ${limit}`)
    .bind(...channels)
    .all<AlertRow>();
  return results;
}

export async function patternsWithOrgs(db: D1Database, sinceDate: string) {
  const { results } = await db
    .prepare(
      `SELECT p.id, p.slug, p.name, p.ask,
         (SELECT group_concat(DISTINCT o.short_name) FROM alert a
            JOIN alert_org ao ON ao.alert_id = a.id JOIN org o ON o.id = ao.org_id
           WHERE a.pattern_id = p.id AND a.status = 'published' AND a.published_at >= ?1) AS org_names,
         (SELECT group_concat(DISTINCT a.channel) FROM alert a
           WHERE a.pattern_id = p.id AND a.status = 'published' AND a.published_at >= ?1) AS channels
       FROM scam_pattern p ORDER BY p.sort`,
    )
    .bind(sinceDate)
    .all<PatternRow & { org_names: string | null; channels: string | null }>();
  return results;
}

export async function patternBySlug(db: D1Database, slug: string) {
  const pattern = await db.prepare(`SELECT * FROM scam_pattern WHERE slug = ?1`).bind(slug).first<PatternRow>();
  if (!pattern) return null;
  const [steps, flags] = await Promise.all([
    db.prepare(`SELECT * FROM pattern_step WHERE pattern_id = ?1 ORDER BY position`).bind(pattern.id).all<StepRow>(),
    db.prepare(`SELECT text FROM pattern_flag WHERE pattern_id = ?1 ORDER BY position`).bind(pattern.id).all<{ text: string }>(),
  ]);
  return { pattern, steps: steps.results, flags: flags.results.map((f) => f.text) };
}

export async function orgsForPattern(db: D1Database, patternId: number, sinceDate: string) {
  const { results } = await db
    .prepare(
      `SELECT o.slug, o.name, o.short_name, MAX(a.published_at) AS last_alert
       FROM alert a JOIN alert_org ao ON ao.alert_id = a.id JOIN org o ON o.id = ao.org_id
       WHERE a.pattern_id = ?1 AND a.status = 'published' AND a.published_at >= ?2
       GROUP BY o.id ORDER BY last_alert DESC, o.name`,
    )
    .bind(patternId, sinceDate)
    .all<{ slug: string; name: string; short_name: string; last_alert: string }>();
  return results;
}

/** Date of the newest published alert for a scam pattern, whether or not it names an organisation. */
export async function lastAlertForPattern(db: D1Database, patternId: number): Promise<string | null> {
  const row = await db
    .prepare(`SELECT MAX(published_at) AS d FROM alert WHERE pattern_id = ?1 AND status = 'published'`)
    .bind(patternId)
    .first<{ d: string | null }>();
  return row?.d ?? null;
}

/**
 * updated: when an alert was last published by the reviewer.
 * checked: the oldest successful check across enabled sources, so one broken source shows up as stale.
 */
export async function freshness(db: D1Database): Promise<{ updated: string | null; checked: string | null }> {
  const row = await db
    .prepare(
      `SELECT (SELECT MAX(reviewed_at) FROM alert WHERE status = 'published') AS updated,
              (SELECT MIN(last_ok_at) FROM source WHERE enabled = 1) AS checked`,
    )
    .first<{ updated: string | null; checked: string | null }>();
  return { updated: row?.updated ?? null, checked: row?.checked ?? null };
}

export async function lastUpdated(db: D1Database): Promise<string | null> {
  const row = await db
    .prepare(`SELECT MAX(published_at) AS d FROM alert WHERE status = 'published'`)
    .first<{ d: string | null }>();
  return row?.d ?? null;
}
