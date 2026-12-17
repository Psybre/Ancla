// Maps a server result to a step state, and an error to a clear message. Pure (tested in outcome.test.ts).
import type { ActionResult } from './api';
import type { CopyKey } from './copy';

/** What a demo step should produce: a pass, or a block with this contract code. */
export type Expect = 'pass' | number;

export type StepState =
  | 'pending'
  | 'running'
  | 'done' // confirmed in a ledger (or stored locally, for the passkey)
  | 'signed' // signed, not submitted (presign)
  | 'expected' // blocked by Ancla with the expected code, read on-chain
  | 'unconfirmed' // blocked, but the code was not confirmed on-chain: not evidence
  | 'simulated' // blocked in simulation only, never submitted: not evidence
  | 'unexpected' // the demo did not go as planned (passed when it should block, or the reverse)
  | 'error'; // a real system error

export type Tone = 'neutral' | 'accent' | 'ok' | 'warn' | 'bad' | 'error';

export type StepRun = {
  state: StepState;
  result?: ActionResult;
  error?: { key: CopyKey; raw?: string };
};

const SUCCESS = new Set([
  'pass', 'flipped', 'rolled-back', 'repinned', 'revoked', 'rule-added', 'pinned',
  'ready', 'created', 'funded', 'approved', 'signer-added', 'passkey-created',
]);

/** Contract code as a number: 3, '#3', 'Error(Contract, #3)'. null for host errors or nothing. */
export function codeOf(errorCode: ActionResult['errorCode']): number | null {
  if (typeof errorCode === 'number') return Number.isFinite(errorCode) ? errorCode : null;
  if (typeof errorCode !== 'string') return null;
  const match = errorCode.match(/#(\d+)/) ?? errorCode.match(/^\s*(\d+)\s*$/);
  return match ? Number(match[1]) : null;
}

export function classify(result: ActionResult, expect: Expect): StepState {
  const outcome = result.outcome ?? '';
  if (outcome === 'presigned') return 'signed';
  if (SUCCESS.has(outcome)) return expect === 'pass' ? 'done' : 'unexpected';
  const blocked = outcome === 'blocked-onchain' || outcome === 'blocked-unconfirmed' || outcome === 'blocked-sim';
  if (!blocked) return 'error';
  if (expect === 'pass') return 'unexpected';
  if (outcome === 'blocked-onchain') {
    const codes = result.contractCodes?.length ? result.contractCodes : [codeOf(result.errorCode)];
    return codes.includes(expect) ? 'expected' : 'unexpected';
  }
  return outcome === 'blocked-sim' ? 'simulated' : 'unconfirmed';
}

export function toneOf(state: StepState): Tone {
  switch (state) {
    case 'done':
    case 'signed':
      return 'ok';
    case 'expected':
      return 'bad';
    case 'unconfirmed':
    case 'simulated':
    case 'unexpected':
      return 'warn';
    case 'error':
      return 'error';
    case 'running':
      return 'accent';
    default:
      return 'neutral';
  }
}

export function stateLabel(run: StepRun): CopyKey {
  switch (run.state) {
    case 'pending': return 'statePending';
    case 'running': return 'stateRunning';
    case 'done': return run.result?.hash ? 'stateConfirmed' : 'stateDone';
    case 'signed': return 'stateSigned';
    case 'expected': return 'stateExpected';
    case 'unconfirmed': return 'stateUnconfirmed';
    case 'simulated': return 'stateSimulated';
    case 'unexpected': return SUCCESS.has(run.result?.outcome ?? '') ? 'stateUnexpectedPass' : 'stateUnexpectedBlock';
    case 'error': return 'stateError';
  }
}

/** A second line under the state, or null. */
export function stateNote(run: StepRun): CopyKey | null {
  switch (run.state) {
    case 'expected': return 'noteExpected';
    case 'unconfirmed': return 'noteUnconfirmed';
    case 'simulated': return 'noteSimulated';
    case 'unexpected': return 'noteUnexpected';
    default: return null;
  }
}

/** Server or network error text to an actionable message. */
export function explainError(raw: string): CopyKey {
  if (/failed to fetch|networkerror|load failed|econnrefused|internal server error|bad gateway|gateway timeout|^http 50[234]/i.test(raw)) return 'errServer';
  if (/insufficient|underfunded|not enough/i.test(raw)) return 'errFunds';
  if (/no escrow/i.test(raw)) return 'errNoEscrow';
  if (/nothing pre-signed/i.test(raw)) return 'errNothingPresigned';
  if (/unknown action/i.test(raw)) return 'errUnknownAction';
  if (/forbidden/i.test(raw)) return 'errForbidden';
  return 'errGeneric';
}

/** WebAuthn errors (DOMException names) to an actionable message. */
export function explainPasskeyError(error: unknown): CopyKey {
  const name = error instanceof Error ? error.name : '';
  if (name === 'NotAllowedError' || name === 'AbortError') return 'errPasskeyCancel';
  if (name === 'InvalidStateError') return 'errPasskeyExists';
  if (name === 'SecurityError') return 'errInsecure';
  if (name === 'NotSupportedError') return 'errPasskeyAlgo';
  return 'errPasskeyGeneric';
}
