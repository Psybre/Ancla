import { describe, expect, it } from 'vitest';
import { diffMask, formatXlm, groups, truncate } from './format';

describe('truncate', () => {
  it('keeps head and tail with an ellipsis', () => {
    expect(truncate('a1b2c3d4e5f6a7b8c9d0e1f29f0e')).toBe('a1b2…9f0e');
    expect(truncate('CABCDEFGHIJKLMNOP', 5, 5)).toBe('CABCD…LMNOP');
  });
  it('returns short values whole', () => {
    expect(truncate('a1b2c3d4e')).toBe('a1b2c3d4e');
  });
});

describe('groups', () => {
  it('splits a 64-hex hash into 8 groups of 8', () => {
    const hash = 'ab'.repeat(32);
    expect(groups(hash)).toHaveLength(8);
    expect(groups(hash).join('')).toBe(hash);
  });
});

describe('diffMask', () => {
  it('marks only the characters that differ, ignoring case', () => {
    expect(diffMask('abcd', 'aXcD')).toEqual([false, true, false, false]);
  });
  it('marks the tail of the longer value', () => {
    expect(diffMask('ab', 'abc')).toEqual([false, false, true]);
  });
});

describe('formatXlm', () => {
  it('converts stroops to XLM with locale separators', () => {
    expect(formatXlm('498500000', 'en-US')).toBe('49.85');
    expect(formatXlm(498_500_000, 'es-CR')).toBe('49,85');
    expect(formatXlm('100', 'en-US')).toBe('0.00001');
    expect(formatXlm('10000000', 'en-US')).toBe('1');
  });
  it('returns non-numeric input as is', () => {
    expect(formatXlm('n/a', 'en-US')).toBe('n/a');
  });
});
