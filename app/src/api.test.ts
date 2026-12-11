import { describe, expect, it } from 'vitest';
import { formatCode } from './api';

describe('formatCode', () => {
  it('prints contract codes with a hash mark', () => {
    expect(formatCode(107)).toBe('#107');
    expect(formatCode(null)).toBe('—');
    expect(formatCode('Error(Auth, InvalidAction)')).toBe('Error(Auth, InvalidAction)');
  });
});
