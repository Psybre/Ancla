import { describe, expect, it } from 'vitest';
import { agentBase, countsAsEvidence, formatCode, isUnconfirmed } from './api';

describe('formatCode', () => {
  it('prints contract codes with a hash mark', () => {
    expect(formatCode(107)).toBe('#107');
    expect(formatCode(null)).toBe('—');
    expect(formatCode('Error(Auth, InvalidAction)')).toBe('Error(Auth, InvalidAction)');
  });
});

describe('agentBase', () => {
  it('keeps hosted pages on the loopback server', () => {
    expect(agentBase(true)).toBe('/agent');
    expect(agentBase(false)).toBe('http://127.0.0.1:8787');
  });
});

describe('evidence', () => {
  it('counts only a code diag read on-chain', () => {
    expect(countsAsEvidence('blocked-onchain')).toBe(true);
    expect(countsAsEvidence('blocked-sim')).toBe(false);
    expect(countsAsEvidence('blocked-unconfirmed')).toBe(false);
    expect(isUnconfirmed('blocked-sim')).toBe(true);
    expect(isUnconfirmed('blocked-unconfirmed')).toBe(true);
    expect(isUnconfirmed('blocked-onchain')).toBe(false);
  });
});
