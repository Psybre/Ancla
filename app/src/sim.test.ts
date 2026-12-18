import { describe, expect, it } from 'vitest';
import { check, initialSim, repin, revoke, upgrade, withdraw } from './sim';

describe('simulator', () => {
  it('authorizes when the running code is the pinned one and is not revoked', () => {
    const { state, verdict, goal } = withdraw(initialSim());
    expect(verdict).toEqual({ ok: true });
    expect(state.balance).toBe(9);
    expect(goal).toBeUndefined();
  });

  it('blocks a silent upgrade with #3 and moves no funds', () => {
    const { state, verdict, goal } = withdraw(upgrade(initialSim()));
    expect(verdict).toEqual({ ok: false, code: 3 });
    expect(state.balance).toBe(10);
    expect(goal).toBe('blocked3');
  });

  it('blocks revoked code with #4 once it is pinned', () => {
    expect(withdraw(revoke(initialSim())).verdict).toEqual({ ok: false, code: 4 });
  });

  it('reports a changed hash before a revoked one, like the contract', () => {
    const s = revoke(upgrade(initialSim())); // runs B, B revoked, pin A
    expect(check(s)).toEqual({ ok: false, code: 3 });
    expect(check(repin(s))).toEqual({ ok: false, code: 4 });
  });

  it('marks a withdrawal after a re-pin', () => {
    expect(withdraw(repin(upgrade(initialSim()))).goal).toBe('okAfterRepin');
  });
});
