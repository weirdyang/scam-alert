import { html, type Raw } from '../html';
import type { AlertRow, OrgRow, PatternRow, StepRow } from '../db';
import { parseOrgs } from '../db';
import { CHANNEL_FILTERS, CHANNEL_LABEL, STATUS_LABEL, formatDate, type Status } from '../status';
import { statusPill } from './layout';

export type OrgWithStatus = OrgRow & { status: Status };

function channelLabel(c: string | null): string {
  return c ? CHANNEL_LABEL[c] ?? c : '';
}

function orgMeta(o: OrgWithStatus): string {
  if (o.status === 'none') return 'Nothing in the last 90 days. Still check with 1799 if unsure.';
  return `Last alert ${formatDate(o.last_alert!, false)}${o.last_channel ? ` · ${channelLabel(o.last_channel)}` : ''}`;
}

function searchForm(q: string): Raw {
  return html`<form class="search" action="/" method="get" role="search">
    <input id="q" name="q" type="search" value="${q}" placeholder="e.g. DBS, CPF" autocomplete="off" aria-label="Organisation name">
    <button type="submit">Check</button>
  </form>`;
}

export function homePage(p: {
  q: string;
  results: OrgWithStatus[] | null;
  active: OrgRow[];
  patterns: (PatternRow & { org_names: string | null; channels: string | null })[];
}): Raw {
  const results = p.results
    ? html`<section class="stack" style="margin-top:20px" aria-live="polite">
        ${p.results.map(
          (o) => html`<a class="card" href="/o/${o.slug}">
            <div class="name">${o.name}</div>
            ${statusPill(o.status)}
            <div class="meta">${orgMeta(o)}</div>
          </a>`,
        )}
        ${p.results.length === 0
          ? html`<div class="card" style="background:var(--grey-bg)">
              <div class="name" style="font-size:17px">No alerts found for “${p.q}”</div>
              <div class="summary">This doesn't mean it's safe. Check the message with ScamShield or call 1799.</div>
            </div>`
          : ''}
      </section>`
    : '';

  const home = p.results
    ? ''
    : html`
      <h2>Being impersonated now</h2>
      <div class="chips">${p.active.map((o) => html`<a class="chip" href="/o/${o.slug}">${o.short_name}</a>`)}</div>
      <p class="note">Advisories from the last 30 days${p.active[0]?.last_alert ? html` · latest ${formatDate(p.active[0].last_alert)}` : ''}</p>

      <h2>What are they asking you to do?</h2>
      <p class="lede" style="font-size:15px;margin-bottom:10px">Pick the one that matches. We'll show how the scam plays out.</p>
      <div class="stack">
        ${p.patterns.map(
          (pt) => html`<a class="card row" href="/scam/${pt.slug}">
            <div class="grow">
              <div class="name" style="font-size:17px">${pt.ask}</div>
              <div class="meta" style="font-size:14px">${patternSeen(pt)}</div>
            </div>
            <span aria-hidden="true">›</span>
          </a>`,
        )}
      </div>
      <p><a href="/latest" style="font-weight:600">See all latest alerts →</a></p>`;

  return html`
    <h1>Who is contacting you?</h1>
    <p class="lede">Type the organisation's name to see if scammers are pretending to be them right now.</p>
    <label for="q">Organisation name</label>
    ${searchForm(p.q)}
    ${results}
    ${home}`;
}

function patternSeen(pt: { org_names: string | null; channels: string | null }): string {
  const ch = (pt.channels ?? '').split(',').filter(Boolean).map(channelLabel);
  const orgs = (pt.org_names ?? '').split(',').filter(Boolean);
  if (!orgs.length && !ch.length) return 'No alerts in the last 30 days';
  const shown = orgs.slice(0, 4).join(', ') + (orgs.length > 4 ? ` +${orgs.length - 4}` : '');
  const via = ch.length ? `${[...new Set(ch)].join(', ')}` : '';
  return orgs.length ? `${via}${via ? ' posing as ' : 'Posing as '}${shown}` : `${via}, no organisation named`;
}

function steps(list: StepRow[]): Raw {
  return html`<ol class="steps">
    ${list.map(
      (s, i) => html`<li class="${s.is_ask ? 'ask' : ''}">
        <div class="rail"><div class="num">${s.position}</div>${i < list.length - 1 ? html`<div class="line"></div>` : ''}</div>
        <div class="step">
          <div class="t">${s.title}</div>
          <div class="b">${s.body}</div>
          ${s.is_ask ? html`<div class="b" style="font-weight:600;margin-top:6px">This is the scam. Stop and call 1799.</div>` : ''}
        </div>
      </li>`,
    )}
  </ol>`;
}

function sourceHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return 'source';
  }
}

function alertCard(a: AlertRow): Raw {
  const orgs = parseOrgs(a.orgs);
  const orgLine = orgs.length
    ? orgs.map((o, i) => html`${i ? (o.role === 'handoff' ? ', then ' : ', ') : ''}<a href="/o/${o.slug}">${o.name}</a>`)
    : 'No organisation named';
  return html`<article class="card">
    <div class="row" style="justify-content:space-between">
      <span style="font-size:14px;font-weight:600;color:var(--muted)">${formatDate(a.published_at)}</span>
      ${a.channel ? html`<span class="pill pill-chan">${channelLabel(a.channel)}</span>` : ''}
    </div>
    <div class="name" style="font-size:17px;margin-top:8px">${orgLine}</div>
    <div class="summary">${a.summary}</div>
    <div class="meta" style="font-size:14px">
      ${a.pattern_slug ? html`<a href="/scam/${a.pattern_slug}">${a.pattern_name}</a> · ` : ''}
      Source: <a href="${a.source_url}" rel="noopener">${sourceHost(a.source_url)} ↗</a>
    </div>
  </article>`;
}

export function orgPage(p: {
  org: OrgWithStatus;
  alerts: AlertRow[];
  patterns: { pattern: PatternRow; steps: StepRow[] }[];
}): Raw {
  const o = p.org;
  const count30 = p.alerts.length;
  const bannerText =
    o.status === 'none'
      ? 'We found no advisories about this organisation in the last 90 days. That does not mean a message is safe.'
      : `${count30} alert${count30 === 1 ? '' : 's'} in the last 90 days. Latest on ${formatDate(o.last_alert!)}.`;

  return html`
    <h1>${o.name}</h1>
    <div class="banner banner-${o.status}" role="status">
      <strong>${STATUS_LABEL[o.status]}</strong>
      <span>${bannerText}</span>
    </div>

    ${o.official_contact
      ? html`<p class="note">Official contact (from ${o.short_name}'s own website): <strong>${o.official_contact}</strong></p>`
      : ''}

    ${p.patterns.map(
      ({ pattern, steps: st }) => html`
      <h2>How this scam plays out</h2>
      <p class="lede" style="font-size:15px;margin-bottom:14px">${pattern.name}. Find the step you're at. If you've reached the red step, stop and call 1799.</p>
      ${steps(st)}
      <p><a href="/scam/${pattern.slug}" style="font-weight:600">Other organisations used in this scam →</a></p>`,
    )}

    ${p.alerts.length
      ? html`<h2>Alerts</h2><div class="stack">${p.alerts.map(alertCard)}</div>`
      : ''}

    ${o.status === 'none'
      ? ''
      : html`<p style="margin-top:24px"><a class="btn btn-outline" href="https://wa.me/?text=${encodeURIComponent(
          `Scammers have been pretending to be ${o.name}. Check before you reply: https://scam.wdym.fyi/o/${o.slug}`,
        )}">Warn family on WhatsApp</a></p>`}`;
}

export function patternPage(p: {
  pattern: PatternRow;
  steps: StepRow[];
  flags: string[];
  orgs: { slug: string; name: string; last_alert: string }[];
  lastAlert: string | null;
  status: Status;
}): Raw {
  const orgNote = p.orgs.length
    ? ` ${p.orgs.length} organisation${p.orgs.length === 1 ? ' was' : 's were'} used for it in the last 30 days.`
    : '';
  const heading = { active: 'Active right now', recent: 'Seen recently', none: 'No recent alerts' }[p.status];
  const text =
    p.status === 'none' || !p.lastAlert
      ? 'No advisories about this scam in the last 90 days.'
      : `Latest advisory on ${formatDate(p.lastAlert)}.${orgNote}`;
  return html`
    <div class="kicker">Scam pattern</div>
    <h1>${p.pattern.name}</h1>
    <div class="banner banner-${p.status}" role="status">
      <strong>${heading}</strong>
      <span>${text}</span>
    </div>

    ${p.flags.length ? html`<h2>Spot it fast</h2><ul class="flags">${p.flags.map((f) => html`<li>${f}</li>`)}</ul>` : ''}

    <h2>How it plays out</h2>
    ${steps(p.steps)}

    ${p.orgs.length
      ? html`<h2>Organisations used in this scam</h2>
        <div class="stack">${p.orgs.map(
          (o) => html`<a class="card row" href="/o/${o.slug}">
            <span class="grow name" style="font-size:17px">${o.name}</span>
            <span class="pill pill-active" style="margin:0">${formatDate(o.last_alert, false)}</span>
          </a>`,
        )}</div>`
      : ''}`;
}

export function latestPage(p: { alerts: AlertRow[]; filter: string }): Raw {
  return html`
    <h1>Latest alerts</h1>
    <p class="lede">From official advisories, mostly SPF and ScamShield, newest first. Each alert links to its source.</p>
    <nav class="filters" aria-label="Filter by how scammers contact you">
      ${CHANNEL_FILTERS.map(
        (f) => html`<a href="/latest${f.id === 'all' ? '' : `?channel=${f.id}`}" ${f.id === p.filter ? html`aria-current="page"` : ''}>${f.label}</a>`,
      )}
    </nav>
    <p class="note">${p.alerts.length} alert${p.alerts.length === 1 ? '' : 's'}</p>
    <div class="stack" style="margin-top:12px">${p.alerts.map(alertCard)}</div>`;
}

export function aboutPage(siteName: string): Raw {
  return html`
    <h1>About ${siteName}</h1>
    <p>${siteName} collects public scam advisories from the Singapore Police Force, ScamShield and the organisations themselves, and shows which organisations scammers are currently pretending to be.</p>
    <p>Entries are written and published using AI, working from the advisory each one links to. A person does not check every entry before it appears, so mistakes are possible. Please read the original advisory before relying on an entry.</p>
    <p>We are independent and not affiliated with any government agency or organisation listed. We never ask for your personal details, passwords or payments.</p>
    <h2>Report an error</h2>
    <p>If something here is wrong, <a href="/report">tell us with the report form</a>. Reports are checked and errors fixed as soon as possible.</p>`;
}

export function reportPage(p: { page: string; formId: string }): Raw {
  // Submissions go to Formspree, which emails them on; nothing is stored on this site.
  return html`
    <h1>Report an error</h1>
    <p class="lede">Tell us what's wrong and we'll check it. Please don't include passwords, card numbers or other private details.</p>
    <form method="post" action="https://formspree.io/f/${p.formId}" class="stack" style="margin-top:12px">
      <input type="hidden" name="_subject" value="Scam alert: error report">
      <input type="hidden" name="page" value="${p.page ? `https://scam.wdym.fyi${p.page}` : ''}">
      ${p.page && p.page !== '/' ? html`<p class="note">Page: scam.wdym.fyi${p.page}</p>` : ''}
      <label for="message">What's wrong?</label>
      <textarea id="message" name="message" rows="5" maxlength="2000" required style="width:100%;font:inherit;padding:12px;border:2px solid var(--ink);border-radius:12px"></textarea>
      <label for="email">Your email (optional, only if you'd like a reply)</label>
      <input id="email" name="email" type="email" maxlength="200" autocomplete="email" style="height:48px;padding:0 12px;font:inherit;border:2px solid var(--ink);border-radius:12px">
      <input type="text" name="_gotcha" tabindex="-1" autocomplete="off" aria-hidden="true" style="position:absolute;left:-9999px">
      <button type="submit" class="btn btn-dark" style="border:0;margin-top:8px;font:inherit;font-weight:700">Send report</button>
    </form>`;
}

export function notFoundPage(): Raw {
  return html`<h1>Page not found</h1><p><a href="/">Back to search</a></p>`;
}
