// "Try it": an in-browser simulator of the pin check. The visitor moves the code, revokes it, re-pins it and
// sends the agent's withdrawal; the packet either reaches jar1 or stops at the account with a code.
import type { CopyKey } from '../copy';
import { fmt, t } from '../i18n';
import { GOALS, HASH, initialSim, other, repin, revoke, upgrade, withdraw, type Goal, type SimState } from '../sim';
import { codeChip } from './chip';
import { h, icon, setIcon, type IconName } from './dom';
import { announce } from './live';
import { reducedMotion } from './motion';

type LogEntry = { tone: 'ok' | 'bad' | 'info'; key: CopyKey; vars?: Record<string, string> };

const GOAL_KEY: Record<Goal, CopyKey> = { blocked3: 'simGoal3', blocked4: 'simGoal4', okAfterRepin: 'simGoalOk' };
const GOAL_CODE: Record<Goal, number | null> = { blocked3: 3, blocked4: 4, okAfterRepin: null };

function node(cls: string, iconName: IconName) {
  const label = h('span', { class: 'sim-node-label' });
  const value = h('span', { class: 'sim-node-value' });
  const sub = h('span', { class: 'sim-node-sub' });
  const el = h('div', { class: `sim-node ${cls}` }, h('span', { class: 'sim-node-icon' }, icon(iconName)), label, value, sub);
  return { el, label, value, sub };
}

export function createSimulator() {
  let state: SimState = initialSim();
  let found = new Set<Goal>();
  let log: LogEntry[] = [];
  let last: LogEntry | null = null;

  // Stage
  const agent = node('sim-agent', 'bot');
  const account = node('sim-account', 'shield');
  const jar = node('sim-jar', 'layers');
  const packet = h('span', { class: 'sim-packet' });
  const flow = h('div', { class: 'sim-flow' },
    agent.el, h('span', { class: 'sim-wire' }), account.el, h('span', { class: 'sim-wire' }), jar.el, packet);

  const pinnedRow = h('div', { class: 'sim-hash' });
  const runningRow = h('div', { class: 'sim-hash' });
  const registryRow = h('div', { class: 'sim-reg' });
  const verdictIcon = icon('dot');
  const verdictText = h('p', { class: 'sim-verdict-text' });
  const verdict = h('div', { class: 'sim-verdict', 'data-tone': 'idle' }, h('span', { class: 'sim-verdict-icon' }, verdictIcon), verdictText);
  const stage = h('div', { class: 'sim-stage spot' }, h('div', { class: 'sim-badge' }), flow, h('div', { class: 'sim-hashes' }, pinnedRow, runningRow, registryRow), verdict);
  const badge = stage.querySelector<HTMLElement>('.sim-badge')!;

  // Controls
  const btn = (cls: string, iconName: IconName) => {
    const label = h('span', {});
    const el = h('button', { type: 'button', class: `btn ${cls}` }, icon(iconName), label);
    return { el, label };
  };
  const bWithdraw = btn('btn-primary sim-go', 'arrow');
  const bUpgrade = btn('btn-ghost', 'tag');
  const bRevoke = btn('btn-ghost', 'ban');
  const bRepin = btn('btn-ghost', 'key');
  const bReset = btn('btn-text', 'refresh');
  const controls = h('div', { class: 'sim-controls' }, bWithdraw.el, bUpgrade.el, bRevoke.el, bRepin.el, bReset.el);

  const goalsTitle = h('p', { class: 'sim-side-title' });
  const goalsCount = h('span', { class: 'sim-goals-count' });
  const goalItems = GOALS.map((goal) => {
    const mark = icon('dot');
    const text = h('span', {});
    const li = h('li', { 'data-goal': goal }, h('span', { class: 'sim-goal-mark' }, mark), text);
    return { goal, li, mark, text };
  });
  const goalsList = h('ul', { class: 'sim-goals' }, ...goalItems.map((g) => g.li));
  const hint = h('p', { class: 'sim-hint' });
  const logTitle = h('p', { class: 'sim-side-title' });
  const logList = h('ol', { class: 'sim-log' });
  const side = h('div', { class: 'sim-side' },
    controls,
    h('div', { class: 'sim-card' }, h('div', { class: 'sim-side-head' }, goalsTitle, goalsCount), goalsList, hint),
    h('div', { class: 'sim-card sim-card-log' }, logTitle, logList));

  const el = h('div', { class: 'sim' }, stage, side);

  function push(entry: LogEntry) {
    log = [entry, ...log].slice(0, 6);
    last = entry;
  }

  function fly(result: 'ok' | 'bad') {
    flow.dataset.run = '';
    void flow.offsetWidth;
    flow.dataset.run = result;
    if (result === 'bad') {
      account.el.classList.remove('hit');
      void account.el.offsetWidth;
      account.el.classList.add('hit');
    } else {
      jar.el.classList.remove('paid');
      void jar.el.offsetWidth;
      jar.el.classList.add('paid');
    }
  }

  bWithdraw.el.addEventListener('click', () => {
    if (state.balance <= 0) {
      push({ tone: 'info', key: 'simNoFunds' });
      render();
      return;
    }
    const before = state;
    const out = withdraw(state);
    state = out.state;
    if (out.goal) found.add(out.goal);
    if (out.verdict.ok) push({ tone: 'ok', key: 'simOk' });
    else if (out.verdict.code === 3) push({ tone: 'bad', key: 'simBlocked3', vars: { run: before.running, pin: before.pinned } });
    else push({ tone: 'bad', key: 'simBlocked4', vars: { v: before.running } });
    fly(out.verdict.ok ? 'ok' : 'bad');
    render(true);
  });
  bUpgrade.el.addEventListener('click', () => {
    state = upgrade(state);
    push({ tone: 'info', key: 'simEvUpgrade', vars: { v: state.running } });
    render(true);
  });
  bRevoke.el.addEventListener('click', () => {
    const v = state.running;
    state = revoke(state);
    push({ tone: 'info', key: 'simEvRevoke', vars: { v } });
    render(true);
  });
  bRepin.el.addEventListener('click', () => {
    state = repin(state);
    push({ tone: 'info', key: 'simEvRepin', vars: { v: state.pinned } });
    render(true);
  });
  bReset.el.addEventListener('click', () => {
    state = initialSim();
    found = new Set();
    log = [];
    push({ tone: 'info', key: 'simEvReset' });
    delete flow.dataset.run;
    render(true);
  });

  const text = (entry: LogEntry) => (entry.vars ? fmt(entry.key, entry.vars) : t(entry.key));
  const hashRow = (row: HTMLElement, label: CopyKey, code: 'A' | 'B', diff: boolean) => {
    row.dataset.diff = String(diff);
    row.replaceChildren(
      h('span', { class: 'sim-hash-label' }, t(label)),
      h('span', { class: 'sim-ver' }, code),
      h('code', { class: 'sim-hash-value', title: HASH[code] }, `${HASH[code].slice(0, 8)}…${HASH[code].slice(-6)}`));
  };

  function render(announceIt = false) {
    badge.replaceChildren(h('span', { class: 'sim-badge-dot' }), t('simBadge'));
    agent.label.textContent = t('actorAgent');
    agent.value.textContent = 'withdraw(1)';
    agent.sub.textContent = '';
    account.label.textContent = t('simAccount');
    account.value.textContent = `pin ${state.pinned}`;
    account.sub.textContent = '__check_auth';
    jar.label.textContent = t('simJar');
    jar.value.textContent = fmt('cmpVersion', { v: state.running });
    jar.sub.textContent = `${t('simBalance')} ${fmt('simXlm', { n: String(state.balance) })}`;
    jar.el.dataset.revoked = String(state.revoked[state.running]);
    account.el.dataset.match = String(state.pinned === state.running);

    hashRow(pinnedRow, 'cmpPinned', state.pinned, false);
    hashRow(runningRow, 'cmpResolved', state.running, state.pinned !== state.running);
    registryRow.replaceChildren(
      h('span', { class: 'sim-hash-label' }, t('registry')),
      ...(['A', 'B'] as const).map((code) =>
        h('span', { class: 'sim-reg-item', 'data-revoked': String(state.revoked[code]) }, code, ' ', state.revoked[code] ? t('regRevoked') : t('regActive'))));

    const tone = last?.tone ?? 'idle';
    verdict.dataset.tone = tone;
    setIcon(verdictIcon, tone === 'ok' ? 'check' : tone === 'bad' ? 'shield' : 'dot');
    verdictText.textContent = last ? text(last) : t('simReady');
    if (announceIt && !reducedMotion()) {
      verdict.classList.remove('pop');
      void verdict.offsetWidth;
      verdict.classList.add('pop');
    }

    bWithdraw.label.textContent = t('simWithdraw');
    bUpgrade.label.textContent = fmt('simUpgrade', { v: other(state.running) });
    bRevoke.label.textContent = fmt('simRevoke', { v: state.running });
    bRevoke.el.disabled = state.revoked[state.running];
    bRepin.label.textContent = fmt('simRepin', { v: state.running });
    bRepin.el.disabled = state.pinned === state.running;
    bReset.label.textContent = t('simReset');

    goalsTitle.textContent = t('simGoals');
    goalsCount.textContent = `${found.size}/${GOALS.length}`;
    for (const item of goalItems) {
      const done = found.has(item.goal);
      item.li.toggleAttribute('data-done', done);
      setIcon(item.mark, done ? 'check' : 'dot');
      const code = GOAL_CODE[item.goal];
      item.text.replaceChildren(
        t(GOAL_KEY[item.goal]),
        ...(code ? [' ', codeChip(code) as HTMLElement] : []),
        ...(done ? [h('span', { class: 'sr-only' }, ` (${t('simGoalDone')})`)] : []));
    }
    const all = found.size === GOALS.length;
    el.toggleAttribute('data-complete', all);
    hint.textContent = all ? t('simGoalsDone') : !found.has('blocked3') ? t('simHint0') : !found.has('blocked4') ? t('simHint4') : t('simHintOk');
    hint.dataset.tone = all ? 'ok' : 'info';

    logTitle.textContent = t('simLog');
    logList.replaceChildren(...log.map((entry) => h('li', { 'data-tone': entry.tone }, icon(entry.tone === 'ok' ? 'check' : entry.tone === 'bad' ? 'shield' : 'dot'), h('span', {}, text(entry)))));
    if (announceIt && last) announce(text(last));
  }

  render();
  return { el, render: () => render(false) };
}
