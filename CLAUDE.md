# Impostor Watch

Mobile-first public site for Singapore: type an organisation's name and see whether scammers are currently pretending to be it, and how that scam plays out step by step. Cloudflare Workers (free plan) + D1. Server-rendered HTML, no client JS. Live at https://scam.wdym.fyi (repo: weirdyang/scam-alert).

- Build plan: https://claude.ai/artifact/7aHygjRsVKcjgaGbpSGES7
- UI mockup: https://claude.ai/artifact/F95nwRs2fNfA5ttTD5V443

## Commands

```
npm install
npm run db:reset:local   # migrate + seed local D1
npm run dev              # http://localhost:8787 (put ADMIN_DEV_BYPASS=1 in .dev.vars for /admin)
npm run typecheck && npm test
curl "http://localhost:8787/cdn-cgi/handler/scheduled?cron=41+23+*+*+*"   # run ingestion once (fetches real sites)
```

## Layout

- `src/index.ts`: router, edge cache (`CACHE_SECONDS`), cron dispatch
- `src/db.ts`: all D1 queries; public queries filter `status = 'published'`
- `src/views/`: `layout.ts` (CSS + shell), `pages.ts` (home/search, org, scam pattern, latest, about)
- `src/admin.ts`: review queue at `/admin`; `src/auth.ts` checks the `ADMIN_PASSWORD` secret (HTTP Basic auth)
- `src/ingest/`: `parsers.ts` (per-source link + date extraction, HTMLRewriter), `robots.ts`, `suggest.ts` (keyword pre-fill), `index.ts` (twice-daily ingest with conditional requests and cached robots.txt; evening run also cleans up)
- `migrations/` (0002 added an on-site report table, 0003 drops it again), `seed/seed.sql` (13 alerts from the 13 Dec 2026 test scrape)

## Rules that must not be broken (legal and trust)

- Publish only facts we extracted plus summaries written fresh. Never render source text, titles, logos or images publicly. `alert.source_title` and `alert.raw_text` are reviewer-only.
- Fetch public HTML only. Never call ScamShield or other undocumented APIs. Respect robots.txt (`src/ingest/robots.ts`), keep `DELAY_MS` between requests, never bypass blocks or logins.
- `alert.raw_text` is cleared after 30 days (`cleanup`).
- The scraper only creates drafts. A draft goes public when Yung publishes it in `/admin` or asks Claude to post it. Claude's posts are not checked entry by entry, so the About page and footer say entries are AI-written. Never claim human checking unless it is true of every entry.
- Before posting any alert, write it from the full advisory text (never a search snippet or page summary), then compare the finished entry with that text: every organisation impersonated including handoffs, what was taken, amounts, channel, date, and any linked scam steps. Leave out anything the advisory does not say. If the full text cannot be read, leave it as a draft.
- Link the official advisory, not news coverage of it.
- Never trust identity headers such as `Cf-Access-Authenticated-User-Email`; anyone can send them. `/admin` access comes only from the password check in `src/auth.ts`.
- Wording: "being impersonated", never "has scams". The "none" state is grey "No recent alerts found", never green or "safe".
- No government crest, .gov look-alike styling or official-sounding name. Keep the independence notice in the footer.

## Contact

The scraper's User-Agent contact is aperture@wdym.fyi; the email is not shown on the site. The `/report` page posts to Formspree (`FORMSPREE_FORM_ID` in `wrangler.jsonc`), which emails reports on; nothing is stored on the site.

## Status logic

Computed, not stored (`src/status.ts`): latest published alert for the org within `ACTIVE_DAYS` (30) = active/red, within `RECENT_DAYS` (90) = recent/amber, else none/grey. Dates are SGT calendar dates.

## Known gaps / next steps

1. **SPF list page:** `/media-hub/news` server-renders its 10 latest releases (about 2-3 days); twice-daily polling keeps up. Only scam-related titles are kept. Older releases are only reachable via `https://www.police.gov.sg/sitemap/sitemap.xml` (their `/api/` is disallowed by robots.txt). Slugs with a mistyped date are accepted; the reviewer sets the date.
2. **ScamShield pagination:** only the first listing page is polled. Follow "Next" links (bounded) or use a sitemap.
3. **Pattern copy:** steps for patterns 4-6 in `seed/seed.sql` are general safety advice rather than facts from a specific advisory. Check them against new advisories as they come in.
4. **Official contacts:** `org.official_contact` is NULL for all orgs. Curate from each org's own website; do not guess numbers.
5. **Admin auth:** one password via the `ADMIN_PASSWORD` secret (dashboard > Worker > Settings > Variables & Secrets). Until it is set, `/admin` refuses everyone. Use a long random password; there is no rate limiting.
6. **Source health alerts:** `cleanup` only logs `source_unhealthy`; wire up email.
7. **Subrequest budget:** Workers Free allows 50 subrequests per invocation. Check whether D1 binding calls count toward it in practice and tune `MAX_NEW_PER_SOURCE`.
8. **Search:** simple `LIKE` over names and `org_alias`. Move to D1 FTS5 if the org list grows past a few hundred.
9. **Deploy:** Cloudflare Workers Builds (dashboard Git integration on `weirdyang/scam-alert`): every push to `main` runs `npx wrangler deploy`. Run `npm run typecheck && npm test` before pushing. D1 `scam-alert` already exists with schema + seed (id in `wrangler.jsonc`; `0001_init.sql` is recorded in `d1_migrations`). Schema changes go in a new numbered migration file; apply with `npx wrangler d1 migrations apply scam-alert --remote` before pushing the code that needs it.
10. **Before public launch:** legal review of the Copyright Act s 244 position; email OGP (feedback@scamshield.gov.sg) about a data partnership.
