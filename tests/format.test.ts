import { describe, expect, it } from 'vitest';
import {
  addDays,
  displayTitle,
  formatApiDate,
  formatCompact,
  formatPctChange,
  formatRankChange,
  formatTimestamp,
  formatViews,
  parseInputDate,
  toApiDate,
  toInputDate,
} from '../src/format';

describe('formatViews', () => {
  it('uses en-IN grouping', () => {
    expect(formatViews(3_877_051)).toBe('38,77,051');
    expect(formatViews(235_094)).toBe('2,35,094');
    expect(formatViews(8_785)).toBe('8,785');
    expect(formatViews(0)).toBe('0');
  });
});

describe('formatCompact', () => {
  it('compacts millions and thousands, leaves small numbers whole', () => {
    expect(formatCompact(3_877_051)).toBe('3.88M');
    expect(formatCompact(13_140_976)).toBe('13.14M');
    expect(formatCompact(235_094)).toBe('235.09K');
    expect(formatCompact(8_785)).toBe('8,785');
    expect(formatCompact(999)).toBe('999');
  });
});

describe('formatPctChange', () => {
  it('signs and rounds to one decimal', () => {
    expect(formatPctChange(12.44)).toBe('+12.4%');
    expect(formatPctChange(-3.14)).toBe('−3.1%');
    expect(formatPctChange(0)).toBe('0.0%');
  });
});

describe('formatRankChange', () => {
  it('labels new entries and flat ranks', () => {
    expect(formatRankChange(null)).toBe('new');
    expect(formatRankChange(0)).toBe('—');
    expect(formatRankChange(856)).toBe('▲ 856');
    expect(formatRankChange(-12)).toBe('▼ 12');
  });
});

describe('displayTitle', () => {
  it('turns API slugs into readable titles', () => {
    expect(displayTitle('Ramayana:_Part_1')).toBe('Ramayana: Part 1');
    expect(displayTitle('Main_Page')).toBe('Main Page');
    expect(displayTitle('2026_Spanish_general_election')).toBe('2026 Spanish general election');
    expect(displayTitle('%E0%A4%B0%E0%A4%BE%E0%A4%AE%E0%A4%BE%E0%A4%AF%E0%A4%A3')).toBe('रामायण');
  });
});

describe('dates', () => {
  it('formats API dates', () => {
    expect(formatApiDate('20261130')).toBe('30 Nov 2026');
    expect(formatApiDate('2026111000')).toBe('10 Nov 2026');
    expect(formatTimestamp('2026111000')).toBe('10 Nov 2026');
  });
  it('round-trips input dates', () => {
    const d = parseInputDate('2026-11-30');
    expect(d).not.toBeNull();
    expect(toApiDate(d as Date)).toBe('20261130');
    expect(toInputDate(d as Date)).toBe('2026-11-30');
    expect(addDays(d as Date, -1)).toEqual(parseInputDate('2026-11-29'));
  });
  it('rejects invalid dates', () => {
    expect(parseInputDate('2026-13-01')).toBeNull();
    expect(parseInputDate('2026-02-30')).toBeNull();
    expect(parseInputDate('30-11-2026')).toBeNull();
    expect(parseInputDate('')).toBeNull();
  });
});
