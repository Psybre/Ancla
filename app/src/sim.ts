// In-browser model of the code-pin check, for the landing simulator. Same order as the contract:
// a changed hash is reported before a revoked one (#3 before #4). Nothing here talks to the network.

export type Code = 'A' | 'B';

/** The two tipjar Wasm hashes of the testnet fleet in deployments/testnet.json. */
export const HASH: Record<Code, string> = {
  A: '217adc08d85589e4c3d46fe98db07b67ebe16ec732f86926fb1a7c7afb2bb1f8',
  B: 'ff2d395841f45c70f92a6047b093580b7db4dfa4cb561e1850536ef06711d43e',
};

export type SimState = {
  pinned: Code;
  running: Code;
  revoked: Record<Code, boolean>;
  balance: number;
  repinned: boolean;
};

export type Verdict = { ok: true } | { ok: false; code: 3 | 4 };
export type Goal = 'blocked3' | 'blocked4' | 'okAfterRepin';
export const GOALS: Goal[] = ['blocked3', 'blocked4', 'okAfterRepin'];

export const initialSim = (): SimState => ({
  pinned: 'A',
  running: 'A',
  revoked: { A: false, B: false },
  balance: 10,
  repinned: false,
});

export const other = (code: Code): Code => (code === 'A' ? 'B' : 'A');

export function check(state: SimState): Verdict {
  if (state.running !== state.pinned) return { ok: false, code: 3 };
  if (state.revoked[state.running]) return { ok: false, code: 4 };
  return { ok: true };
}

/** The agent withdraws 1 XLM. Returns the next state, the verdict, and the goal it reached, if any. */
export function withdraw(state: SimState): { state: SimState; verdict: Verdict; goal?: Goal } {
  const verdict = check(state);
  if (!verdict.ok) return { state, verdict, goal: verdict.code === 3 ? 'blocked3' : 'blocked4' };
  const next = { ...state, balance: Math.max(0, state.balance - 1) };
  return { state: next, verdict, goal: state.repinned ? 'okAfterRepin' : undefined };
}

export const upgrade = (state: SimState): SimState => ({ ...state, running: other(state.running) });
export const revoke = (state: SimState): SimState => ({ ...state, revoked: { ...state.revoked, [state.running]: true } });
export const repin = (state: SimState): SimState => ({ ...state, pinned: state.running, repinned: true });
