// Source-specific link extraction and date parsing. Parsers only find advisory URLs;
// they never decide what gets published. A person reviews every draft.

export interface ListedItem {
  url: string;
  title: string;
  date: string | null; // YYYY-MM-DD when it can be read from the URL
}

export interface Parser {
  /** Does this absolute URL look like an advisory on this source? */
  matches(url: URL): boolean;
  /** Date from the URL, if the source encodes one. */
  dateFromUrl(url: URL): string | null;
  /** Is this SPF/ScamShield item relevant (scam-related)? Uses the link title. */
  relevant(title: string): boolean;
}

const MONTHS: Record<string, string> = {
  jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
  jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12',
};

export const parsers: Record<string, Parser> = {
  // e.g. /resources/scam-alert/alert-31oct26/
  scamshield: {
    matches: (u) => /\/resources\/scam-alert\/alert-[a-z0-9-]+\/?$/i.test(u.pathname),
    dateFromUrl: (u) => {
      const m = u.pathname.match(/alert-(\d{1,2})([a-z]{3})(\d{2})/i);
      if (!m) return null;
      const mm = MONTHS[m[2]!.toLowerCase()];
      return mm ? `20${m[3]}-${mm}-${m[1]!.padStart(2, '0')}` : null;
    },
    relevant: () => true,
  },
  // e.g. /media-hub/news/2026/11/20261103_police_advisory_on_...
  spf: {
    // The slug normally starts with YYYYMMDD, but SPF sometimes mistypes it (e.g. "2026113_..."),
    // so accept 7 digits too and only trust a full 8-digit date that sits in the right year/month folder.
    matches: (u) => /\/media-hub\/news\/\d{4}\/\d{2}\/\d{7,8}[_-]/i.test(u.pathname),
    dateFromUrl: (u) => {
      const m = u.pathname.match(/\/news\/(\d{4})\/(\d{2})\/(\d{4})(\d{2})(\d{2})[_-]/i);
      return m && m[1] === m[3] && m[2] === m[4] ? `${m[3]}-${m[4]}-${m[5]}` : null; // null: reviewer sets the date
    },
    // SPF publishes all news; keep scam advisories and impersonation-scam arrest releases.
    relevant: (t) => /scam|impersonat|phishing/i.test(t),
  },
};

/** Collect anchors from a list page with HTMLRewriter (streaming, low CPU). */
export async function extractLinks(res: Response, base: string, parser: Parser): Promise<ListedItem[]> {
  const found = new Map<string, ListedItem>();
  let current: { url: string; text: string } | null = null;

  const rewriter = new HTMLRewriter().on('a[href]', {
    element(el) {
      const href = el.getAttribute('href');
      if (!href) return;
      let u: URL;
      try {
        u = new URL(href, base);
      } catch {
        return;
      }
      u.hash = '';
      u.search = '';
      if (!parser.matches(u)) return;
      current = { url: u.toString(), text: '' };
      el.onEndTag(() => {
        if (!current) return;
        // Listing cards often repeat the date before the headline ("26 November 202626 November 2026The ...").
        const title = current.text
          .replace(/\s+/g, ' ')
          .replace(/^(?:\s*\d{1,2} [A-Za-z]+ \d{4})+\s*/, '')
          .trim();
        const prev = found.get(current.url);
        if (!prev || (!prev.title && title)) {
          found.set(current.url, { url: current.url, title, date: parser.dateFromUrl(new URL(current.url)) });
        }
        current = null;
      });
    },
    text(t) {
      if (current) current.text += t.text;
    },
  });
  await rewriter.transform(res).arrayBuffer();
  return [...found.values()].filter((i) => parser.relevant(i.title || i.url));
}

/** Strip an advisory page to plain paragraph text for the reviewer. */
export async function extractText(res: Response): Promise<{ title: string; text: string }> {
  let title = '';
  const parts: string[] = [];
  let buf = '';
  let inTitle = false;
  const flush = () => {
    const t = buf.replace(/\s+/g, ' ').trim();
    if (t) parts.push(t);
    buf = '';
  };
  await new HTMLRewriter()
    .on('title', {
      element(el) {
        inTitle = true;
        el.onEndTag(() => {
          inTitle = false;
        });
      },
      text(t) {
        if (inTitle) title += t.text;
      },
    })
    .on('main p, main li, main h1, main h2, main h3, article p, article li', {
      element(el) {
        el.onEndTag(flush);
      },
      text(t) {
        buf += t.text;
      },
    })
    .transform(res)
    .arrayBuffer();
  flush();
  return { title: title.replace(/\s+/g, ' ').trim(), text: parts.join('\n\n') };
}
