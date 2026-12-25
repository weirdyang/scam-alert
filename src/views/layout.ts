import { html, raw, type Raw } from '../html';
import type { Status } from '../status';
import { STATUS_LABEL, formatDate, sgtDateOf } from '../status';

const CSS = `
:root{--bg:#F6F6F3;--card:#fff;--line:#E2E2DC;--ink:#15171C;--muted:#4F5460;--body:#3E434D;--accent:#1E4FD8;--accent-ink:#163BA6;
--red:#C8331F;--red-bg:#FDE8E6;--red-ink:#9E2418;--red-deep:#5A1A12;--amber-bg:#FDF1D7;--amber-ink:#7F4505;--grey-bg:#ECEDEF;--chip-bg:#E8EEFC}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.45 Inter,system-ui,sans-serif}
a{color:var(--accent)}a:hover{color:var(--accent-ink)}
.wrap{max-width:560px;margin:0 auto;padding:0 20px 32px}
.top{display:flex;align-items:center;justify-content:space-between;padding:18px 0 8px}
.brand{font:700 20px 'Space Grotesk',Inter,sans-serif;color:var(--ink);text-decoration:none}
.toplink{font-size:15px;font-weight:600;text-decoration:none;padding:12px 0}
h1{font:700 30px/1.15 'Space Grotesk',Inter,sans-serif;margin:12px 0 10px}
h2{font-size:19px;margin:32px 0 10px}
.lede{color:var(--muted);margin:0}
.kicker{font-size:14px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:var(--muted);margin-top:12px}
label{display:block;font-size:15px;font-weight:600;margin:16px 0 6px}
.search{display:flex;gap:8px}
.search input{flex:1;min-width:0;height:56px;padding:0 16px;font:inherit;font-size:18px;border:2px solid var(--ink);border-radius:12px;background:#fff;color:var(--ink)}
.search button{height:56px;padding:0 18px;font:inherit;font-weight:700;border:0;border-radius:12px;background:var(--ink);color:#fff;cursor:pointer}
input:focus,button:focus,a:focus{outline:3px solid var(--accent);outline-offset:2px}
.stack{display:flex;flex-direction:column;gap:10px}
.card{display:block;padding:16px;background:var(--card);border:1px solid var(--line);border-radius:14px;color:var(--ink);text-decoration:none}
.card .name{font-size:18px;font-weight:600}
.card .meta{font-size:15px;color:var(--muted);margin-top:6px}
.card .summary{font-size:15px;color:var(--body);margin-top:6px}
.row{display:flex;align-items:center;gap:12px}
.row .grow{flex:1}
.pill{display:inline-block;font-size:14px;font-weight:600;padding:4px 10px;border-radius:999px;margin-top:8px}
.pill-active{background:var(--red-bg);color:var(--red-ink)}
.pill-recent{background:var(--amber-bg);color:var(--amber-ink)}
.pill-none{background:var(--grey-bg);color:var(--body)}
.pill-chan{background:var(--chip-bg);color:var(--accent-ink);margin:0}
.chips{display:flex;flex-wrap:wrap;gap:8px}
.chip{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 14px;background:var(--red-bg);color:var(--red-ink);border-radius:999px;font-weight:600;text-decoration:none}
.chip::before{content:"";width:8px;height:8px;border-radius:50%;background:var(--red)}
.note{font-size:14px;color:var(--muted);margin:8px 0 0}
.banner{border-radius:16px;padding:18px;border:2px solid}
.banner-active{background:var(--red-bg);border-color:var(--red);color:var(--red-deep)}
.banner-recent{background:var(--amber-bg);border-color:#C98A1C;color:#5C3304}
.banner-none{background:var(--grey-bg);border-color:#C5C7CC;color:var(--body)}
.banner strong{display:block;font-size:20px}
.dark{background:var(--ink);color:#fff;border-radius:16px;padding:20px;margin-top:20px}
.dark p{color:#D5D7DC;margin:8px 0 12px;font-size:16px}
.btn{display:flex;align-items:center;justify-content:center;height:52px;border-radius:12px;font-weight:700;text-decoration:none}
.btn-light{background:#fff;color:var(--ink)}
.btn-dark{background:var(--ink);color:#fff}
.btn-outline{background:#fff;color:var(--ink);border:2px solid var(--ink)}
ol.steps{list-style:none;margin:0;padding:0}
ol.steps li{display:flex;gap:14px}
.rail{display:flex;flex-direction:column;align-items:center}
.num{width:32px;height:32px;flex:none;border-radius:50%;background:var(--ink);color:#fff;font-size:15px;font-weight:700;display:flex;align-items:center;justify-content:center}
.line{width:2px;flex:1;background:#D3D4CE}
.step{padding:4px 0 20px}
.step .t{font-weight:600}
.step .b{font-size:15px;color:var(--body)}
li.ask .num{background:var(--red)}
li.ask .step{flex:1;margin-bottom:20px;padding:14px;background:var(--red-bg);border:2px solid var(--red);border-radius:14px}
li.ask .t{color:var(--red-ink);font-weight:700}
li.ask .b{color:var(--red-deep)}
.flags{list-style:none;margin:0;padding:16px;background:#fff;border:1px solid var(--line);border-radius:14px;display:flex;flex-direction:column;gap:12px}
.flags li::before{content:"⚠ ";color:var(--red)}
.filters{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
.filters a{display:inline-flex;align-items:center;min-height:44px;padding:0 16px;border-radius:999px;border:2px solid var(--ink);font-weight:600;text-decoration:none;color:var(--ink);background:#fff}
.filters a[aria-current]{background:var(--ink);color:#fff}
footer.site{font-size:13px;color:var(--muted);margin-top:28px}
`;

export type Freshness = { updated: string | null; checked: string | null };

function freshLine(f?: Freshness): Raw | '' {
  if (!f?.updated) return '';
  return html`<p class="note" style="margin:0">Updated ${formatDate(sgtDateOf(f.updated))}${
    f.checked ? html` · Sources checked ${formatDate(sgtDateOf(f.checked), false)}` : ''
  }</p>`;
}

export function layout(opts: { title: string; siteName: string; body: Raw; description?: string; path?: string; fresh?: Freshness }): Raw {
  return html`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${opts.title}</title>
<meta name="description" content="${opts.description ?? 'Check whether scammers in Singapore are pretending to be an organisation, and how the scam works.'}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&family=Space+Grotesk:wght@700&display=swap">
<style>${raw(CSS)}</style>
</head>
<body>
<div class="wrap">
<header class="top">
  <a class="brand" href="/">${opts.siteName}</a>
  <a class="toplink" href="/latest">Latest alerts</a>
</header>
${freshLine(opts.fresh)}
<main>${opts.body}</main>
<footer class="site">
  ${helpBox()}
  <p>${opts.siteName} is an independent site. It is not run by or affiliated with the Singapore Government, SPF, ScamShield or any organisation listed. Summaries are written with AI and link to the original advisories. <a href="/report${opts.path && opts.path !== '/report' ? `?page=${encodeURIComponent(opts.path)}` : ''}">Report an error on this page</a> · <a href="/about">About</a></p>
</footer>
</div>
</body>
</html>`;
}

export function helpBox(): Raw {
  return html`<div class="dark">
    <strong style="font-size:18px">Got a suspicious call or message?</strong>
    <p>Check it with the ScamShield app, or call the ScamShield helpline. Lost money? File a police report.</p>
    <a class="btn btn-light" href="tel:1799">Call 1799</a>
  </div>`;
}

export function statusPill(status: Status): Raw {
  return html`<span class="pill pill-${status}">${STATUS_LABEL[status]}</span>`;
}
