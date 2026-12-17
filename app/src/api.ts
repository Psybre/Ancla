export type HashRef = { hash?: string | null; label?: string };

/** Act 3: the account's receiver pin for the last escrow against what the receiver resolves to today. */
export type ReceiverView = {
  receiver?: string | null;
  escrow?: string | null;
  resolved?: HashRef;
  pinned?: HashRef;
  revoked?: boolean;
  status?: 'OK' | 'CHANGED' | 'REVOKED' | 'NOPIN' | 'NONE';
  error?: string;
};

export type Views = {
  resolved?: HashRef;
  rulePinned?: HashRef;
  ruleStatus?: string;
  accountPins?: Record<string, string>;
  revoked?: { A?: boolean; B?: boolean };
  receiver?: ReceiverView | null;
};

export type ActionResult = {
  action?: string;
  outcome?: string;
  hash?: string | null;
  status?: string | null;
  errorCode?: string | number | null;
  feeCharged?: string | number | null;
  link?: string | null;
  warning?: string;
  error?: string;
  escrow?: string;
  escrowLink?: string;
  views?: Views;
  expected?: number;
  contractCodes?: number[];
  receiverDelta?: string;
  executableUpdateEmitted?: boolean;
  signerId?: number;
  ruleId?: number;
  note?: string;
  keyData?: string;
};

export type FleetState = {
  network?: string;
  account?: string;
  contracts?: Record<string, string>;
  hashes?: Record<string, string>;
  agentRule?: number;
  bypassRule?: number | null;
  tw?: { receiver?: string | null; escrow?: string | null; escrows?: string[]; rule?: number | null };
  views?: Views;
  error?: string;
};

/** Dev uses the Vite proxy. A hosted page calls the agent server on this machine. */
export function agentBase(dev: boolean): string {
  return dev ? '/agent' : 'http://127.0.0.1:8787';
}

const base = agentBase(import.meta.env.DEV);

async function read(path: string, init?: RequestInit): Promise<unknown> {
  const response = await fetch(`${base}${path}`, {
    ...init,
    headers: { 'content-type': 'application/json', ...(init?.headers ?? {}) },
  });
  const text = await response.text();
  let body: unknown = {};
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      throw new Error(text.slice(0, 240));
    }
  }
  if (!response.ok) {
    const message = typeof body === 'object' && body && 'error' in body ? String((body as { error: unknown }).error) : response.statusText;
    throw new Error(message || `HTTP ${response.status}`);
  }
  return body;
}

export const health = () => read('/health') as Promise<{ ok?: boolean; network?: string }>;
export const fleet = () => read('/state') as Promise<FleetState>;

export function runAction(name: string, body: Record<string, unknown> = {}): Promise<ActionResult> {
  return read(`/action/${name}`, { method: 'POST', body: JSON.stringify(body) }) as Promise<ActionResult>;
}

export function formatCode(errorCode: ActionResult['errorCode']): string {
  if (errorCode == null || errorCode === '') return '—';
  if (typeof errorCode === 'number') return `#${errorCode}`;
  return String(errorCode);
}

/** A failure counts only when diag read the code on-chain. */
export function countsAsEvidence(outcome: string | undefined): boolean {
  return outcome === 'blocked-onchain';
}

export function isUnconfirmed(outcome: string | undefined): boolean {
  return outcome === 'blocked-sim' || outcome === 'blocked-unconfirmed';
}
