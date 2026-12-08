/** Wikimedia API access + response parsing for WikiPulse.
 *
 * Endpoints (all free, keyless, CORS `*` — verified live 2026-12-02):
 *  - Top pageviews:  https://wikimedia.org/api/rest_v1/metrics/pageviews/top/{project}/all-access/{YYYY}/{MM}/{DD}
 *  - Per-article:    https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/{project}/all-access/user/{article}/daily/{start}/{end}
 *  - On this day:    https://api.wikimedia.org/feed/v1/wikipedia/en/onthisday/all/{MM}/{DD}
 *  - Article summary: https://{lang}.wikipedia.org/api/rest_v1/page/summary/{title}
 *    (200 + CORS `*` verified 2026-12-02; gives extract + thumbnail)
 *
 * Data lag: the top list for the most recent 1–2 days returns 404
 * ("data not loaded yet"). fetchLatestTop() walks back day by day until a
 * list exists, so the app always shows the newest available date — and says
 * so. Nothing here invents data: a failed fetch is reported, never faked.
 */

export interface TopArticle {
  article: string;
  rank: number;
  views: number;
}

export interface DailyPoint {
  /** "YYYYMMDD00" timestamp from the API. */
  timestamp: string;
  views: number;
}

export interface OtdItem {
  text: string;
  year?: number;
  /** Canonical article title of the first linked page, if any. */
  page?: string;
}

export interface OnThisDay {
  selected: OtdItem[];
  events: OtdItem[];
  births: OtdItem[];
  deaths: OtdItem[];
  holidays: OtdItem[];
}

export interface ArticleSummary {
  title: string;
  extract: string;
  thumbnail?: string;
  pageUrl: string;
}

const TOP_BASE =
  'https://wikimedia.org/api/rest_v1/metrics/pageviews/top';
const PER_ARTICLE_BASE =
  'https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article';
const OTD_BASE = 'https://api.wikimedia.org/feed/v1/wikipedia/en/onthisday/all';

export function topUrl(project: string, yyyymmdd: string): string {
  return `${TOP_BASE}/${project}/all-access/${yyyymmdd.slice(0, 4)}/${yyyymmdd.slice(4, 6)}/${yyyymmdd.slice(6, 8)}`;
}

export function perArticleUrl(
  project: string,
  article: string,
  start: string,
  end: string,
): string {
  return `${PER_ARTICLE_BASE}/${project}/all-access/user/${encodeURIComponent(article)}/daily/${start}/${end}`;
}

export function onThisDayUrl(month: string, day: string): string {
  return `${OTD_BASE}/${month}/${day}`;
}

export function summaryUrl(lang: string, title: string): string {
  return `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`;
}

export function articleUrl(lang: string, title: string): string {
  return `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title)}`;
}

/** Parse a top-list payload into ranked articles. Throws on bad shape. */
export function parseTopList(payload: unknown): TopArticle[] {
  if (!payload || typeof payload !== 'object') throw new Error('Bad top-list payload');
  const items = (payload as { items?: unknown }).items;
  if (!Array.isArray(items) || items.length === 0) throw new Error('Bad top-list payload');
  const articles = (items[0] as { articles?: unknown }).articles;
  if (!Array.isArray(articles)) throw new Error('Bad top-list payload');
  return articles
    .filter(
      (a): a is { article: string; rank: number; views: number } =>
        !!a && typeof a === 'object' &&
        typeof (a as { article?: unknown }).article === 'string' &&
        typeof (a as { rank?: unknown }).rank === 'number' &&
        typeof (a as { views?: unknown }).views === 'number',
    )
    .map((a) => ({ article: a.article, rank: a.rank, views: a.views }))
    .sort((a, b) => a.rank - b.rank);
}

/** Parse a per-article payload into daily points, oldest first. */
export function parsePerArticle(payload: unknown): DailyPoint[] {
  if (!payload || typeof payload !== 'object') throw new Error('Bad per-article payload');
  const items = (payload as { items?: unknown }).items;
  if (!Array.isArray(items)) throw new Error('Bad per-article payload');
  return items
    .filter(
      (i): i is { timestamp: string; views: number } =>
        !!i && typeof i === 'object' &&
        typeof (i as { timestamp?: unknown }).timestamp === 'string' &&
        typeof (i as { views?: unknown }).views === 'number',
    )
    .map((i) => ({ timestamp: i.timestamp, views: i.views }))
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
}

/** Parse an on-this-day payload. Missing sections become empty lists. */
export function parseOnThisDay(payload: unknown): OnThisDay {
  const out: OnThisDay = { selected: [], events: [], births: [], deaths: [], holidays: [] };
  if (!payload || typeof payload !== 'object') return out;
  for (const key of Object.keys(out) as (keyof OnThisDay)[]) {
    const raw = (payload as Record<string, unknown>)[key];
    if (!Array.isArray(raw)) continue;
    out[key] = raw
      .filter(
        (e): e is { text: string; year?: number; pages?: { title?: string }[] } =>
          !!e && typeof e === 'object' && typeof (e as { text?: unknown }).text === 'string',
      )
      .map((e) => ({
        text: e.text,
        ...(typeof e.year === 'number' ? { year: e.year } : {}),
        ...(e.pages && e.pages[0] && typeof e.pages[0].title === 'string'
          ? { page: e.pages[0].title }
          : {}),
      }));
  }
  return out;
}

/** Parse a REST summary payload. */
export function parseSummary(payload: unknown, lang: string): ArticleSummary {
  if (!payload || typeof payload !== 'object') throw new Error('Bad summary payload');
  const p = payload as {
    title?: unknown;
    extract?: unknown;
    thumbnail?: { source?: unknown };
    content_urls?: { desktop?: { page?: unknown } };
  };
  if (typeof p.title !== 'string' || typeof p.extract !== 'string') {
    throw new Error('Bad summary payload');
  }
  const pageUrl =
    typeof p.content_urls?.desktop?.page === 'string'
      ? p.content_urls.desktop.page
      : articleUrl(lang, p.title);
  return {
    title: p.title,
    extract: p.extract,
    ...(typeof p.thumbnail?.source === 'string' ? { thumbnail: p.thumbnail.source } : {}),
    pageUrl,
  };
}

/** Fetch JSON, throwing a typed error on HTTP failure so callers can
 * distinguish "not loaded yet" (404) from a network failure. */
export async function fetchJson(url: string): Promise<unknown> {
  const res = await fetch(url, {
    headers: { 'Api-User-Agent': 'WikiPulse/1.0 (github.com/judd69/wikipulse)' },
  });
  if (!res.ok) {
    const err = new Error(`HTTP ${res.status} from ${url}`);
    (err as { status?: number }).status = res.status;
    throw err;
  }
  return (await res.json()) as unknown;
}

/**
 * Walk back from `start` (inclusive) until a top list exists, at most
 * `maxBack` days. Returns the articles plus the date actually shown.
 * Throws the last error if no date in the window has data.
 */
export async function fetchLatestTop(
  project: string,
  start: Date,
  maxBack = 7,
): Promise<{ date: Date; articles: TopArticle[] }> {
  let lastErr: unknown = null;
  for (let i = 0; i <= maxBack; i++) {
    const d = new Date(start.getTime());
    d.setUTCDate(d.getUTCDate() - i);
    const yyyymmdd =
      `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;
    try {
      const payload = await fetchJson(topUrl(project, yyyymmdd));
      return { date: d, articles: parseTopList(payload) };
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('No top-list data available');
}

/** Fetch one article's daily views between two YYYYMMDD dates (inclusive). */
export async function fetchPerArticle(
  project: string,
  article: string,
  start: string,
  end: string,
): Promise<DailyPoint[]> {
  const payload = await fetchJson(perArticleUrl(project, article, start, end));
  return parsePerArticle(payload);
}

/** Fetch On-this-day for a month/day ("12", "02"). */
export async function fetchOnThisDay(month: string, day: string): Promise<OnThisDay> {
  const payload = await fetchJson(onThisDayUrl(month, day));
  return parseOnThisDay(payload);
}

/** Fetch an article's summary (extract + thumbnail). */
export async function fetchSummary(lang: string, title: string): Promise<ArticleSummary> {
  const payload = await fetchJson(summaryUrl(lang, title));
  return parseSummary(payload, lang);
}
