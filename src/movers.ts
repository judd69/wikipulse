/** "Movers" — which articles are climbing fastest vs yesterday.
 *
 * Compares today's ranked list with yesterday's. An article counts as a
 * mover if it is in today's top 100 and either (a) was not in yesterday's
 * top 1000 at all (a genuine new entry), or (b) gained at least 10 ranks.
 * Ranked by rank gain, largest first. View change is reported alongside
 * so a climb driven by a small base is visible for what it is.
 */

import type { TopArticle } from './api';

export interface Mover {
  article: string;
  rankToday: number;
  rankYesterday: number | null;
  rankGain: number | null;
  viewsToday: number;
  viewsYesterday: number | null;
  /** Views change in percent, or null for new entries. */
  viewsChangePct: number | null;
  isNew: boolean;
}

export const MOVER_MIN_RANK_GAIN = 10;
export const MOVER_TOP_LIMIT = 100;

/** Pure comparison — takes already-parsed lists, no fetching. */
export function computeMovers(today: TopArticle[], yesterday: TopArticle[]): Mover[] {
  const prev = new Map<string, TopArticle>();
  for (const a of yesterday) prev.set(a.article, a);

  const movers: Mover[] = [];
  for (const a of today) {
    if (a.rank > MOVER_TOP_LIMIT) continue;
    const p = prev.get(a.article);
    if (!p) {
      movers.push({
        article: a.article,
        rankToday: a.rank,
        rankYesterday: null,
        rankGain: null,
        viewsToday: a.views,
        viewsYesterday: null,
        viewsChangePct: null,
        isNew: true,
      });
      continue;
    }
    const gain = p.rank - a.rank;
    if (gain < MOVER_MIN_RANK_GAIN) continue;
    movers.push({
      article: a.article,
      rankToday: a.rank,
      rankYesterday: p.rank,
      rankGain: gain,
      viewsToday: a.views,
      viewsYesterday: p.views,
      viewsChangePct: p.views > 0 ? ((a.views - p.views) / p.views) * 100 : null,
      isNew: false,
    });
  }

  // New entries first (they climbed from outside the top 1000), then by gain.
  movers.sort((x, y) => {
    if (x.isNew !== y.isNew) return x.isNew ? -1 : 1;
    return (y.rankGain ?? 0) - (x.rankGain ?? 0);
  });
  return movers;
}

/** Total views across a list — used for the "today's top 50 drew X views" line. */
export function totalViews(articles: TopArticle[]): number {
  return articles.reduce((sum, a) => sum + a.views, 0);
}
