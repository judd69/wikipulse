import { describe, expect, it } from 'vitest';
import {
  articleUrl,
  onThisDayUrl,
  parseOnThisDay,
  parsePerArticle,
  parseSummary,
  parseTopList,
  perArticleUrl,
  summaryUrl,
  topUrl,
} from '../src/api';
import top30 from '../examples/top-2026-11-30.json';
import top29 from '../examples/top-2026-11-29.json';
import topHi from '../examples/top-hi-2026-11-30.json';
import perRamayana from '../examples/per-article-ramayana.json';
import otd from '../examples/onthisday-12-02.json';

describe('URL builders', () => {
  it('builds the top-list URL', () => {
    expect(topUrl('en.wikipedia', '20261130')).toBe(
      'https://wikimedia.org/api/rest_v1/metrics/pageviews/top/en.wikipedia/all-access/2026/11/30',
    );
    expect(topUrl('hi.wikipedia', '20261130')).toContain('hi.wikipedia');
  });
  it('builds the per-article URL with encoded titles', () => {
    expect(perArticleUrl('en.wikipedia', 'Ramayana:_Part_1', '20261101', '20261130')).toBe(
      'https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia/all-access/user/Ramayana%3A_Part_1/daily/20261101/20261130',
    );
  });
  it('builds the on-this-day and summary URLs', () => {
    expect(onThisDayUrl('12', '02')).toBe(
      'https://api.wikimedia.org/feed/v1/wikipedia/en/onthisday/all/12/02',
    );
    expect(summaryUrl('en', 'Ramayana: Part 1')).toBe(
      'https://en.wikipedia.org/api/rest_v1/page/summary/Ramayana%3A%20Part%201',
    );
    expect(articleUrl('hi', 'रामायण')).toContain('hi.wikipedia.org/wiki/');
  });
});

describe('parseTopList — real 30 Nov 2026 snapshot', () => {
  const articles = parseTopList(top30);
  it('parses 1000 ranked articles', () => {
    expect(articles.length).toBe(1000);
    expect(articles[0]).toEqual({ article: 'Main_Page', rank: 1, views: 3_877_051 });
    expect(articles[5]).toEqual({ article: 'Ramayana:_Part_1', rank: 6, views: 235_094 });
  });
  it('keeps rank order (ties share a rank when views are equal)', () => {
    for (let i = 1; i < articles.length; i++) {
      expect(articles[i].rank).toBeGreaterThanOrEqual(articles[i - 1].rank);
    }
    // Two articles tied at 17,734 views share rank 232.
    const tied = articles.filter((a) => a.rank === 232);
    expect(tied).toHaveLength(2);
    expect(tied.map((a) => a.article).sort()).toEqual([
      'The_Ballad_of_Songbirds_and_Snakes',
      'Way_of_the_Warrior_Kid',
    ]);
  });
  it('parses the 29 Nov list too', () => {
    const y = parseTopList(top29);
    expect(y.length).toBe(1000);
    expect(y[0].views).toBe(3_728_309);
  });
  it('parses the Hindi list', () => {
    const hi = parseTopList(topHi);
    expect(hi.length).toBe(980);
    expect(hi[0]).toEqual({ article: 'मुखपृष्ठ', rank: 1, views: 8_785 });
    expect(hi[2]).toEqual({ article: 'रामायण_(2026_फिल्म)', rank: 3, views: 5_181 });
  });
  it('throws on bad payloads', () => {
    expect(() => parseTopList(null)).toThrow();
    expect(() => parseTopList({})).toThrow();
    expect(() => parseTopList({ items: [] })).toThrow();
  });
});

describe('parsePerArticle — real Ramayana 1–30 Nov 2026 snapshot', () => {
  const points = parsePerArticle(perRamayana);
  it('parses 30 daily points, oldest first', () => {
    expect(points.length).toBe(30);
    expect(points[0]).toEqual({ timestamp: '2026110100', views: 55_707 });
    expect(points[29].timestamp).toBe('2026113000');
    expect(points[29].views).toBe(235_094);
  });
  it('totals 13,140,976 views with peak 840,888 on 10 Nov', () => {
    const total = points.reduce((s, p) => s + p.views, 0);
    expect(total).toBe(13_140_976);
    const peak = points.reduce((a, b) => (b.views > a.views ? b : a));
    expect(peak.views).toBe(840_888);
    expect(peak.timestamp).toBe('2026111000');
  });
  it('throws on bad payloads', () => {
    expect(() => parsePerArticle(null)).toThrow();
    expect(() => parsePerArticle({ items: 'nope' })).toThrow();
  });
});

describe('parseOnThisDay — real 2 Dec snapshot', () => {
  const parsed = parseOnThisDay(otd);
  it('parses all five sections with the recorded counts', () => {
    expect(parsed.selected.length).toBe(16);
    expect(parsed.events.length).toBe(58);
    expect(parsed.births.length).toBe(230);
    expect(parsed.deaths.length).toBe(115);
    expect(parsed.holidays.length).toBe(17);
  });
  it('keeps year and linked page', () => {
    const first = parsed.selected[0];
    expect(first.year).toBe(2016);
    expect(first.text).toContain('Oakland');
    expect(first.page).toBe('Ghost_Ship_warehouse_fire');
  });
  it('tolerates missing sections', () => {
    expect(parseOnThisDay({})).toEqual({
      selected: [], events: [], births: [], deaths: [], holidays: [],
    });
    expect(parseOnThisDay(null)).toEqual({
      selected: [], events: [], births: [], deaths: [], holidays: [],
    });
  });
});

describe('parseSummary', () => {
  it('parses a REST summary payload', () => {
    const summary = parseSummary(
      {
        title: 'Ramayana: Part 1',
        extract: 'Ramayana: Part 1 is a 2026 Indian epic film.',
        thumbnail: { source: 'https://upload.wikimedia.org/thumb/x.jpg' },
        content_urls: { desktop: { page: 'https://en.wikipedia.org/wiki/Ramayana:_Part_1' } },
      },
      'en',
    );
    expect(summary.title).toBe('Ramayana: Part 1');
    expect(summary.extract).toContain('2026 Indian epic film');
    expect(summary.thumbnail).toBe('https://upload.wikimedia.org/thumb/x.jpg');
    expect(summary.pageUrl).toBe('https://en.wikipedia.org/wiki/Ramayana:_Part_1');
  });
  it('falls back to the constructed article URL and tolerates no thumbnail', () => {
    const summary = parseSummary({ title: 'X', extract: 'Y' }, 'hi');
    expect(summary.pageUrl).toBe('https://hi.wikipedia.org/wiki/X');
    expect(summary.thumbnail).toBeUndefined();
  });
  it('throws on bad payloads', () => {
    expect(() => parseSummary(null, 'en')).toThrow();
    expect(() => parseSummary({ title: 'X' }, 'en')).toThrow();
  });
});
