export interface Env {
  DB: D1Database;
  SITE_NAME: string;
  USER_AGENT: string;
  ACTIVE_DAYS: string;
  RECENT_DAYS: string;
  /** Cloudflare Access team domain, e.g. "https://yourteam.cloudflareaccess.com". */
  ACCESS_TEAM_DOMAIN?: string;
  /** AUD tag of the Access application that protects /admin. */
  ACCESS_AUD?: string;
  /** Set to "1" in .dev.vars only. Skips the Access check on /admin locally. Never set in production. */
  ADMIN_DEV_BYPASS?: string;
}

export function windows(env: Env) {
  return { active: Number(env.ACTIVE_DAYS) || 30, recent: Number(env.RECENT_DAYS) || 90 };
}
