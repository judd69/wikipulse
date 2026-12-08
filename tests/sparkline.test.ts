import { describe, expect, it } from 'vitest';
import {
  areaPath,
  historyChartSvg,
  polylinePoints,
  scalePoints,
  sparklineSvg,
} from '../src/sparkline';
import { parsePerArticle } from '../src/api';
import perRamayana from '../examples/per-article-ramayana.json';

describe('scalePoints', () => {
  it('maps values into the viewBox with min at the bottom', () => {
    const pts = scalePoints([0, 50, 100], 100, 40, 2);
    expect(pts).toHaveLength(3);
    expect(pts[0].x).toBeCloseTo(2);
    expect(pts[2].x).toBeCloseTo(98);
    expect(pts[0].y).toBeGreaterThan(pts[2].y); // low value = lower on screen
    expect(pts[1].y).toBeCloseTo(20);
  });
  it('handles a flat series without dividing by zero', () => {
    const pts = scalePoints([5, 5, 5], 100, 40);
    expect(pts.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))).toBe(true);
  });
  it('returns empty for no values', () => {
    expect(scalePoints([], 100, 40)).toEqual([]);
  });
});

describe('polylinePoints / areaPath', () => {
  it('formats coordinate strings', () => {
    expect(polylinePoints([{ x: 2, y: 30 }, { x: 50, y: 10 }])).toBe('2.0,30.0 50.0,10.0');
    const path = areaPath([{ x: 2, y: 30 }, { x: 50, y: 10 }], 40);
    expect(path).toContain('M2.0,30.0');
    expect(path).toContain('L50.0,40');
    expect(path.endsWith('Z')).toBe(true);
  });
});

describe('sparklineSvg', () => {
  it('draws a line, area and end dot for a real 7-day series', () => {
    const points = parsePerArticle(perRamayana).slice(-7).map((p) => p.views);
    expect(points).toHaveLength(7);
    const svg = sparklineSvg(points);
    expect(svg).toContain('<svg');
    expect(svg).toContain('class="spark-line draw"');
    expect(svg).toContain('<circle');
    expect(svg).not.toContain('NaN');
  });
  it('shows a placeholder for a single point', () => {
    expect(sparklineSvg([42])).toContain('—');
  });
});

describe('historyChartSvg — real Ramayana 30-day series', () => {
  const points = parsePerArticle(perRamayana);
  const values = points.map((p) => p.views);
  const labels = points.map((p) => p.timestamp.slice(0, 8));
  const svg = historyChartSvg(values, labels);
  it('draws the chart with a peak marker', () => {
    expect(svg).toContain('class="chart-line draw"');
    expect(svg).toContain('Peak 8,40,888'); // en-IN grouping, as in the table
    expect(svg).toContain('20261101');
    expect(svg).toContain('20261130');
    expect(svg).not.toContain('NaN');
  });
  it('shows a placeholder for too little data', () => {
    expect(historyChartSvg([1], ['20261130'])).toContain('Not enough data');
  });
});
