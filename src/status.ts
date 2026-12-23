export type Status = 'active' | 'recent' | 'none';

export const STATUS_LABEL: Record<Status, string> = {
  active: 'Being impersonated',
  recent: 'Recently impersonated',
  // Never "safe": absence of an alert is not evidence of safety.
  none: 'No recent alerts found',
};

const DAY = 86_400_000;

/** Whole days between an ISO date (YYYY-MM-DD, treated as SGT calendar date) and `now`. */
export function daysSince(isoDate: string, now: Date): number {
  const then = Date.parse(`${isoDate}T00:00:00+08:00`);
  const sgtToday = Date.parse(`${sgtDate(now)}T00:00:00+08:00`);
  return Math.floor((sgtToday - then) / DAY);
}

/** SGT calendar date of a stored UTC timestamp: SQLite "YYYY-MM-DD HH:MM:SS" or ISO 8601. */
export function sgtDateOf(utc: string): string {
  return sgtDate(new Date(utc.includes('T') ? utc : `${utc.replace(' ', 'T')}Z`));
}

export function sgtDate(now: Date): string {
  return new Date(now.getTime() + 8 * 3_600_000).toISOString().slice(0, 10);
}

export function statusFor(lastAlert: string | null, now: Date, activeDays: number, recentDays: number): Status {
  if (!lastAlert) return 'none';
  const d = daysSince(lastAlert, now);
  if (d <= activeDays) return 'active';
  if (d <= recentDays) return 'recent';
  return 'none';
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2026-12-01" -> "1 Dec 2026" (or "1 Dec" when withYear is false). */
export function formatDate(isoDate: string, withYear = true): string {
  const [y, m, d] = isoDate.split('-');
  const label = `${Number(d)} ${MONTHS[Number(m) - 1]}`;
  return withYear ? `${label} ${y}` : label;
}

export const CHANNEL_LABEL: Record<string, string> = {
  call: 'Phone call',
  sms: 'SMS',
  imessage: 'iMessage',
  whatsapp: 'WhatsApp',
  message: 'Message',
  email: 'Email',
  ad: 'Online ad',
  chat_group: 'Chat group',
  other: 'Other',
};

export const CHANNEL_FILTERS: { id: string; label: string; channels: string[] }[] = [
  { id: 'all', label: 'All', channels: [] },
  { id: 'calls', label: 'Calls', channels: ['call'] },
  { id: 'messages', label: 'Messages', channels: ['sms', 'imessage', 'whatsapp', 'message', 'chat_group'] },
  { id: 'email', label: 'Email', channels: ['email'] },
  { id: 'ads', label: 'Ads', channels: ['ad'] },
];
