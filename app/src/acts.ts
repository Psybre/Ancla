// The demo steps, in order. Each step names a local-server action (scripts/agent-server.mjs) and what it should produce.
import type { CopyKey } from './copy';
import type { Expect } from './outcome';

export type Actor = 'browser' | 'agent' | 'owner' | 'mainspring' | 'registry' | 'tw';

export type StepDef = {
  id: string;
  actor: Actor;
  title: CopyKey;
  expect: Expect;
  /** A short line under the title, for steps whose purpose is not obvious. */
  hint?: CopyKey;
  /** Server action. Absent for steps that run in the browser. */
  action?: string;
  body?: Record<string, unknown>;
};

export const ACTOR_LABEL: Record<Actor, CopyKey> = {
  browser: 'actorBrowser',
  agent: 'actorAgent',
  owner: 'actorOwner',
  mainspring: 'actorMainspring',
  registry: 'actorRegistry',
  tw: 'actorTw',
};

export const ACCOUNT_STEPS: StepDef[] = [
  { id: 'acct-passkey', actor: 'browser', title: 'sPasskey', expect: 'pass' },
  { id: 'acct-signer', actor: 'owner', title: 'sSigner', hint: 'hSigner', expect: 'pass', action: 'add-signer' },
];

export const ACT1: StepDef[] = [
  { id: 'a1-withdraw', actor: 'agent', title: 's1Withdraw', expect: 'pass', action: 'agent-withdraw' },
  { id: 'a1-presign', actor: 'agent', title: 's1Presign', expect: 'pass', action: 'presign' },
  { id: 'a1-flip', actor: 'mainspring', title: 's1Flip', hint: 'h1Flip', expect: 'pass', action: 'flip-tag', body: { to: 'B' } },
  { id: 'a1-replay', actor: 'agent', title: 's1Replay', hint: 'h1Replay', expect: 3, action: 'replay-presigned' },
  { id: 'a1-fresh', actor: 'agent', title: 's1Fresh', hint: 'h1Fresh', expect: 3, action: 'agent-withdraw-expect-changed' },
  { id: 'a1-repin', actor: 'owner', title: 's1Repin', expect: 'pass', action: 'repin', body: { to: 'B' } },
  { id: 'a1-withdraw2', actor: 'agent', title: 's1Withdraw2', expect: 'pass', action: 'agent-withdraw' },
];

export const ACT2: StepDef[] = [
  { id: 'a2-revoke', actor: 'registry', title: 's2Revoke', expect: 'pass', action: 'revoke', body: { hash: 'B' } },
  { id: 'a2-withdraw', actor: 'agent', title: 's2Withdraw', expect: 4, action: 'agent-withdraw-expect-revoked' },
  { id: 'a2-rule', actor: 'owner', title: 's2Rule', expect: 'pass', action: 'add-bypass-rule' },
  { id: 'a2-bypass', actor: 'agent', title: 's2Bypass', hint: 'h2Bypass', expect: 'pass', action: 'bypass-withdraw' },
  { id: 'a2-pin', actor: 'owner', title: 's2AccountPin', expect: 'pass', action: 'account-pin', body: { to: 'B' } },
  { id: 'a2-closed', actor: 'agent', title: 's2Closed', hint: 'h2Closed', expect: 102, action: 'bypass-expect-acct-revoked' },
];

export const ACT3: StepDef[] = [
  { id: 'a3-setup', actor: 'owner', title: 's3Setup', expect: 'pass', action: 'tw-setup' },
  { id: 'a3-create', actor: 'tw', title: 's3Create', expect: 'pass', action: 'create-escrow' },
  { id: 'a3-fund', actor: 'agent', title: 's3Fund', expect: 'pass', action: 'fund-escrow' },
  { id: 'a3-approve', actor: 'agent', title: 's3Approve', expect: 'pass', action: 'approve-escrow' },
  { id: 'a3-release-nopin', actor: 'agent', title: 's3ReleaseNoPin', hint: 'h3ReleaseNoPin', expect: 107, action: 'release-escrow' },
  { id: 'a3-pin-a', actor: 'owner', title: 's3PinA', expect: 'pass', action: 'pin-receiver', body: { to: 'A' } },
  { id: 'a3-flip', actor: 'mainspring', title: 's3Flip', expect: 'pass', action: 'flip-receiver', body: { to: 'B' } },
  { id: 'a3-release-changed', actor: 'agent', title: 's3ReleaseChanged', expect: 109, action: 'release-escrow' },
  { id: 'a3-repin-b', actor: 'owner', title: 's3RepinB', expect: 'pass', action: 'repin-receiver', body: { to: 'B' } },
  { id: 'a3-release', actor: 'agent', title: 's3Release', expect: 'pass', action: 'release-escrow' },
];
