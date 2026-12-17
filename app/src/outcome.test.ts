import { describe, expect, it } from 'vitest';
import { classify, codeOf, explainError, explainPasskeyError, stateLabel, toneOf } from './outcome';

describe('codeOf', () => {
  it('reads contract codes in every shape the server sends', () => {
    expect(codeOf(3)).toBe(3);
    expect(codeOf('#102')).toBe(102);
    expect(codeOf('Error(Contract, #109)')).toBe(109);
    expect(codeOf('Error(Auth, InvalidAction)')).toBeNull();
    expect(codeOf(null)).toBeNull();
  });
});

describe('classify', () => {
  it('a confirmed pass is done', () => {
    expect(classify({ outcome: 'pass', hash: 'h' }, 'pass')).toBe('done');
    expect(classify({ outcome: 'flipped' }, 'pass')).toBe('done');
  });
  it('a presign is signed, not confirmed', () => {
    expect(classify({ outcome: 'presigned' }, 'pass')).toBe('signed');
  });
  it('an on-chain block with the expected code is an expected block', () => {
    expect(classify({ outcome: 'blocked-onchain', errorCode: 3, contractCodes: [3] }, 3)).toBe('expected');
    expect(classify({ outcome: 'blocked-onchain', errorCode: 109 }, 109)).toBe('expected');
  });
  it('a block with another code, or when the step should pass, is unexpected', () => {
    expect(classify({ outcome: 'blocked-onchain', contractCodes: [110] }, 109)).toBe('unexpected');
    expect(classify({ outcome: 'blocked-sim', errorCode: 'Error(Contract, #3)' }, 'pass')).toBe('unexpected');
    expect(classify({ outcome: 'pass' }, 102)).toBe('unexpected');
  });
  it('blocks that were not read on-chain never count as expected', () => {
    expect(classify({ outcome: 'blocked-unconfirmed', errorCode: 4 }, 4)).toBe('unconfirmed');
    expect(classify({ outcome: 'blocked-sim', errorCode: 4 }, 4)).toBe('simulated');
  });
  it('anything else is a system error', () => {
    expect(classify({ outcome: 'error' }, 'pass')).toBe('error');
    expect(classify({ outcome: 'rejected' }, 'pass')).toBe('error');
    expect(classify({}, 3)).toBe('error');
  });
});

describe('labels and tones', () => {
  it('separates an expected block from a real error', () => {
    expect(toneOf('expected')).toBe('bad');
    expect(toneOf('error')).toBe('error');
    expect(toneOf('unconfirmed')).toBe('warn');
  });
  it('says confirmed only when there is a transaction', () => {
    expect(stateLabel({ state: 'done', result: { outcome: 'pass', hash: 'h' } })).toBe('stateConfirmed');
    expect(stateLabel({ state: 'done', result: { outcome: 'passkey-created' } })).toBe('stateDone');
    expect(stateLabel({ state: 'unexpected', result: { outcome: 'pass' } })).toBe('stateUnexpectedPass');
  });
});

describe('errors', () => {
  it('maps server text to an actionable message', () => {
    expect(explainError('Failed to fetch')).toBe('errServer');
    expect(explainError('Internal Server Error')).toBe('errServer');
    expect(explainError('op_underfunded')).toBe('errFunds');
    expect(explainError('no escrow: run create-escrow first or pass { escrow }')).toBe('errNoEscrow');
    expect(explainError('nothing pre-signed: run presign first')).toBe('errNothingPresigned');
    expect(explainError('something else')).toBe('errGeneric');
  });
  it('maps WebAuthn errors', () => {
    const named = (name: string) => Object.assign(new Error('x'), { name });
    expect(explainPasskeyError(named('NotAllowedError'))).toBe('errPasskeyCancel');
    expect(explainPasskeyError(named('InvalidStateError'))).toBe('errPasskeyExists');
    expect(explainPasskeyError(new Error('other'))).toBe('errPasskeyGeneric');
  });
});
