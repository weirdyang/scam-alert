// Keyword rules that pre-fill a draft for the reviewer. Suggestions only: nothing here publishes.

export function suggestChannel(text: string): string | null {
  const t = text.toLowerCase();
  if (/imessage/.test(t)) return 'imessage';
  if (/whatsapp/.test(t)) return 'whatsapp';
  if (/\bsms\b|text message/.test(t)) return 'sms';
  if (/e-?mail/.test(t)) return 'email';
  if (/facebook|instagram|tiktok|\bads?\b|advertisement/.test(t)) return 'ad';
  if (/chat group|telegram group|investment group/.test(t)) return 'chat_group';
  if (/\bcall(s|ed|er)?\b|phone/.test(t)) return 'call';
  return null;
}

export function suggestPattern(text: string): string | null {
  const t = text.toLowerCase();
  if (/(hand(ed)? over|collect).{0,40}(cash|jewel|valuable)|void deck/.test(t)) return 'cash-collection';
  if (/parcel|courier|delivery/.test(t) && /address/.test(t)) return 'fake-delivery';
  if (/suspend/.test(t) && /card|account/.test(t)) return 'card-suspended';
  if (/recover(y)? (service|losses)|scam recovery/.test(t)) return 'fake-recovery';
  if (/investment/.test(t) && /group|chat/.test(t)) return 'investment-group';
  if (/bill|road tax|licen[cs]e|fine/.test(t) && /link|pay/.test(t)) return 'bill-payment-link';
  return null;
}

/** Org ids whose name or alias appears in the text. */
export function suggestOrgs(text: string, aliases: { org_id: number; alias: string }[]): number[] {
  const t = ` ${text.toLowerCase()} `;
  const hits = new Set<number>();
  for (const { org_id, alias } of aliases) {
    if (alias.length < 3) continue;
    const re = new RegExp(`[^a-z0-9]${alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[^a-z0-9]`);
    if (re.test(t)) hits.add(org_id);
  }
  return [...hits];
}

export async function sha256(input: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
