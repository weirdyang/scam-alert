export interface Env {
  DB: D1Database;
  SITE_NAME: string;
  USER_AGENT: string;
  ACTIVE_DAYS: string;
  RECENT_DAYS: string;
  /** Formspree form id for the public "Report an error" form. */
  FORMSPREE_FORM_ID: string;
  /** Secret. Password for /admin. Until it is set, /admin refuses everyone. */
  ADMIN_PASSWORD?: string;
  /** Set to "1" in .dev.vars only. Skips the Access check on /admin locally. Never set in production. */
  ADMIN_DEV_BYPASS?: string;
}

export function windows(env: Env) {
  return { active: Number(env.ACTIVE_DAYS) || 30, recent: Number(env.RECENT_DAYS) || 90 };
}
