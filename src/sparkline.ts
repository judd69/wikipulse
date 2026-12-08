/** SVG sparklines and history charts — dependency-free, drawn with plain
 * SVG. The line draws itself on load (stroke-dashoffset animation), per the
 * §7 shape-morphing motion reference: values morph in place on date change
 * because the path is re-computed and the draw animation replays.
 */

export interface ChartPoint {
  x: number;
  y: number;
}

/** Map raw values into a viewBox of width w × height h with padding. */
export function scalePoints(values: number[], w: number, h: number, pad = 2): ChartPoint[] {
  if (values.length === 0) return [];
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const n = values.length;
  return values.map((v, i) => ({
    x: pad + (n === 1 ? w / 2 : (i / (n - 1)) * (w - pad * 2)),
    y: pad + (1 - (v - min) / span) * (h - pad * 2),
  }));
}

/** Polyline "x,y x,y …" string for an SVG <polyline>. */
export function polylinePoints(points: ChartPoint[]): string {
  return points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
}

/** Area path under the line, closed to the bottom edge, for a soft fill. */
export function areaPath(points: ChartPoint[], h: number): string {
  if (points.length === 0) return '';
  const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const last = points[points.length - 1];
  const first = points[0];
  return `${line} L${last.x.toFixed(1)},${h} L${first.x.toFixed(1)},${h} Z`;
}

/** Full sparkline SVG string. */
export function sparklineSvg(values: number[], accent = '#3366CC'): string {
  const w = 120;
  const h = 32;
  const pts = scalePoints(values, w, h);
  if (pts.length < 2) {
    return `<svg class="spark" viewBox="0 0 ${w} ${h}" role="img" aria-label="Not enough data for a sparkline"><text x="4" y="20" class="spark-empty">—</text></svg>`;
  }
  const path = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" role="img" aria-label="7-day view trend">
    <path class="spark-area" d="${areaPath(pts, h)}" fill="${accent}" fill-opacity="0.08" />
    <path class="spark-line draw" d="${path}" fill="none" stroke="${accent}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
    <circle class="spark-dot" cx="${pts[pts.length - 1].x.toFixed(1)}" cy="${pts[pts.length - 1].y.toFixed(1)}" r="2.6" fill="${accent}" />
  </svg>`;
}

/** 30-day history chart SVG with axis labels (first/last date, peak value). */
export function historyChartSvg(
  values: number[],
  labels: string[],
  accent = '#3366CC',
): string {
  const w = 640;
  const h = 220;
  const padL = 8;
  const padR = 8;
  const padT = 14;
  const padB = 26;
  const pts = scalePoints(values, w - padL - padR, h - padT - padB).map((p) => ({
    x: p.x + padL,
    y: p.y + padT,
  }));
  if (pts.length < 2) {
    return `<svg class="chart" viewBox="0 0 ${w} ${h}"><text x="12" y="30" class="chart-empty">Not enough data for a chart</text></svg>`;
  }
  const path = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const peak = Math.max(...values);
  const peakIdx = values.indexOf(peak);
  const first = labels[0] ?? '';
  const last = labels[labels.length - 1] ?? '';
  return `<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="Daily views over the last 30 days">
    <path class="chart-area" d="${areaPath(pts, h - padB)}" fill="${accent}" fill-opacity="0.07" />
    <path class="chart-line draw" d="${path}" fill="none" stroke="${accent}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
    <circle cx="${pts[peakIdx].x.toFixed(1)}" cy="${pts[peakIdx].y.toFixed(1)}" r="4" fill="${accent}" />
    <text class="chart-peak" x="${pts[peakIdx].x.toFixed(1)}" y="${Math.max(12, pts[peakIdx].y - 10)}" text-anchor="middle">Peak ${peak.toLocaleString('en-IN')}</text>
    <text class="chart-axis" x="${padL}" y="${h - 6}">${first}</text>
    <text class="chart-axis" x="${w - padR}" y="${h - 6}" text-anchor="end">${last}</text>
  </svg>`;
}
