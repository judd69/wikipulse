/** Number and date formatting for WikiPulse. All figures are real Wikimedia
 * pageview counts; formatting never rounds away the underlying value in
 * tables — compact forms are only used for hero figures, with the exact
 * count shown alongside. */

/** 3,877,051 → "3,877,051" (en-IN grouping, as readers in India expect). */
export function formatViews(n: number): string {
  return Math.round(n).toLocaleString('en-IN');
}

/** 3,877,051 → "3.88M"; 235,094 → "235K"; 8,785 → "8,785". */
export function formatCompact(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return trim(n / 1_000_000) + 'M';
  if (abs >= 10_000) return trim(n / 1_000) + 'K';
  return formatViews(n);
}

function trim(n: number): string {
  const s = n.toFixed(2);
  return s.replace(/\.?0+$/, '');
}

/** +12.4% / −3.1% — always signed, one decimal. */
export function formatPctChange(pct: number): string {
  const sign = pct > 0 ? '+' : pct < 0 ? '−' : '';
  return `${sign}${Math.abs(pct).toFixed(1)}%`;
}

/** Rank movement: +856 places / −12 places / "new". */
export function formatRankChange(change: number | null): string {
  if (change === null) return 'new';
  if (change === 0) return '—';
  const sign = change > 0 ? '▲ ' : '▼ ';
  return `${sign}${formatViews(Math.abs(change))}`;
}

/** "Ramayana:_Part_1" → "Ramayana: Part 1". "Main_Page" → "Main Page". */
export function displayTitle(article: string): string {
  return decodeURIComponent(article).replace(/_/g, ' ');
}

/** "20261130" → "30 Nov 2026". Accepts "YYYYMMDD" or "YYYYMMDD00". */
export function formatApiDate(yyyymmdd: string): string {
  const y = Number(yyyymmdd.slice(0, 4));
  const m = Number(yyyymmdd.slice(4, 6)) - 1;
  const d = Number(yyyymmdd.slice(6, 8));
  return new Date(Date.UTC(y, m, d)).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/** Date → "20261130" (UTC). */
export function toApiDate(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}${m}${day}`;
}

/** Date → "2026-11-30" for <input type="date">. */
export function toInputDate(d: Date): string {
  return toApiDate(d).replace(/(\d{4})(\d{2})(\d{2})/, '$1-$2-$3');
}

/** "2026-11-30" → Date at UTC midnight, or null if invalid. */
export function parseInputDate(s: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (
    d.getUTCFullYear() !== Number(m[1]) ||
    d.getUTCMonth() !== Number(m[2]) - 1 ||
    d.getUTCDate() !== Number(m[3])
  ) {
    return null;
  }
  return d;
}

/** Shift a Date by n days (UTC). */
export function addDays(d: Date, n: number): Date {
  const out = new Date(d.getTime());
  out.setUTCDate(out.getUTCDate() + n);
  return out;
}

/** "2026111000" (per-article timestamp) → "10 Nov 2026". */
export function formatTimestamp(ts: string): string {
  return formatApiDate(ts.slice(0, 8));
}
