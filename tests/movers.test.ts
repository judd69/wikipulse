import { describe, expect, it } from 'vitest';
import { parseTopList } from '../src/api';
import { computeMovers, totalViews } from '../src/movers';
import top30 from '../examples/top-2026-11-30.json';
import top29 from '../examples/top-2026-11-29.json';

const today = parseTopList(top30);
const yesterday = parseTopList(top29);

describe('computeMovers — real 29 → 30 Nov 2026 lists', () => {
  const movers = computeMovers(today, yesterday);

  it('finds Fernando Mendoza as the biggest rank climber', () => {
    const top = movers.filter((m) => !m.isNew)[0];
    expect(top.article).toBe('Fernando_Mendoza');
    expect(top.rankYesterday).toBe(878);
    expect(top.rankToday).toBe(22);
    expect(top.rankGain).toBe(856);
    expect(top.viewsToday).toBe(84_500);
    expect(top.viewsYesterday).toBe(9_118);
    // 84,500 vs 9,118 ≈ +826.7%
    expect(top.viewsChangePct).toBeCloseTo(826.7, 1);
  });

  it('flags genuine new entries in the top 100', () => {
    const starfighter = movers.find((m) => m.article === 'Star_Wars:_Starfighter');
    expect(starfighter).toBeDefined();
    expect(starfighter?.isNew).toBe(true);
    expect(starfighter?.rankToday).toBe(10);
    expect(starfighter?.rankYesterday).toBeNull();
    expect(starfighter?.viewsChangePct).toBeNull();
  });

  it('orders new entries first, then by rank gain', () => {
    expect(movers[0].isNew).toBe(true);
    const gains = movers.filter((m) => !m.isNew).map((m) => m.rankGain ?? 0);
    const sorted = [...gains].sort((a, b) => b - a);
    expect(gains).toEqual(sorted);
  });

  it('only includes top-100 articles with a gain of 10+ ranks', () => {
    for (const m of movers) {
      expect(m.rankToday).toBeLessThanOrEqual(100);
      if (!m.isNew) expect(m.rankGain).toBeGreaterThanOrEqual(10);
    }
    // Ramayana: Part 1 only moved #7 → #6 (gain of 1) — it must not be a mover
    expect(movers.find((m) => m.article === 'Ramayana:_Part_1')).toBeUndefined();
  });

  it('returns an empty list when nothing moved', () => {
    expect(computeMovers(today, today)).toEqual([]);
  });

  it('handles a missing yesterday list gracefully', () => {
    const onlyNew = computeMovers(today.slice(0, 3), []);
    expect(onlyNew.length).toBe(3);
    expect(onlyNew.every((m) => m.isNew)).toBe(true);
  });
});

describe('totalViews', () => {
  it('sums the top 50 of 30 Nov 2026', () => {
    expect(totalViews(today.slice(0, 50))).toBe(9_323_076);
  });
  it('sums an empty list to zero', () => {
    expect(totalViews([])).toBe(0);
  });
});
